/* XinPing | Geometric summaries of annotated tissue sections.
   Pure computation. Runs in an isolated browser worker and in Node tests. */
(function (root) {
  'use strict';
  const MAX_CELLS = 150000, MAX_SECTIONS = 5000, MAX_TYPES = 128;
  const MAX_CANDIDATES = 30000000, MAX_TREE_VISITS = 30000000;
  const MAX_LINKS = 2000, MAX_GRAPH = 4000000, MAX_PERM_WORK = 450000000;
  const metadata = ['subject', 'organ', 'context', 'time', 'cohort'];
  const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  const validCoord = x => Number.isFinite(x) && Math.abs(x) <= 1e9;
  const hasText = s => typeof s === 'string' && s.trim() !== '';
  const error = message => { throw new Error(message); };

  // Subtracting two large position readings can make a boundary neighbour
  // appear outside the disk. Recover a common decimal grid when the scaled
  // readings round-trip. Adapt the precision to the field extent, leaving
  // headroom for rounding and for differences across the coordinate origin.
  const MAX_SCALED=2**52, MAX_SCALE=1e16;
  function gridIndex(value,scale) {
    const x=value*scale, i=Math.round(x);
    // At the high end a decimal product can round to a binary half-step.
    // Resolve that tie using the original position before taking differences.
    return x-i===-.5 && i/scale!==value ? i-1 : i;
  }
  function coordinateScale(cells) {
    let scale=1, peak=0;
    for (const c of cells) {
      peak=Math.max(peak,Math.abs(c.x),Math.abs(c.y));
      if (peak*scale>MAX_SCALED) return 1;
      while (gridIndex(c.x,scale)/scale!==c.x || gridIndex(c.y,scale)/scale!==c.y) {
        if (scale===MAX_SCALE || peak*scale*10>MAX_SCALED) return 1;
        scale*=10;
      }
    }
    return scale;
  }
  function checkRadius(radius) {
    if (!Number.isFinite(radius) || radius<0.001 || radius>1e7)
      error('The radius must be between 0.001 and 10,000,000 µm.');
  }
  const squaredLimit=(radius,scale)=>(radius*scale)**2*(1+32*Number.EPSILON);
  const scaled=(v,scale)=>scale===1 ? v : gridIndex(v,scale);
  // A high-precision cell elsewhere in the section can rule out a common
  // integer grid. Still recover a decimal difference on each compatible axis.
  // Integer arguments already lie on the common grid or are native integers.
  function delta(a,b) {
    if (a===b || (Number.isInteger(a) && Number.isInteger(b))) return a-b;
    const peak=Math.max(Math.abs(a),Math.abs(b));
    let scale=MAX_SCALE;
    while (peak*scale>MAX_SCALED) scale/=10;
    const i=gridIndex(a,scale), j=gridIndex(b,scale);
    return i/scale===a && j/scale===b ? (i-j)/scale : a-b;
  }
  function axisGap(x,lo,hi) {
    return x<lo ? delta(lo,x) : x>hi ? delta(x,hi) : 0;
  }
  function neighbors(c,cells,radius) {
    checkRadius(radius);
    if (!c || !validCoord(c.x) || !validCoord(c.y) || !Array.isArray(cells))
      error('Select a cell with valid coordinates.');
    const field=cells.filter(v=>v?.section===c.section);
    if (field.some(v=>!v || !validCoord(v.x) || !validCoord(v.y)))
      error('Check spatial coordinates in the selected section.');
    const scale=coordinateScale(field.concat(c)), x=scaled(c.x,scale), y=scaled(c.y,scale);
    const limit=squaredLimit(radius,scale);
    return field.filter(other=>{
      if (other===c || (hasText(c.id) && c.id===other.id)) return false;
      const dx=delta(x,scaled(other.x,scale)), dy=delta(y,scaled(other.y,scale));
      return dx*dx+dy*dy<=limit;
    });
  }

  // Near collinearity, a rounded cross product can change sign when the
  // polygon is reversed. Align the stored decimal coordinates on each axis
  // and evaluate the ambiguous determinant with integer arithmetic.
  function exactAxis(a,b,p) {
    if (Number.isInteger(a) && Number.isInteger(b) && Number.isInteger(p))
      return [BigInt(b)-BigInt(a),BigInt(p)-BigInt(a)];
    const parts=[a,b,p].map(value=>{
      const [s,e]=value.toExponential().split('e'), dot=s.indexOf('.');
      return {m:BigInt(s.replace('.','')),e:Number(e)-(dot<0 ? 0 : s.length-dot-1)};
    });
    const power=Math.min(...parts.map(t=>t.e));
    const [i,j,k]=parts.map(t=>t.m*10n**BigInt(t.e-power));
    return [j-i,k-i];
  }
  function side(ax, ay, bx, by, x, y) {
    if (ax===bx) return cmp(ay,by)*cmp(x,ax);
    if (ay===by) return cmp(bx,ax)*cmp(y,ay);
    const dx=delta(bx,ax), dy=delta(by,ay), px=delta(x,ax), py=delta(y,ay);
    const d=dx*py-dy*px;
    const errorBound=(Math.abs(dx)*(Math.abs(y)+Math.abs(ay)) +
      Math.abs(py)*(Math.abs(bx)+Math.abs(ax)) +
      Math.abs(dy)*(Math.abs(x)+Math.abs(ax)) +
      Math.abs(px)*(Math.abs(by)+Math.abs(ay))) * Number.EPSILON * 8;
    if (Math.abs(d)>errorBound+4*Number.MIN_VALUE) return d>0 ? 1 : -1;
    const [u,v]=exactAxis(ax,bx,x), [s,t]=exactAxis(ay,by,y);
    return cmp(u*t,s*v);
  }
  function orientation(a, b, p) { return side(a[0], a[1], b[0], b[1], p[0], p[1]); }
  function between(x, a, b) { return x >= Math.min(a, b) && x <= Math.max(a, b); }
  function onSegment(a, b, p) { return between(p[0], a[0], b[0]) && between(p[1], a[1], b[1]); }
  function intersects(a, b, c, d) {
    const i = orientation(a,b,c), j = orientation(a,b,d);
    const k = orientation(c,d,a), l = orientation(c,d,b);
    return (i*j < 0 && k*l < 0) ||
      (!i && onSegment(a,b,c)) || (!j && onSegment(a,b,d)) ||
      (!k && onSegment(c,d,a)) || (!l && onSegment(c,d,b));
  }
  function makePolygon(raw,cells) {
    if (raw == null || (Array.isArray(raw) && raw.length === 0)) return null;
    if (!Array.isArray(raw) || raw.length > 1001) error('Draw a region with 3 to 1,000 vertices.');
    const equal = (a,b) => a[0] === b[0] && a[1] === b[1], pts = [];
    for (const p of raw) {
      if (!Array.isArray(p) || p.length !== 2 || !validCoord(p[0]) || !validCoord(p[1]))
        error('The selected region has invalid coordinates. Draw it again.');
      if (!pts.length || !equal(pts[pts.length-1],p)) pts.push(p);
    }
    if (pts.length && equal(pts[0],pts[pts.length-1])) pts.pop();
    const n = pts.length;
    if (n < 3 || n > 1000) error('Draw a region with 3 to 1,000 distinct vertices.');
    const scale=coordinateScale(cells.concat(pts.map(([x,y])=>({x,y}))));
    if (scale>1) for (let i=0; i<n; i++)
      pts[i]=[gridIndex(pts[i][0],scale),gridIndex(pts[i][1],scale)];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i=0; i<n; i++) {
      const a=pts[i], b=pts[(i+1)%n], c=pts[(i+2)%n];
      minX = Math.min(minX,a[0]); maxX = Math.max(maxX,a[0]);
      minY = Math.min(minY,a[1]); maxY = Math.max(maxY,a[1]);
      if (!orientation(a,b,c) && !onSegment(a,c,b))
        error('The region has a folded edge or no area. Draw a simple outline.');
      for (let j=i+2; j<n; j++) {
        if (i === 0 && j === n-1) continue;
        if (intersects(a,b,pts[j],pts[(j+1)%n]))
          error('Region edges cross or touch. Draw a simple outline.');
      }
    }
    return ({x,y}) => {
      if (scale>1) { x=gridIndex(x,scale); y=gridIndex(y,scale); }
      if (x < minX || y < minY || x > maxX || y > maxY) return false;
      let inside=false;
      for (let i=0, j=n-1; i<n; j=i++) {
        const a = pts[j], b = pts[i];
        if (!between(y,a[1],b[1])) continue;
        const d = side(a[0],a[1],b[0],b[1],x,y);
        if (!d && between(x,a[0],b[0])) return true;
        if ((a[1] > y) !== (b[1] > y) && ((d > 0) === (b[1] > a[1]))) inside=!inside;
      }
      return inside;
    };
  }

  // A 2D tree makes the unbounded nearest-target query independent of the radius.
  function buildTree(points) {
    const n=points.length;
    if (!n) return null;
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    for (const p of points) {
      x0=Math.min(x0,p.x); x1=Math.max(x1,p.x);
      y0=Math.min(y0,p.y); y1=Math.max(y1,p.y);
    }
    const axis = x1-x0 >= y1-y0 ? 'x' : 'y';
    points.sort((a,b) => a[axis]-b[axis]);
    const mid=n>>1;
    return {cell:points[mid], axis, x0,x1,y0,y1,
      left:buildTree(points.slice(0,mid)), right:buildTree(points.slice(mid+1))};
  }
  function nearestSquared(node, p, best, work) {
    if (!node || !best) return best;
    const dx=axisGap(p.x,node.x0,node.x1), dy=axisGap(p.y,node.y0,node.y1);
    if (dx*dx+dy*dy >= best) return best;
    if (++work.visits > MAX_TREE_VISITS)
      error('The distance search is unusually large. Process fewer sections or a smaller field.');
    const c=node.cell;
    if (p !== c) {
      const x=delta(p.x,c.x), y=delta(p.y,c.y);
      best=Math.min(best,x*x+y*y);
    }
    const left = p[node.axis] < c[node.axis];
    best=nearestSquared(left ? node.left : node.right, p, best, work);
    return nearestSquared(left ? node.right : node.left, p, best, work);
  }
  // Squaring an extremely small, nonzero distance may produce zero. Only
  // revisit a query in this range, keeping the usual squared-distance path.
  function nearestTiny(node,p,best,work) {
    if (!node || best===0) return best;
    const dx=Math.max(0,node.x0-p.x,p.x-node.x1), dy=Math.max(0,node.y0-p.y,p.y-node.y1);
    if (Math.max(dx,dy)>=best) return best;
    if (++work.visits>MAX_TREE_VISITS)
      error('The distance search is unusually large. Process fewer sections or a smaller field.');
    const c=node.cell;
    if (p!==c) best=Math.min(best,Math.hypot(p.x-c.x,p.y-c.y));
    const left=p[node.axis]<c[node.axis];
    best=nearestTiny(left ? node.left : node.right,p,best,work);
    return nearestTiny(left ? node.right : node.left,p,best,work);
  }
  function median(a) {
    if (!a.length) return null;
    a.sort((x,y) => x-y);
    const i=a.length>>1;
    return a.length%2 ? a[i] : (a[i-1]+a[i])/2;
  }

  // Deterministic section-local random stream. Spatial and type order are decoupled.
  function randomIndex(seed, section, region) {
    const key=String(seed)+'|'+(region ? 'region|' : 'section|')+section;
    let state=2166136261;
    for (let i=0; i<key.length; i++) state=Math.imul(state ^ key.charCodeAt(i),16777619);
    return function (n) {
      // Reject the short final block before reduction modulo n.
      const limit=4294967296-(4294967296%n);
      let v;
      do {
        state = (state+0x6D2B79F5)|0;
        let z=Math.imul(state^(state>>>15),1|state);
        z^=z+Math.imul(z^(z>>>7),61|z);
        v=(z^(z>>>14))>>>0;
      } while (v>=limit);
      return v%n;
    };
  }
  function permutationP(cells, pairList, row, possible, opt, region) {
    const {source,target,permutations,seed}=opt, same=source===target;
    const draw = randomIndex(seed,row.section,region);
    // Use exact integer tail boundaries for |observed - E|, including all ties.
    const num=2n*BigInt(row.totalEdges)*BigInt(possible);
    const den=BigInt(row.n*(row.n-1));
    const lo=Math.min(row.edges,Number(num/den)-row.edges);
    const hi=Math.max(row.edges,Number((num+den-1n)/den)-row.edges);
    if (lo+1 >= hi) return 1;
    const labels=Uint8Array.from(cells,c=>c.type===source ? 1 : c.type===target ? 2 : 0);
    let extreme=0;
    for (let b=0; b<permutations; b++) {
      for (let i=labels.length-1; i>0; i--) {
        const j=draw(i+1), tmp=labels[i];
        labels[i]=labels[j]; labels[j]=tmp;
      }
      let e=0;
      if (same) {
        for (let k=0; k<pairList.length; k+=2) e+=2*(labels[pairList[k]] & labels[pairList[k+1]]);
      } else {
        for (let k=0; k<pairList.length; k+=2) e+=((labels[pairList[k]] ^ labels[pairList[k+1]])===3);
      }
      if (e<=lo || e>=hi) extreme++;
    }
    return (1+extreme)/(1+permutations);
  }
  function adjust(rows) {
    const tested=rows.filter(r=>r.p!==null).sort((a,b)=>a.p-b.p);
    let q=1;
    for (let i=tested.length-1; i>=0; i--) {
      q=Math.max(tested[i].p,Math.min(q,tested[i].p*tested.length/(i+1)));
      tested[i].q=q;
    }
  }
  function summarizeEdges(n,possible,totalEdges,edges) {
    const all=n*(n-1);
    let expected=0;
    if (possible>0 && totalEdges && n>=2) {
      const product=totalEdges*possible;
      if (Number.isSafeInteger(product)) expected=product/all;
      else {
        // Each count fits in an integer, but the product may exceed 2^53.
        // Rounding it first can turn exact neutrality into apparent enrichment.
        const num=BigInt(totalEdges)*BigInt(possible), den=BigInt(all);
        expected=Number(num/den)+Number(num%den)/all;
      }
    }
    const log2=expected===0 ? null : Math.log2((edges+0.5)/(expected+0.5));
    return {edges,totalEdges,expected,log2};
  }

  function summarize(section,cells,opt,work,active,region,scale) {
    const {radius,source,target}=opt;
    if (scale>1) cells=cells.map(c=>({id:c.id,type:c.type,zone:c.zone,
      x:gridIndex(c.x,scale),y:gridIndex(c.y,scale)}));
    const n=cells.length, same=source===target;
    const types=active ? Array.from(new Set(cells.map(c=>c.type))).sort(cmp) : [];
    if (types.length>MAX_TYPES) error('An active section can contain at most 128 cell types. Check the type mapping.');
    const typeIndex=new Map(types.map((t,i)=>[t,i]));
    const typeCounts=new Uint32Array(types.length), index=new Uint8Array(n);
    const counts=new Uint32Array(types.length*types.length);
    const labels=new Uint8Array(n), targets=[], zones=new Map(), links=[];
    const scales=active ? [0.5,1,1.5,2] : [1];
    const curve=scales.map(k=>({radius:k*radius,contacted:0,edges:0,totalEdges:0}));
    // A tiny relative tolerance keeps decimal boundary coordinates on the closed disk.
    const limits=curve.map(c=>squaredLimit(c.radius,scale));
    const r2=limits[active ? 1 : 0];
    const row={section:section.section, n, nSource:0, nTarget:0, contacted:0,
      fraction:null, medianDistance:null, p:null, q:null, permutations:0};
    for (const k of metadata) row[k]=section[k]??'';
    for (let i=0; i<n; i++) {
      const c=cells[i], s=c.type===source, t=c.type===target;
      labels[i]=s ? 1 : t ? 2 : 0;
      if (s) row.nSource++;
      if (t) targets.push(c);
      if (!active) continue;
      index[i]=typeIndex.get(c.type);
      typeCounts[index[i]]++;
      const zone=c.zone||'';
      if (!zones.has(zone)) zones.set(zone,{zone,n:0,nSource:0,nTarget:0,contacted:0,distances:[]});
      const z=zones.get(zone);
      z.n++; z.nSource+=Number(s); z.nTarget+=Number(t);
    }
    row.nTarget=targets.length;
    const possible=row.nSource*(row.nTarget-Number(same));
    const distances=[];
    if (possible>0) {
      const tree=buildTree(targets);
      for (const c of cells) if (c.type===source) {
        const d2=nearestSquared(tree,c,Infinity,work);
        const d=(d2<2.23e-308 ? nearestTiny(tree,c,1.5e-154,work) : Math.sqrt(d2))/scale;
        distances.push(d);
        for (let k=0; k<limits.length; k++) if (d2<=limits[k]) curve[k].contacted++;
        if (active) {
          const z=zones.get(c.zone||'');
          z.distances.push(d);
          z.contacted+=Number(d2<=r2);
        }
      }
      row.medianDistance=median(distances);
    }
    const zoneRows=Array.from(zones.values()).map(({distances,...z})=>({
      ...z, fraction:distances.length ? z.contacted/z.nSource : null, medianDistance:median(distances)
    })).sort((a,b)=>cmp(a.zone,b.zone));

    // Use the same r-wide buckets in the active and background sections.
    // Extra candidates for the outer curve must not consume the section budget.
    const bins=new Map(), width=radius*scale*(1+1e-9), extent=active ? 2 : 1;
    const outer=limits[limits.length-1];
    const budget=work;
    const test=possible>0 && opt.permutations>0 && !budget.skip;
    const graphCap=test ? Math.min(MAX_GRAPH,Math.floor(budget.remaining/opt.permutations)-6*n) : 0;
    let pairs=test ? new Uint32Array(Math.max(0,Math.min(4096,2*graphCap))) : null;
    let pairLength=0;
    for (let i=0; i<n; i++) {
      const a=cells[i], bx=Math.floor(a.x/width), by=Math.floor(a.y/width);
      for (let u=bx-extent; u<=bx+extent; u++) {
        const column=bins.get(u);
        if (!column) continue;
        for (let v=by-extent; v<=by+extent; v++) {
          const bin=column.get(v);
          if (!bin) continue;
          const gapX=axisGap(a.x,bin.x0,bin.x1), gapY=axisGap(a.y,bin.y0,bin.y1);
          const gap=gapX*gapX + gapY*gapY;
          if (gap>outer) continue;
          if (gap<=r2) work.candidates+=bin.points.length;
          else work.extra+=bin.points.length;
          if (work.candidates>MAX_CANDIDATES || work.extra>3*MAX_CANDIDATES)
            error('The neighborhood search is too dense. Check coordinate units, reduce the radius or use smaller fields.');
          for (const j of bin.points) {
            const b=cells[j], dx=delta(a.x,b.x), dy=delta(a.y,b.y), d2=dx*dx+dy*dy;
            if (d2>outer) continue;
            const hit=same ? ((labels[i]&labels[j])===1 ? 2 : 0) : Number((labels[i]^labels[j])===3);
            for (let k=limits.length-1; k>=0 && d2<=limits[k]; k--) {
              curve[k].edges+=hit; curve[k].totalEdges+=2;
            }
            if (d2>r2) continue;
            if (pairs) {
              if (pairLength>=2*graphCap) {
                budget.skip=true;
                pairs=null;
              } else {
                if (pairLength===pairs.length) {
                  const bigger=new Uint32Array(Math.min(pairLength*2,2*graphCap));
                  bigger.set(pairs); pairs=bigger;
                }
                pairs[pairLength++]=i; pairs[pairLength++]=j;
              }
            }
            if (active) {
              counts[index[i]*types.length+index[j]]++;
              counts[index[j]*types.length+index[i]]++;
              if (hit && links.length<MAX_LINKS) {
                if (labels[i]===1) links.push([a.id,b.id]);
                if (labels[j]===1) links.push([b.id,a.id]);
              }
            }
          }
        }
      }
      let column=bins.get(bx);
      if (!column) bins.set(bx,column=new Map());
      const bin=column.get(by);
      if (bin) {
        bin.x0=Math.min(bin.x0,a.x); bin.x1=Math.max(bin.x1,a.x);
        bin.y0=Math.min(bin.y0,a.y); bin.y1=Math.max(bin.y1,a.y);
        bin.points.push(i);
      } else column.set(by,{x0:a.x,x1:a.x,y0:a.y,y1:a.y,points:[i]});
    }
    for (const c of curve) {
      c.fraction=possible>0 ? c.contacted/row.nSource : null;
      Object.assign(c,summarizeEdges(n,possible,c.totalEdges,c.edges));
    }
    const {radius:baseRadius,...base}=curve[active ? 1 : 0];
    Object.assign(row,base);
    if (pairs && row.expected>0) {
      budget.remaining-=opt.permutations*(6*n+pairLength/2);
      row.p=permutationP(cells,pairs.subarray(0,pairLength),row,possible,opt,region);
      row.permutations=opt.permutations;
    }
    const matrix=types.map((source,i)=>types.map((target,j)=>{
      const nSource=typeCounts[i], nTarget=typeCounts[j], possible=nSource*(nTarget-Number(i===j));
      const e=summarizeEdges(n,possible,row.totalEdges,counts[i*types.length+j]);
      return {source,target,nSource,nTarget,edges:e.edges,expected:e.expected,log2:e.log2};
    }));
    return {row,types,matrix,curve,zones:zoneRows,links,linksTruncated:row.edges>links.length};
  }

  function analyze(cells,options,render=true) {
    const opt={permutations:99,seed:1,polygon:null,...options};
    if (!Array.isArray(cells) || cells.length<1 || cells.length>MAX_CELLS)
      error('Load between 1 and 150,000 annotated cells.');
    if (!hasText(opt.section) || !hasText(opt.source) || !hasText(opt.target))
      error('Choose an active section, a source type and a target type.');
    checkRadius(opt.radius);
    if (!Number.isInteger(opt.permutations) || opt.permutations<0 || opt.permutations>9999)
      error('Use an integer between 0 and 9,999 for permutations.');
    if (!Number.isSafeInteger(opt.seed)) error('Use an integer random seed.');
    const groups=new Map(), allTypes=new Set();
    for (const c of cells) {
      if (!c || !hasText(c.section) || !hasText(c.id) || !hasText(c.type) ||
          !validCoord(c.x) || !validCoord(c.y)) error('Check section, cell ID, type and spatial coordinates.');
      if (c.cohort!=null && !['','Discovery','Validation'].includes(c.cohort))
        error('Every named cohort must be Discovery or Validation.');
      allTypes.add(c.type);
      if (allTypes.size>MAX_TYPES) error('Use at most 128 cell types across all sections. Check the type mapping.');
      if (!groups.has(c.section)) groups.set(c.section,[]);
      const group=groups.get(c.section);
      if (group.length && metadata.some(k=>group[0][k]!==c[k]))
        error('A section has conflicting metadata. Assign a unique section ID to each field.');
      group.push(c);
    }
    if (groups.size>MAX_SECTIONS) error('Analyze up to 5,000 sections per study.');
    if (!groups.has(opt.section)) error('Select an active section from the current study.');
    const contains=makePolygon(opt.polygon,groups.get(opt.section));
    const budget=()=>({remaining:MAX_PERM_WORK,skip:false,candidates:0,extra:0,visits:0});
    // Isolate both calculation budgets and multiple-testing adjustments here.
    // The direct module and the worker must return identical cohort results.
    const families=new Map(), sections=[], warnings=[];
    let details, roi=null, activeScale=1;
    for (const [id,group] of groups) {
      group.sort((a,b)=>cmp(a.id,b.id));
      for (let i=1; i<group.length; i++)
        if (group[i].id===group[i-1].id) error('Cell IDs must be unique within each section.');
      const current=id===opt.section, scale=coordinateScale(group);
      const cohort=group[0].cohort || 'Discovery';
      if (!families.has(cohort)) families.set(cohort,{work:budget(),rows:[]});
      const family=families.get(cohort);
      const summary=summarize(group[0],group,opt,family.work,current&&render,false,scale);
      family.rows.push(summary.row);
      sections.push(summary.row);
      if (current) { details=summary; activeScale=scale; }
    }
    for (const [cohort,{work,rows}] of families) {
      if (work.skip) {
        for (const r of rows) { r.p=null; r.q=null; r.permutations=0; }
        warnings.push(cohort+' · Section permutations exceeded the work limit. Use fewer permutations, a smaller radius or fewer sections. Descriptive results are unchanged.');
      } else adjust(rows);
    }
    if (contains) {
      const group=groups.get(opt.section), regionWork=budget();
      roi=summarize(group[0],group.filter(contains),opt,regionWork,false,true,activeScale).row;
      const prefix=roi.cohort ? roi.cohort+' · ' : '';
      if (regionWork.skip) warnings.push(prefix+'Region permutations exceeded the work limit. Descriptive results are unchanged.');
      if (!roi.n) warnings.push(prefix+'No centroids fall within the selected region.');
    }
    const {row:active,...plots}=details;
    return {sections,active,roi,...plots,warnings};
  }
  function validateOutline(poly) { return Boolean(makePolygon(poly,[])); }
  root.NWEngine=Object.freeze({analyze,validateOutline,neighbors});
  if (typeof module!=='undefined' && module.exports) module.exports=root.NWEngine;
})(globalThis);

