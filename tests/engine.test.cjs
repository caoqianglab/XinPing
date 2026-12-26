'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {analyze}=require('../src/engine.js');

const spec={section:'S',source:'A',target:'B',radius:5,permutations:99,seed:731};
function cells(records,section='S') {
  return records.map(([type,x,y,zone],i)=>({
    section,id:String(i+1),x,y,type,zone:zone||'Field',subject:section,organ:'Example',
    context:'Reference',time:'One',cohort:'Discovery'
  }));
}
const fixture=cells([['A',0,0,'Inner'],['B',3,4,'Outer'],['A',20,0,'Outer'],['B',23,0,'Outer'],['C',23,0,'Inner']]);
function near(a,b,eps=1e-11) {
  if (a===null || b===null) return assert.equal(a,b);
  assert.ok(Number.isFinite(a) && Math.abs(a-b)<=eps, a+' differs from '+b);
}

// Independent O(n²) reference with a direct Euclidean distance for each ordered pair.
function checkField(group,source,target,radius) {
  const subjects=group.filter(a=>a.type===source), targets=group.filter(a=>a.type===target);
  const pairs=[], distances=[];
  let total=0,contacted=0;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  for (const a of group) {
    for (const b of group) {
      if (a===b || distance(a,b)>radius) continue;
      total++;
      if (a.type===source && b.type===target) pairs.push(a.id+'|'+b.id);
    }
    if (a.type===source && targets.some(b=>b!==a)) {
      const d=Math.min(...targets.filter(b=>b!==a).map(b=>distance(a,b)));
      distances.push(d);
      if (d<=radius) contacted++;
    }
  }
  distances.sort((a,b)=>a-b);
  const mid=distances.length/2;
  const medianDistance=mid ? (distances[Math.floor(mid)]+distances[Math.ceil(mid)-1])/2 : null;
  const fraction=mid ? contacted/subjects.length : null;
  const eligible=subjects.reduce((s,a)=>s+targets.filter(b=>a!==b).length,0);
  const expected=group.length<2 ? 0 : eligible/(group.length*(group.length-1))*total;
  return {contacted,fraction,medianDistance,edges:pairs.length,totalEdges:total,expected,
    log2:expected ? Math.log((pairs.length+0.5)/(expected+0.5))/Math.LN2 : null,pairs:pairs.sort()};
}

test('Inclusive distance boundary, source-based zone and independent region',()=>{
  const before=JSON.stringify(fixture);
  const all=analyze(fixture,spec);
  const clipped=analyze(fixture,{...spec,polygon:[[0,0],[20,0],[20,5],[0,5],[0,0]]});
  assert.equal(JSON.stringify(fixture),before);
  assert.deepEqual(all.sections,clipped.sections);
  assert.deepEqual(all.zones,clipped.zones);
  assert.deepEqual(all.matrix,clipped.matrix);
  assert.equal(all.active.totalEdges,8);
  assert.equal(all.active.edges,2);
  assert.equal(all.active.contacted,2);
  assert.equal(all.active.medianDistance,4);
  assert.equal(all.active.fraction,1);
  assert.equal(all.active.expected,1.6);
  assert.equal(all.roi,null);
  assert.equal(clipped.roi.n,3);
  assert.equal(clipped.roi.contacted,1);
  assert.equal(clipped.roi.fraction,0.5);
  assert.equal(clipped.roi.q,null);
  assert.equal(all.zones[0].zone,'Inner');
  assert.equal(all.zones[0].nTarget,0);
  assert.equal(all.zones[0].fraction,1);
  assert.equal(all.zones[0].medianDistance,5);
  near(all.active.log2,Math.log2(2.5/2.1));
  assert.deepEqual(all.curve.map(c=>c.radius),[2.5,5,7.5,10]);
  assert.deepEqual(all.curve.map(c=>c.fraction),[0,1,1,1]);
  const reversed=analyze(fixture,{...spec,polygon:[[0,5],[20,5],[20,0],[0,0]]});
  assert.deepEqual(clipped.roi,reversed.roi);
  const decimals=analyze(cells([['A',.1,0],['B',.4,0],['B',.40000001,0]]),{...spec,radius:.3});
  assert.equal(decimals.active.edges,1);
});

test('Missing types and isolated centroids remain distinct from zero associations',()=>{
  for (const a of [analyze(fixture,{...spec,target:'Missing'}),analyze(fixture,{...spec,source:'Missing'}),
    analyze(fixture,{...spec,source:'C',target:'C'})]) {
    for (const field of ['fraction','p','q','log2','medianDistance']) assert.equal(a.active[field],null);
    for (const field of ['edges','expected','contacted']) assert.equal(a.active[field],0);
  }
  const far=analyze(cells([['A',-1,0],['B',9,0]]),spec).active;
  assert.equal(far.fraction,0); assert.equal(far.medianDistance,10); assert.equal(far.p,null); assert.equal(far.log2,null);
  const empty=analyze(fixture,{...spec,polygon:[[60,0],[61,0],[60,1]]});
  assert.equal(empty.roi.n,0);assert.equal(empty.roi.fraction,null);assert.equal(empty.warnings.length,1);
  assert.equal(empty.warnings[0],'Discovery · No centroids fall within the selected region.');
  const single=analyze(cells([['A',3,4]]),{...spec,target:'A'});
  assert.equal(single.active.n,1);assert.equal(single.active.expected,0);assert.equal(single.active.medianDistance,null);
  const same=analyze(cells([['A',3,4],['A',3,4],['B',-8,-8]]),{...spec,target:'A'});
  assert.equal(same.active.medianDistance,0);assert.equal(same.active.edges,2);
  assert.equal(same.active.contacted,2);assert.equal(same.links.length,2);
});

test('Random grids, duplicate positions, sign changes and same-type pairs agree with all-pairs calculations',()=>{
  let s=14;
  function next(n){s=(Math.imul(1664525,s)+1013904223)>>>0;return s%n;}
  for (let r=0; r<90; r++) {
    const types=['α','β','__proto__','x|y'];
    const a=cells(Array.from({length:5+next(39)},()=>[types[next(4)],next(29)-9,next(25)-11]));
    const source=types[next(4)],target=r%3 ? types[next(4)] : source,radius=1+next(12);
    const o=analyze(a,{...spec,source,target,radius,permutations:0});
    const ref=checkField(a,source,target,radius);
    for (const k of ['medianDistance','fraction','edges','totalEdges','expected','log2','contacted']) near(o.active[k],ref[k]);
    assert.deepEqual(o.links.map(pair=>pair.join('|')).sort(),ref.pairs);
    assert.equal(o.active.p,null);assert.equal(o.active.q,null);
    for (const c of o.curve) {
      const v=checkField(a,source,target,c.radius);
      for (const k of ['fraction','edges','totalEdges','expected','log2','contacted']) near(c[k],v[k]);
    }
    for (const e of o.matrix.flat()) {
      const v=checkField(a,e.source,e.target,radius);
      near(e.log2,v.log2);near(e.edges,v.edges);near(e.expected,v.expected);
    }
    near(o.matrix.flat().reduce((s,t)=>s+t.edges,0),o.active.totalEdges);
    near(o.matrix.flat().reduce((s,t)=>s+t.expected,0),o.active.totalEdges);
  }
});

test('Label permutations agree with an exhaustive reference for distinct and identical types',()=>{
  const a=cells([['A',0,0],['A',1,0],['B',5,0],['C',6,0],['B',10,0],['C',13,0]]);
  // All 6! assignments, with each distinct labeling repeated equally often.
  for (const target of ['A','B']) {
    const config={...spec,source:'A',target,radius:1.2,permutations:9999};
    const result=analyze(a,config).active;
    const edges=[];
    function permute(arr,start) {
      if (start===arr.length) {
        edges.push(checkField(a.map((r,i)=>({...r,type:arr[i]})),'A',target,1.2).edges);
        return;
      }
      for (let i=start; i<arr.length; i++) {
        [arr[i],arr[start]]=[arr[start],arr[i]];
        permute(arr,start+1);
        [arr[i],arr[start]]=[arr[start],arr[i]];
      }
    }
    permute(a.map(c=>c.type),0);
    assert.equal(edges.length,720);
    const e=edges.reduce((s,t)=>s+t,0)/edges.length;
    near(result.expected,e);
    const p=edges.filter(t=>Math.abs(t-e)>=Math.abs(result.edges-e)-1e-12).length/edges.length;
    near(result.p,p,.024);
    near(result.p*10000,Math.round(result.p*10000));
    assert.equal(result.q,result.p);
  }
});

test('Section identity, row-order invariance, fixed seed and BH across eligible whole sections',()=>{
  const rows=[];
  for (let j=0; j<9; j++) for (let i=0;i<19;i++) {
    rows.push(...cells([[j===8?'A':(i+j)%8<4?'A':'B',i*(j%4+1),i%3]],'S'+j).map(c=>({...c,id:String(i)})));
  }
  const options={...spec,section:'S2',permutations:199};
  const o=analyze(rows,options);
  const reverse=analyze(rows.slice().reverse(),{...options,section:'S7'});
  const another=analyze(rows,{...options,source:'B',target:'A'});
  const adjusted=o.sections.filter(row=>row.p!==null);
  assert.equal(adjusted.length,8);
  for (const r of o.sections) {
    assert.deepEqual(r,reverse.sections.find(s=>s.section===r.section));
    assert.equal(r.p,another.sections.find(s=>s.section===r.section).p);
    if (r.p===null) { assert.equal(r.q,null);continue; }
    const q=Math.min(1,...adjusted.filter(s=>s.p>=r.p).map(s=>s.p*adjusted.length/adjusted.filter(z=>z.p<=s.p).length));
    near(r.q,q);
    assert.ok(r.q>=r.p && r.q<=1);
  }
});

test('Bounded map rendering and an explicit all-section permutation fallback',()=>{
  const dense=cells(Array.from({length:400},(_,i)=>[i%2?'A':'B',0,0]),'Dense');
  const o=analyze([...fixture,...dense],{...spec,section:'Dense',permutations:9999});
  assert.equal(o.links.length,2000);assert.equal(o.linksTruncated,true);
  assert.equal(o.active.edges,40000);assert.equal(o.active.totalEdges,159600);
  assert.equal(o.warnings.length,1);
  for (const row of o.sections) {
    assert.equal(row.permutations,0);assert.equal(row.p,null);assert.equal(row.q,null);
  }
  assert.equal(o.active.log2,0);
});

test('Reject invalid mappings, polygon crossings, inconsistent sections and unsafe parameters',()=>{
  for (const patch of [{radius:0},{radius:NaN},{radius:Infinity},{seed:NaN},{permutations:1.2},{permutations:10000},
    {section:'Missing'},{polygon:[[0,0],[1,1],[2,2]]},{polygon:[[0,0],[4,4],[0,4],[4,0]]},{polygon:[[0,0],[4,4]]}])
    assert.throws(()=>analyze(fixture,{...spec,...patch}));
  assert.throws(()=>analyze([...fixture,fixture[0]],spec),/unique/);
  assert.throws(()=>analyze([...fixture,{...fixture[0],id:'new',organ:'Other'}],spec),/conflicting/);
  assert.throws(()=>analyze([],{...spec}),/Load/);
  assert.throws(()=>analyze([{...fixture[0],x:NaN}],spec),/coordinates/);
});

