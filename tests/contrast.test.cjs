'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { compare } = require('../src/contrast.js');
const spec = { axis: 'time', a: 'Before', b: 'After', organ: 'Lung', context: 'Tumor', paired: true, seed: 4231 };
const independent = { ...spec, paired: false };
let index = 0;
function section(subject, time, value, extras = {}) {
  return { subject, time, organ: 'Lung', context: 'Tumor', section: 'roi-' + ++index, value, cohort: 'Discovery', ...extras };
}
function paired(changes, extras = {}) {
  return changes.flatMap((d, i) => [section('ID' + i, 'Before', 10, extras), section('ID' + i, 'After', 10 + d, extras)]);
}
function groups(x, y) {
  return [...x.map((v, i) => section('A' + i, 'Before', v)), ...y.map((v, i) => section('B' + i, 'After', v))];
}
function close(a, b) {
  assert.ok(Math.abs(a - b) < 1e-12, String(a) + ' differs from ' + b);
}

test('no DOM or external dependencies in a fresh browser context', () => {
  const ctx = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/contrast.js'), 'utf8'), ctx);
  assert.equal(ctx.NWContrast.compare([], spec).discovery.nPairs, 0);
  assert.equal(globalThis.NWContrast.compare, compare);
});

test('empty, same level, missing, single, and unrepresented strata', () => {
  const empty = compare([], spec).discovery;
  for (const key of ['ci', 'loo', 'p', 'meanA', 'meanB', 'delta']) assert.equal(empty[key], null);
  assert.equal(empty.method, 'unavailable');
  assert.deepEqual(compare(paired([1]), { ...spec, b: spec.a }).discovery, empty);
  assert.deepEqual(compare(paired([1]), { ...spec, organ: 'Skin' }).discovery, empty);
  const one = compare(paired([-5]), spec).discovery;
  assert.equal(one.delta, -5);
  assert.equal(one.loo, null);
  assert.equal(one.p, null);
  const missing = compare([section('x', 'Before', null)], spec).discovery;
  assert.equal(missing.excluded.missing, 1);
  assert.equal(missing.subjects.length, 0);
  const unrepresented = compare(groups([], [3]), independent).discovery;
  assert.equal(unrepresented.meanA, null);
  assert.equal(unrepresented.meanB, 3);
  assert.equal(unrepresented.delta, null);
});

test('pair differences weight people equally after collapsing replicate sections', () => {
  const sample = [
    section('a', 'Before', 1), section('a', 'Before', 3), section('a', 'After', 5),
    section('b', 'Before', 8), section('b', 'After', 9), section('b', 'After', null),
    section('c', 'Before', 12), section('d', 'After', 5), section('d', 'Before', null),
    section('d', 'Before', 5, { context: 'Reference' }), section('b', 'Before', 22, { organ: 'Brain' })
  ];
  const out = compare(sample, spec).discovery;
  assert.deepEqual(out.excluded, { onlyA: 1, onlyB: 1, overlap: 0, missing: 2 });
  assert.deepEqual(out.subjects, [
    { subject: 'a', a: 2, b: 5, delta: 3, nA: 2, nB: 1 },
    { subject: 'b', a: 8, b: 9, delta: 1, nA: 1, nB: 1 }
  ]);
  assert.equal(out.meanA, 5);
  assert.equal(out.meanB, 7);
  assert.equal(out.delta, 2);
  assert.equal(out.sections, 9);
  assert.equal(out.usedSections, 5);
  assert.equal(out.nPairs, 2);
  assert.deepEqual(out.loo, [1, 3]);
  assert.equal(out.draws, 4);
  assert.equal(out.p, 0.5);
  assert.equal(out.ci, null);
});

test('cross-cohort subject check uses all strata even when a metric is missing', () => {
  const rows = paired([1, 1, 1, 1, 1]);
  const holdout = paired([-2, -2, -2, -2, -2], { cohort: 'Validation' })
    .map(r => ({ ...r, subject: 'V' + r.subject }));
  const out = compare([...rows, ...holdout, section('ID3','Before',null,{ organ: 'Brain', cohort: 'Validation' })], spec);
  assert.deepEqual(out.overlap, ['ID3']);
  assert.equal(out.discovery.delta, 1);
  assert.equal(out.validation.delta, -2);
  for (const c of [out.discovery, out.validation]) {
    assert.deepEqual(c.ci, [c.delta, c.delta]);
    assert.deepEqual(c.loo, [c.delta, c.delta]);
    assert.equal(c.p, 2 / 32);
    assert.equal(c.draws, 32);
    assert.equal(c.method, 'exact');
  }
});

test('independent contrast removes all subjects recorded in both arms', () => {
  const rows = [
    ...groups([1, 2], [3, 4]),
    section('overlap', 'Before', 321), section('overlap', 'After', 123),
    section('missingB', 'Before', 456), section('missingB', 'After', null)
  ];
  const out = compare(rows, independent).discovery;
  assert.equal(out.nA, 2);
  assert.equal(out.nB, 2);
  assert.equal(out.nPairs, 0);
  assert.equal(out.excluded.overlap, 2);
  assert.equal(out.excluded.missing, 1);
  assert.equal(out.usedSections, 4);
  assert.equal(out.delta, 2);
  assert.deepEqual(out.loo, [1.5, 2.5]);
  assert.equal(out.draws, 6);
  assert.equal(out.p, 2 / 6);
  assert.equal(out.ci, null);
  assert.ok(out.subjects.every(s => s.delta === null && (s.nA + s.nB === 1)));
});

test('organ and context contrasts hold both other dimensions fixed', () => {
  const rows = [
    section('1', 'Before', 2), section('2', 'Before', 5, { context: 'Inflammation' }),
    section('3', 'Before', 4, { organ: 'Brain' }),
    section('4', 'After', 45, { organ: 'Brain' }), section('5', 'Before', 51, { organ: 'Brain', context: 'Inflammation' })
  ];
  const ctx = { ...independent, axis: 'context', time: 'Before', a: 'Tumor', b: 'Inflammation' };
  const organ = { ...independent, axis: 'organ', time: 'Before', a: 'Lung', b: 'Brain' };
  assert.equal(compare(rows, ctx).discovery.delta, 3);
  assert.equal(compare(rows, organ).discovery.delta, 2);
  assert.equal(compare(rows, { ...organ, a: 'Brain', b: 'Lung' }).discovery.delta, -2);
  assert.equal(compare(rows, { ...ctx, organ: 'Brain' }).discovery.delta, 47);
});

test('ties, small units and large offsets retain exact tails', () => {
  const a = compare(paired([0, 0, 0]), spec).discovery;
  assert.equal(a.p, 1);
  assert.equal(a.draws, 8);
  assert.equal(compare(groups([0, 0], [0, 0]), independent).discovery.p, 1);
  for (const [base, scale] of [[0, 1e-19], [1e12, 1], [0, 0.1]]) {
    const rows = groups([base,base+scale], [base+2*scale,base+3*scale]);
    close(compare(rows, independent).discovery.p, 1/3);
  }
});

test('independent exact enumeration agrees with a bitmask oracle on unequal arms', () => {
  const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
  for (let m=2; m<=5; m++) for (let n=2; n<=5; n++) {
    const values = Array.from({ length: m+n }, (_, i) => (19*i + 11*m + 5*n) % 7);
    const obs = avg(values.slice(m))-avg(values.slice(0, m));
    let total = 0, hits = 0;
    for (let mask = 0; mask < 2 ** values.length; mask++) {
      const a = [], b = [];
      values.forEach((v, i) => (mask & (1 << i) ? a : b).push(v));
      if (a.length !== m) continue;
      total++;
      if (Math.abs(avg(b) - avg(a)) >= Math.abs(obs) - 1e-12) hits++;
    }
    const out = compare(groups(values.slice(0,m), values.slice(m)), independent).discovery;
    close(out.delta, obs);
    close(out.p, hits / total);
    assert.equal(out.draws, total);
    assert.equal(!!out.ci, m >= 5 && n >= 5);
  }
});

test('paired exact enumeration counts zero changes with multiplicity', () => {
  assert.equal(compare(paired([1, 2, 0]), spec).discovery.p, 4 / 8);
  assert.equal(compare(paired([1, 2, -3]), spec).discovery.p, 1);
  assert.equal(compare(paired(Array(15).fill(1)), spec).discovery.draws, 32768);
});

test('Monte Carlo and subject bootstrap are deterministic across row orders', () => {
  for (const [rows, opts] of [
    [paired(Array.from({length: 16}, (_, i) => i % 7 - 2)), spec],
    [groups([0,3,6,4,5,6,7,8,9], [2,3,6,5,8,6,7,8,7]), independent]
  ]) {
    const saved = JSON.stringify(rows);
    const out = compare(rows, opts).discovery;
    assert.equal(JSON.stringify(rows), saved);
    assert.deepEqual(out, compare(rows.slice().reverse(), opts).discovery);
    assert.equal(out.method, 'monte-carlo');
    assert.equal(out.draws, 4999);
    assert.ok(out.p >= 1/5000 && out.p <= 1);
    close(out.p * 5000, Math.round(out.p * 5000));
    assert.ok(out.ci[0] < out.delta && out.ci[1] > out.delta);
    assert.ok(out.loo[0] <= out.delta && out.loo[1] >= out.delta);
    const other = compare(rows, { ...opts, seed: 9 }).discovery;
    assert.equal(out.delta, other.delta);
    assert.deepEqual(out.loo, other.loo);
    assert.notDeepEqual([out.ci,out.p], [other.ci,other.p]);
  }
});

test('invalid metadata, duplicate sections and invalid settings fail explicitly', () => {
  const x = section('a', 'Before', 0);
  assert.throws(() => compare([x, x], spec), /per section/);
  assert.throws(() => compare([{...x, cohort: 'External'}], spec), /cohort/);
  assert.throws(() => compare([{...x, subject: ''}], spec), /IDs/);
  for (const value of [NaN, Infinity, '11', undefined]) {
    assert.throws(() => compare([{...x,value}], spec), /finite/);
  }
  assert.throws(() => compare([], { ...spec, seed: NaN }), /seed/);
  assert.throws(() => compare([], { ...spec, axis: 'cohort' }), /axis/);
  assert.throws(() => compare([], { ...spec, paired: 'false' }), /paired/);
});

test('switching the two levels mirrors every interval and preserves sampled p values', () => {
  const examples = [
    [groups([0,3,6,4,5,6,7,8,9], [2,3,6,5,8,6,7,8,7,2]), independent],
    [paired(Array.from({length:23},(_,i) => (i%8)/7-0.3)), spec]
  ];
  for (const [rows, plan] of examples) {
    const forward = compare(rows, plan).discovery;
    const reverse = compare(rows, { ...plan, a:plan.b, b:plan.a }).discovery;
    assert.equal(forward.method, 'monte-carlo');
    assert.equal(forward.p, reverse.p);
    assert.equal(forward.delta, -reverse.delta);
    for (const key of ['ci','loo']) {
      close(forward[key][0], -reverse[key][1]);
      close(forward[key][1], -reverse[key][0]);
    }
  }
});

test('omission and contrast estimates retain small residuals beside a large value', () => {
  const rows = [1e9,1e-10,1e-10].flatMap((v,i) => [
    section(String(i),'Before',0),section(String(i),'After',v)
  ]);
  assert.equal(compare(rows,spec).discovery.loo[0],1e-10);
  const x = compare(groups([1e9,0,0],[1e9,0,1e-10]),independent).discovery;
  close(x.delta / (1e-10/3),1);
  rows.at(-1).value = -1e9;
  close(compare(rows,spec).discovery.delta / (1e-10/3),1);
});

test('extreme units avoid overflow or underflow for finite representable contrasts', () => {
  for (const unit of [1e308,1e-300]) {
    const x=compare(groups(Array(5).fill(unit), Array(5).fill(1.2*unit)),independent).discovery;
    for (const v of [x.delta,...x.ci,...x.loo]) close(v/unit,.2);
    assert.equal(x.p,2/252);
  }
  assert.throws(() => compare(groups([-1e308],[1e308]),independent), /numeric range/);
});

test('one repeated-section mean and an equal single-section fraction never split groups by rounding',()=>{
  for(const count of [5,18])for(const design of [spec,independent]){
    const x=[];
    for(let i=0;i<count;i++){
      x.push(section('A'+i,'Before',1/10),section('A'+i,'Before',1/5),
        section((design.paired?'A':'B')+i,'After',3/20));
    }
    for(const opts of [design,{...design,a:'After',b:'Before'}]){
      const out=compare(x,opts).discovery;
      assert.equal(out.delta,0);
      assert.equal(out.p,1);
      assert.deepEqual(out.ci,[0,0]);
      assert.deepEqual(out.loo,[0,0]);
      assert.equal(out.method,count===5?'exact':'monte-carlo');
      if(design.paired)assert.ok(out.subjects.every(s=>s.delta===0));
    }
  }
  assert.equal(compare(groups([.1,.2],[.15,.15]),independent).discovery.delta,0);
  assert.equal(compare(groups([.1,.2],[.15,.15]),spec).discovery.delta,null);
  const near = compare(groups([1,1],[1+1e-12,1+1e-12]),independent).discovery;
  assert.ok(near.delta>0);
  assert.equal(near.p,1/3);
});

test('validation exclusion covers discovery IDs outside the selected stratum with missing outcomes',()=>{
  const held={cohort:'Validation'};
  const initial=[...paired([1,1,1]),section('Other','Before',null,{organ:'Brain'})];
  const second=paired([1,2,3],held).map(r=>({...r,subject:'V'+r.subject}));
  const extra=[
    ...paired([85],held),section('Other','Before',0,held),section('Other','After',120,held),
    section('Absent','After',null,held),section('Absent','Before',null,held),
    section('Partial','Before',1,held),section('Partial','After',null,held)
  ];
  const out=compare([...initial,...second,...extra],spec);
  const v=out.validation, ref=compare(second,spec).validation;
  assert.deepEqual(out.overlap,['ID0','Other']);
  assert.deepEqual(out.discovery,compare(initial,spec).discovery);
  for(const k of ['subjects','nPairs','delta','p','loo','draws','usedSections'])assert.deepEqual(v[k],ref[k]);
  assert.equal(v.excludedShared,2);assert.equal(v.excludedUnusable,1);
  assert.equal(v.excluded.onlyA,1);assert.equal(v.excluded.missing,3);
  assert.deepEqual(v.eligibility.find(s=>s.subject==='Partial'),
    {subject:'Partial',status:'No usable B',nA:1,nB:0,totalA:1,totalB:1,missing:1});
  assert.equal(v.eligibility.filter(s=>s.status==='Seen in discovery').length,2);
  assert.equal(v.eligibility.find(s=>s.subject==='Absent').status,'No usable outcome');
  assert.equal(v.eligibility.reduce((t,s)=>t+s.totalA+s.totalB,0),v.sections);
  assert.equal(v.eligibility.filter(s=>s.status==='Included').reduce((t,s)=>t+s.nA+s.nB,0),v.usedSections);
  assert.equal(compare([...initial,...paired([7,8,9],held)],spec).validation.delta,null);
});

test('independent eligibility separates within-arm overlap, failed endpoints and prior discovery enrollment',()=>{
  const held={cohort:'Validation'};
  const rows=[...groups([2,4],[1,7]),
    section('A0','Before',991,held),section('S','Before',66,held),section('S','After',null,held),
    section('E','After',null,held),section('X','Before',1,held),section('X','Before',3,held),
    section('Y','After',4,held)];
  const out=compare(rows,independent).validation;
  assert.deepEqual([out.nA,out.nB,out.usedSections,out.sections],[1,1,3,7]);
  assert.equal(out.delta,2);
  assert.deepEqual([out.excludedShared,out.excludedUnusable,out.excluded.overlap],[1,1,1]);
  assert.equal(out.eligibility.find(s=>s.subject==='S').status,'Both levels in independent design');
  assert.throws(()=>compare([section('A0 ','Before',4)],independent),/IDs/);
  assert.equal(compare(rows,{...independent,b:''}).discovery.sections,0);
});

test('balanced changes and signed section averages have no spurious direction',()=>{
  const matched=[section('a','Before',.20),section('a','After',.21),
    section('b','Before',.70),section('b','After',.69)];
  const balanced=groups([0,.1,.2,.0001],[0,.15,.15,.0001]);
  for(const [rows,plan] of [[matched,spec],[balanced,independent]]){
    for(const opts of [plan,{...plan,a:plan.b,b:plan.a}]){
      const out=compare(rows,opts).discovery;
      assert.equal(out.delta,0);
      assert.equal(out.p,1);
    }
  }
  const rows=[section('s','Before',0),...[.1,.2,-.3].map(v=>section('s','After',v))];
  const x=compare(rows,spec).discovery;
  assert.equal(x.subjects[0].b,0);
  assert.equal(x.delta,0);
  matched[3].value+=1e-12;
  assert.ok(compare(matched,spec).discovery.delta>0);
});

test('a large observation cannot turn distinguishable allocations into tied tails',()=>{
  const matched=values=>values.flatMap((v,i)=>[
    section(String(i),'Before',0),section(String(i),'After',v)
  ]);
  const cases=[
    [matched([1e5,1e-10,1e-10]),spec,2/8],
    [groups([0,1e-10],[2e-10,1e5]),independent,2/6],
    [groups([.2,.2+1e-11],[.2+2e-11,1e5]),independent,2/6],
    [groups([1e5,2e-10],[0,1e-10,0]),independent,1/10],
    [matched([1e5,1e-14,1e-14,0]),spec,4/16],
    [groups([0,1e-300],[2e-300,1]),independent,2/6]
  ];
  for(const [rows,plan,expected] of cases){
    for(const opts of [plan,{...plan,a:plan.b,b:plan.a}]){
      const c=compare(rows,opts).discovery;
      assert.equal(c.method,'exact');
      assert.equal(c.p,expected);
    }
  }
  // Either scale gives the same extremal assignments. Check the sampled
  // paths against the same seed applied to well-separated small integers.
  for(const [build,plan] of [
    [big=>matched([big,...Array(17).fill(1)]),spec],
    [big=>groups(Array(9).fill(0),[big,...Array(8).fill(1)]),independent]
  ]){
    const ordinary=compare(build(100),plan).discovery;
    const wide=compare(build(1e18),plan).discovery;
    assert.equal(wide.method,'monte-carlo');
    assert.equal(wide.p,ordinary.p);
    assert.ok(wide.p<.01);
  }
});
