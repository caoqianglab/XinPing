'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { analyze, validateOutline, neighbors } = require('../src/engine.js');
const defaults = { section: 'a', source: 'A', target: 'B', radius: 2 };
const make = (id,x,y,type,section='a',cohort='Discovery') => ({
  id:String(id),x,y,type,section,subject:section,organ:'Example',time:'One',context:'Reference',zone:'Field',cohort
});

function worker(data) {
  let response;
  const context = { NWEngine: { analyze }, postMessage(result) { response = structuredClone(result); } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/worker.js'), 'utf8'), context);
  context.onmessage({data});
  return response;
}
function field(section, cohort, n) {
  return Array.from({length:n},(_,i)=>make(i,
    (i*7 % 19)/3, (i*13 % 23)/4, 'ABCAC'[i%5],section,cohort));
}
const ordered = rows => rows.slice().sort((a,b)=>a.section.localeCompare(b.section));

test('Main-thread region validation and cell inspection agree with the spatial engine',()=>{
  assert.equal(validateOutline([[0,0],[0,2],[2,0],[0,0]]),true);
  assert.equal(validateOutline(null),false);
  assert.equal(validateOutline([]),false);
  assert.throws(()=>validateOutline([[0,0],[2,2],[2,0],[0,2]]),/cross/);
  assert.throws(()=>validateOutline([[0,0],[1,1],[2,2]]),/area/);
  const cells=[make(1,1e6,0,'A'),make(2,1e6,0,'B'),make(3,1e6+.05,0,'B'),
    make(4,1e6+.050001,0,'B'),make(5,1e6,0,'B','b')];
  const found=neighbors(cells[0],cells,.05);
  assert.equal(found.length,2);assert.equal(found[0],cells[1]);assert.equal(found[1],cells[2]);
  assert.equal(analyze(cells,{...defaults,radius:.05}).active.edges,found.length);
  assert.throws(()=>neighbors(cells[0],cells,-1),/radius/);
  assert.equal(neighbors(cells[0],[cells[0]],1).length,0);
});

test('Closed boundaries are stable after a large decimal origin shift, including polygon edges',()=>{
  const x=1000000;
  const shifted=[make(1,x,x,'A'),make(2,x+.05,x,'B'),make(3,x+.050001,x,'B')];
  const base=[make(1,0,0,'A'),make(2,.05,0,'B'),make(3,.050001,0,'B')];
  const query={...defaults,radius:.05};
  const original=analyze(base,query), moved=analyze(shifted,query);
  assert.deepEqual(original,moved);
  assert.equal(moved.active.medianDistance,.05);
  assert.equal(moved.active.contacted,1); assert.equal(moved.active.edges,1);
  const atLimit=analyze([make(1,999999999.999,0,'A'),make(2,1e9,0,'B')],{...defaults,radius:.001});
  assert.equal(atLimit.active.edges,1);
  assert.equal(atLimit.active.medianDistance,.001);
  const cells=[.005,.015,.025,.035,.045].map((v,i)=>make(i,x+v,x+2*v,i%2?'A':'B'));
  cells.push(make(9,x+.035001,x+.07,'A'));
  const polygon=[[x,x],[x+.05,x+.10],[x,x+.10]];
  const result=analyze(cells,{...query,polygon});
  assert.equal(result.roi.n,5);
  assert.deepEqual(result.roi,analyze(cells,{...query,polygon:polygon.slice().reverse()}).roi);
  assert.equal(result.roi.q,null);
});

test('Subnormal squared distances, absent same-label queries and rounded defaults preserve valid zero semantics',()=>{
  const small=[make(1,0,0,'A'),make(2,4e-200,0,'B'),make(3,3e-200,0,'B')];
  assert.equal(analyze(small,defaults).active.medianDistance,3e-200);
  const zero=analyze([make(1,0,0,'A'),make(2,0,0,'B')],defaults);
  assert.equal(zero.active.medianDistance,0);
  const missing=analyze(small,{...defaults,source:'Missing',target:'Missing'});
  assert.equal(missing.active.expected,0);
  assert.equal(missing.active.totalEdges,6);
  assert.deepEqual(missing.curve.map(c=>c.expected),[0,0,0,0]);
  for (const field of ['fraction','medianDistance','log2','p','q']) assert.equal(missing.active[field],null);
  assert.equal(missing.active.permutations,0);
  assert.equal(missing.zones[0].fraction,null);
});

test('Monte Carlo, adjusted section tests and independent region results reproduce in another row and section order',()=>{
  const cells=['a','b','c','d','e','f'].flatMap((s,i)=>field(s,'Discovery',29+i));
  const query={...defaults,polygon:[[-1,-1],[4,-1],[4,5],[-1,5]]};
  const out=analyze(cells,query);
  const shuffled=cells.slice().sort((a,b)=>Number(b.id)-Number(a.id)||b.section.localeCompare(a.section));
  const orderedAgain=analyze(shuffled,{...query,seed:1,permutations:99});
  assert.deepEqual(ordered(out.sections),ordered(orderedAgain.sections));
  assert.deepEqual(out.roi,orderedAgain.roi);
  assert.deepEqual(out.links,orderedAgain.links);
  assert.deepEqual(out.sections,analyze(cells,{...defaults,section:'c'}).sections);
  assert.ok(out.sections.some(r=>r.p>0.01&&r.p<1));
  assert.equal(out.roi.permutations,99);
  assert.equal(out.roi.q,null);
  for (const r of out.sections) {
    assert.equal(r.permutations,99);
    assert.ok(r.p>=.01 && r.q>=r.p && r.q<=1);
  }
  const changed=analyze(cells,{...query,seed:7321});
  assert.ok(out.sections.some((s,i)=>s.p!==changed.sections[i].p));
  assert.deepEqual(out.sections.map(s=>s.edges),changed.sections.map(s=>s.edges));
});

test('Worker separates both testing families and applies a region only to the active section',()=>{
  const first=field('a','Discovery',35).concat(field('b','Discovery',37));
  const second=field('c','Validation',33).concat(field('d','Validation',38));
  const options={...defaults,seed:105,permutations:199,polygon:[[-1,-1],[3,-1],[3,6],[-1,6]]};
  const discovery=analyze(first,options), validation=analyze(second,{...options,section:'d'});
  const mix=worker({cells:second.concat(first),options}).result;
  const swap=worker({cells:first.concat(second).reverse(),options:{...options,section:'d'}}).result;
  assert.deepEqual(ordered(mix.sections),ordered(discovery.sections.concat(validation.sections)));
  assert.deepEqual(ordered(swap.sections),ordered(mix.sections));
  assert.deepEqual(mix.roi,discovery.roi);assert.deepEqual(swap.roi,validation.roi);
  assert.deepEqual(mix.matrix,discovery.matrix); assert.deepEqual(swap.matrix,validation.matrix);
  assert.equal(swap.active.cohort,'Validation');
  assert.equal(mix.active.cohort,'Discovery');
});

test('Malformed worker messages and mixed cohort section IDs cannot produce silently partial results',()=>{
  const cells=field('a','Discovery',5),options=defaults;
  for (const data of [undefined, {}, {cells,options:{...options,section:'x'}},
    {cells:cells.concat(make(8,1,2,'A','new','Unknown')),options},
    {cells:cells.concat(make(8,1,2,'A','a','Validation')),options},
    {cells:cells.concat(null),options}]) {
    const reply=worker(data);
    assert.equal(typeof reply.error,'string');
    assert.equal(reply.result,undefined);
  }
});

test('A permutation budget warning in one cohort leaves another cohort and a small region testable',()=>{
  const cells=Array.from({length:400},(_,i)=>make(i,i/1000,0,i%2?'A':'B'));
  const validation=field('h','Validation',18);
  const options={...defaults,permutations:9999,polygon:[[-1,-1],[.005,-1],[.005,1],[-1,1]]};
  const result=worker({cells:cells.concat(validation),options}).result;
  assert.equal(result.active.p,null);assert.equal(result.active.q,null);
  assert.equal(result.active.permutations,0);
  assert.equal(result.roi.n,6);assert.equal(result.roi.permutations,9999);
  assert.equal(result.roi.p,1);assert.equal(result.roi.q,null);
  assert.equal(result.warnings.length,1);assert.match(result.warnings[0],/^Discovery/);
  const holdout=result.sections.find(r=>r.section==='h');
  assert.equal(holdout.permutations,9999);assert.equal(holdout.q,holdout.p);
});

// Count lattice edges by translation offsets, independently of the spatial grid.
function lattice(size,radius) {
  let total=0,hits=0;
  const bound=Math.ceil(radius);
  for(let x=-bound;x<=bound;x++)for(let y=-bound;y<=bound;y++){
    if((!x&&!y)||x*x+y*y>radius*radius)continue;
    const lo=Math.max(0,-x),hi=Math.min(size,size-x),height=size-Math.abs(y);
    total+=(hi-lo)*height;
    if(x%2!==0)hits+=(Math.ceil(hi/2)-Math.ceil(lo/2))*height;
  }
  return {total,hits};
}

test('90,000-cell section, four radii and enclosing region agree with independently counted lattice offsets',()=>{
  const side=300,step=8;
  const cells=Array.from({length:side*side},(_,i)=>make(i,(i%side)*step,Math.floor(i/side)*step,i%2?'B':'A'));
  const options={...defaults,radius:40,permutations:2,polygon:[[0,0],[2400,0],[2400,2400],[0,2400]]};
  const result=analyze(cells,options);
  assert.equal(result.warnings.length,0);
  assert.equal(result.active.permutations,2);assert.equal(result.roi.permutations,2);
  assert.equal(result.active.n,90000);assert.equal(result.roi.n,90000);
  assert.equal(result.active.medianDistance,step);assert.equal(result.roi.medianDistance,step);
  assert.equal(result.active.edges,result.roi.edges);
  assert.equal(result.active.totalEdges,result.roi.totalEdges);
  assert.equal(result.links.length,2000);assert.equal(result.linksTruncated,true);
  for(const c of result.curve) {
    const {total,hits}=lattice(side,c.radius/step);
    assert.equal(c.totalEdges,total);assert.equal(c.edges,hits);
    assert.equal(c.fraction,1);
  }
});

test('An unrelated finer coordinate leaves both decimal disk tests and region boundaries intact',()=>{
  const x=1e6;
  const pair=[make(1,x,x,'A'),make(2,x+.05,x,'B'),make(3,x+.050001,x,'B')];
  const extra=make(4,1/3,1/7,'Unassigned');
  const polygon=[[x-.01,x-.01],[x+.06,x-.01],[x+.06,x+.01],[x-.01,x+.01]];
  const opt={...defaults,radius:.05,polygon};
  const base=analyze(pair,opt), more=analyze(pair.concat(extra),opt);
  assert.equal(more.active.contacted,1);
  assert.equal(more.active.edges,1);
  assert.equal(more.active.medianDistance,.05);
  assert.deepEqual(more.links,base.links);
  assert.deepEqual(more.roi,base.roi);
  assert.deepEqual(more.curve.map(c=>c.contacted),[0,1,1,1]);
  assert.deepEqual(more.curve.map(c=>c.edges),[0,1,2,2]);
  const diagonal=[[x,x],[x+.05,x+.1],[x,x+.1]];
  const points=[.005,.015,.025,.035,.045].map((v,i)=>make(i+6,x+v,x+2*v,'A'));
  points.push(make(11,x+.035001,x+.07,'B'),extra);
  for (const poly of [diagonal,diagonal.slice().reverse()])
    assert.equal(analyze(points,{...opt,polygon:poly}).roi.n,5);
});

test('Inspection uses the section and cell identifier even when the selected point is a copy',()=>{
  const cells=[make('ID',1e6,3,'A'),make('other',1e6,3,'A'),make('target',1e6+.05,3,'B'),
    make('target',1e6,3,'A','other'),make('extra',1/3,0,'C')];
  assert.deepEqual(neighbors(structuredClone(cells[0]),cells,.05),[cells[1],cells[2]]);
});

test('Fine decimal lattices retain closed disk and polygon boundaries in mixed-scale sections',()=>{
  // Construct decimal positions from integer grid indices independently of calibration.
  const offset=2469135600000, step=12345678, unit=1e8;
  const point=(x,y)=>[(offset+x*step)/unit,(-offset+y*step)/unit];
  const cells=[make(1,...point(0,0),'A'),make(2,...point(3,4),'B'),
    make(3,...point(6,8),'B'),make(4,point(3,4)[0]+1/unit,point(3,4)[1],'B')];
  const outside=make(5,1e9,1/3,'Other');
  const radius=5*step/unit,polygon=[point(0,0),point(6,8),point(0,8)];
  const options={...defaults,radius,polygon};
  for(const group of [cells,cells.concat(outside),[outside,...cells]]){
    const out=analyze(group,options);
    assert.equal(out.active.edges,1);
    assert.equal(out.active.medianDistance,radius);
    assert.equal(out.active.contacted,1);
    assert.deepEqual(out.curve.map(c=>c.edges),[0,1,2,3]);
    assert.deepEqual(neighbors(cells[0],group,radius),[cells[1]]);
    assert.equal(out.roi.n,3);
    assert.equal(out.roi.edges,1);
    assert.deepEqual(out.roi,analyze(group,{...options,polygon:polygon.slice().reverse()}).roi);
  }
});

test('Reversing the polygon preserves near-edge exclusions and exact boundary inclusion',()=>{
  for(const [span,tick] of [[1e9,1e-6],[1e4,1e-11]]){
    const polygon=[[0,0],[span,span],[0,span]];
    const cells=[make(1,span-1+tick,span-1,'A'),make(2,span-1,span-1,'B'),
      make(3,span-1-tick,span-1,'C')];
    for(const points of [polygon,polygon.slice().reverse()]){
      const {roi}=analyze(cells,{...defaults,polygon:points});
      assert.equal(roi.n,2);
      assert.equal(roi.nSource,0);
      assert.equal(roi.nTarget,1);
    }
  }
});

test('Binary half-step products retain distinct decimal positions and inspection queries',()=>{
  const cells=[make(1,32.0001,0,'A'),make(2,32.0011,0,'B'),make(3,32.00110000000001,0,'B')];
  for (const group of [cells,cells.concat(make(4,1e9,1/3,'Other'))]) {
    const {active}=analyze(group,{...defaults,radius:.001});
    assert.equal(active.edges,1);
    assert.equal(active.medianDistance,.001);
    assert.deepEqual(neighbors(cells[0],group,.001),[cells[1]]);
  }
  // An external query must participate in grid selection.
  const query=make('q',1.251,0,'A');
  assert.deepEqual(neighbors(query,[make('b',1.3,0,'B')],.04),[]);
  assert.throws(()=>neighbors(query,[make('b',NaN,0,'B')],.05),/coordinates/);
  assert.throws(()=>validateOutline([[1,0],[,1],[0,0]]),/coordinates/);
});

test('Tiny non-degenerate polygons survive underflow in a cross product',()=>{
  const s=1e-210,polygon=[[0,0],[3*s,0],[0,3*s]];
  const cells=[make(1,s,s,'A'),make(2,2*s,2*s,'B')];
  assert.equal(validateOutline(polygon),true);
  assert.equal(analyze(cells,{...defaults,polygon}).roi.n,1);
  assert.throws(()=>validateOutline([[0,0],[s,s],[2*s,2*s]]),/area/);
});

test('Four radii agree with exact integer displacements on 2,000 translated decimal grids',()=>{
  let seed=271828;
  const draw=n=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n;
  for(let r=0;r<2000;r++){
    const unit=10**(3+draw(11)),peak=Math.min(4e15,9.9e8*unit);
    const origin=()=>Math.floor(peak*((draw(1000)-500)/500));
    const x=origin(),y=origin(),step=Math.round(.001*unit)+draw(Math.floor(.1*unit));
    const points=Array.from({length:20},()=>[x+(draw(11)-5)*step,y+(draw(11)-5)*step]);
    const cells=points.map(([i,j],k)=>make(k,i/unit,j/unit,k%2?'B':'A'));
    if(r%2)cells.push(make('extra',1e9,1/3,'C'));
    const {curve}=analyze(cells,{...defaults,radius:5*step/unit,permutations:0});
    for(let k=0;k<4;k++){
      const limit=BigInt(5*step*(k+1))**2n;
      let edges=0,contacted=0;
      for(let i=0;i<20;i+=2){
        const before=edges;
        for(let j=1;j<20;j+=2){
          const dx=BigInt(points[i][0]-points[j][0]),dy=BigInt(points[i][1]-points[j][1]);
          if(4n*(dx*dx+dy*dy)<=limit)edges++;
        }
        contacted+=Number(edges>before);
      }
      assert.equal(curve[k].edges,edges);
      assert.equal(curve[k].contacted,contacted);
    }
  }
});

test('Calling the module directly preserves cohort-specific adjustments and agrees with the worker',()=>{
  const first=Array.from({length:40},(_,i)=>make(i,i,0,i<20?'A':'B','a'));
  const second=Array.from({length:40},(_,i)=>make(i,i,0,'ABABBAA'[i%7],'b','Validation'));
  const separate=analyze(first,defaults);
  const joined=analyze(first.concat(second),defaults);
  const reply=worker({cells:second.concat(first),options:defaults});
  assert.ok(separate.active.p<.05);
  assert.equal(separate.active.p,separate.active.q);
  assert.deepEqual(joined.active,separate.active);
  assert.deepEqual(joined.sections[1],analyze(second,{...defaults,section:'b'}).active);
  assert.deepEqual(reply.result,joined);
  const dense=Array.from({length:400},(_,i)=>make(i,0,0,i%2?'A':'B','dense','Validation'));
  const opts={...defaults,permutations:9999};
  const both=analyze(dense.concat(first),opts);
  assert.deepEqual(both.active,analyze(first,opts).active);
  assert.equal(both.sections[0].p,null);
  assert.equal(both.warnings.length,1);
  assert.match(both.warnings[0],/^Validation/);
});

test('A patient with repeated fields cannot borrow targets from a second field or another patient',()=>{
  const study=[
    {...make(1,0,0,'A','a'),subject:'P1'},
    {...make(1,0,0,'B','b'),subject:'P1'},
    {...make(2,10,0,'A','b'),subject:'P1'},
    {...make(1,0,0,'B','c'),subject:'P2'},
    {...make(2,2,0,'A','c'),subject:'P2'}
  ];
  const {sections}=worker({cells:study,options:defaults}).result;
  assert.deepEqual(sections.map(r=>[r.subject,r.fraction,r.medianDistance]),[['P1',null,null],['P1',0,10],['P2',1,2]]);
  const bad=worker({cells:study.concat({...make(2,1,0,'B','a'),subject:'P3'}),options:defaults});
  assert.match(bad.error,/conflicting metadata/);
});

test('Malformed cohort metadata and invalid type counts fail even with the other section active',()=>{
  const first=field('a','Discovery',4);
  const wide=Array.from({length:129},(_,i)=>make(i,i,0,'Type '+i,'other','Validation'));
  assert.throws(()=>analyze(first.concat(make(1,0,0,'B','other','Unknown')),defaults),/cohort/);
  assert.throws(()=>analyze(first.concat(wide),defaults),/128/);
  const reply=worker({cells:first.concat(wide),options:defaults});
  assert.equal(reply.result,undefined);
  assert.match(reply.error,/128/);
});

test('Large exactly neutral graphs retain zero enrichment when M times K exceeds the exact integer range',()=>{
  // Each of 3,117 isolated fields of 47 points is a clique of degree 46.
  // With A=(N-1)/2 and B=(N+1)/2, expected A-to-B edges simplify to 23B.
  const groups=Array(32).fill([0,47]).flat().concat([8,39,20,27,22,24,24]);
  while(groups.length<3117) groups.push(23,24);
  const cells=groups.flatMap((a,g)=>Array.from({length:47},(_,j)=>({
    id:String(g*47+j),x:g*5,y:j/100,type:j<a?'A':'B',section:'a'
  })));
  const result=analyze(cells,{...defaults,radius:1,permutations:0});
  const {n,nSource,nTarget,totalEdges}=result.active;
  assert.equal(totalEdges,46*n);
  assert.equal(nSource,(n-1)/2);
  assert.equal(nTarget,(n+1)/2);
  assert.ok(totalEdges*nSource*nTarget>Number.MAX_SAFE_INTEGER);
  const observed=groups.reduce((s,a)=>s+a*(47-a),0);
  assert.equal(observed,23*nTarget);
  for (const r of [result.active,...result.curve,result.matrix[0][1],result.matrix[1][0]]) {
    assert.equal(r.edges,observed);
    assert.equal(r.expected,observed);
    assert.equal(r.log2,0);
  }
});

