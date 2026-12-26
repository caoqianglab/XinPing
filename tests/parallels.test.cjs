'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { evaluate } = require('../src/parallels.js');

const plan = Object.freeze({
  time: 'Before', metric: 'fraction', paired: false,
  reference: 'Reference', tumor: 'Tumor', inflammation: 'Inflammation'
});
const matched = { ...plan, paired: true };
let next = 0;
function row(subject, context, fraction, extra = {}) {
  return {
    section: 'Field-' + ++next, cohort: 'Discovery', organ: 'Brain', time: 'Before',
    subject, context, fraction, ...extra
  };
}
function triple(subject, values, extra = {}) {
  return [plan.reference, plan.tumor, plan.inflammation]
    .map((label, i) => row(subject, label, values[i], extra));
}
function counts(item) {
  return [item.nReference, item.nTumor, item.nInflammation, item.omitted];
}
function near(actual, expected) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-12,
    String(actual) + ' differs from ' + expected);
}

test('Parallels loads offline and requires three distinct, explicitly assigned labels', () => {
  const ctx = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/parallels.js'), 'utf8'), ctx);
  assert.equal(typeof ctx.NWParallels.evaluate, 'function');
  const rows = triple('A', [0.3, 0.4, 0.5]);
  assert.equal(ctx.NWParallels.evaluate(rows, matched)[0].pattern, 'Both higher');
  assert.deepEqual(evaluate([], plan), []);
  for (const patch of [{reference:''}, {tumor:null}, {inflammation:undefined},
    {tumor:plan.reference}, {tumor:plan.inflammation}, {reference:plan.inflammation}]) {
    assert.deepEqual(evaluate(rows, {...matched,...patch}), []);
  }
});

test('Repeated sections receive equal weight within one subject and one vote across subjects', () => {
  const rows = [
    row('R1','Reference',0),row('R1','Reference',0.5),row('R1','Reference',null),
    row('R2','Reference',0.75),
    row('T1','Tumor',0.5),row('T1','Tumor',1),row('T1','Tumor',0.75),
    row('I1','Inflammation',0),row('I2','Inflammation',0.5)
  ];
  const snapshot = JSON.stringify(rows);
  const [o] = evaluate(rows, plan);
  assert.equal(JSON.stringify(rows),snapshot);
  assert.deepEqual(counts(o),[2,1,2,0]);
  near(o.meanReference,0.5);
  near(o.meanTumor,0.75);
  near(o.meanInflammation,0.25);
  near(o.tumorShift,0.25);
  near(o.inflammationShift,-0.25);
  assert.equal(o.pattern,'Opposite');
  assert.deepEqual(evaluate([...rows].reverse(),plan),[o]);
});

test('Independent comparisons exclude shared IDs within an organ, including a second context with no usable value', () => {
  const rows = [
    row('kept1','Reference',0.6),row('kept2','Tumor',0.3),row('kept3','Inflammation',0.1),
    ...triple('all three',[1,1,1]),
    row('two','Reference',0.4),row('two','Inflammation',0.7),
    row('two','Reference',1),row('one missing','Tumor',0.4),
    row('one missing','Reference',null),row('none','Tumor',null),
    row('two','Tumor',0.4,{organ:'Lung'}),
    row('kept1','Inflammation',0.8,{organ:'Lung'}),
    row('shared only in brain','Reference',0.2,{organ:'Lung'})
  ];
  const out = evaluate(rows,plan);
  assert.equal(out.length,2);
  const brain=out.find(x=>x.organ==='Brain'),lung=out.find(x=>x.organ==='Lung');
  assert.deepEqual(counts(brain),[1,1,1,4]);
  near(brain.meanReference,0.6); near(brain.tumorShift,-0.3); near(brain.inflammationShift,-0.5);
  assert.equal(brain.pattern,'Both lower');
  assert.deepEqual(counts(lung),[1,1,1,0]);
  near(lung.meanReference,0.2); near(lung.tumorShift,0.2); near(lung.inflammationShift,0.6);
  assert.equal(lung.pattern,'Both higher');
});

test('Matching retains complete subject triples, averages repeated sections and handles genuine zeros', () => {
  const rows = [
    ...triple('P',[0,0.75,0.5]), row('P','Reference',0.5),
    row('P','Inflammation',null),row('P','Tumor',0.25),
    ...triple('Q',[0.5,0.75,0.75]),
    row('R','Reference',0),row('R','Tumor',1),
    ...triple('S',[0,0,null]),...triple('T',[0.25,NaN,0.25]),
    ...triple('U',[Infinity,0.5,0.5])
  ];
  const [o]=evaluate(rows,matched);
  assert.deepEqual(counts(o),[2,2,2,4]);
  near(o.meanReference,0.375); near(o.meanTumor,0.625); near(o.meanInflammation,0.625);
  near(o.tumorShift,0.25); near(o.inflammationShift,0.25);
  assert.equal(o.pattern,'Both higher');
  const incomplete=evaluate([row('P','Reference',0),row('P','Tumor',1),
    row('P','Inflammation',0.5,{organ:'Lung'})],matched);
  assert.equal(incomplete.length,2);
  for (const a of incomplete) {
    assert.deepEqual(counts(a),[0,0,0,1]);
    assert.equal(a.meanReference,null);
    assert.equal(a.tumorShift,null); assert.equal(a.inflammationShift,null);
    assert.equal(a.pattern,'Incomplete');
  }
});

test('Validation sections, other times and unrelated contexts cannot fill triples or change exclusions', () => {
  const held={cohort:'Validation'}, later={time:'After'};
  const distractors=[...triple('A',[1,1,1],held),...triple('B',[1,1,1],later),
    ...triple('O',[0,0,1],{...held,organ:'Lung'}),row('A','Other',0.9)];
  assert.deepEqual(evaluate(distractors,plan),[]);
  const rows=[row('A','Reference',0.4),row('B','Tumor',0.1),row('C','Inflammation',0.9)];
  assert.deepEqual(evaluate(rows.concat(distractors),plan),evaluate(rows,plan));
  const partial = [row('A','Reference',0.1),row('A','Tumor',0.5),row('A','Inflammation',0.8,held),
    row('A','Inflammation',0.7,later),row('A','Other',0.6)];
  assert.deepEqual(counts(evaluate(partial,matched)[0]),[0,0,0,1]);
  const [late]=evaluate(distractors,{...matched,time:'After'});
  assert.deepEqual(counts(late),[1,1,1,0]); assert.equal(late.pattern,'Zero shift');
});

test('Missing means stay unavailable while a usable second contrast remains visible', () => {
  const [o]=evaluate([row('r','Reference',0.3),row('t','Tumor',undefined),
    row('i','Inflammation',0.8)],plan);
  assert.deepEqual(counts(o),[1,0,1,1]);
  assert.equal(o.meanTumor,null);assert.equal(o.tumorShift,null);
  near(o.inflammationShift,0.5);assert.equal(o.pattern,'Incomplete');
  const [noBase]=evaluate([row('t','Tumor',0.2),row('i','Inflammation',0.8)],plan);
  assert.equal(noBase.meanReference,null);
  assert.equal(noBase.tumorShift,null);assert.equal(noBase.inflammationShift,null);
  near(noBase.meanTumor,0.2);near(noBase.meanInflammation,0.8);
});

test('Direction follows the chosen metric and user labels, with a common reference for each organ', () => {
  const labels={...matched,metric:'log2',reference:'Normal',tumor:'Glioma',inflammation:'Chronic'};
  const rows=['Normal','Glioma','Chronic'].map((k,i)=>
    row('P',k,0.5,{log2:[-2,-1,-3][i],medianDistance:[5,4,2][i]}));
  const [o]=evaluate(rows,labels);
  assert.equal(o.pattern,'Opposite');
  near(o.tumorShift,1); near(o.inflammationShift,-1);
  assert.equal(evaluate(rows,{...labels,metric:'medianDistance'})[0].pattern,'Both lower');
  assert.equal(evaluate(rows,{...labels,metric:'fraction'})[0].pattern,'Zero shift');
  assert.equal(evaluate(triple('P',[0.1+0.2,0.3,0.8]),matched)[0].pattern,'Zero shift');
  const [swapped]=evaluate(rows,{...labels,tumor:'Chronic',inflammation:'Glioma'});
  near(swapped.tumorShift,-1);near(swapped.inflammationShift,1);
});

test('Direction uses relative precision and remains stable for extreme distance units', () => {
  for (const unit of [1e-250,1e-16,1,1e300]) {
    const rows = triple('ID',[1,1.1,.8]).map(r=>({...r,medianDistance:r.fraction*unit}));
    const [result] = evaluate(rows,{...matched,metric:'medianDistance'});
    assert.equal(result.pattern,'Opposite');
    near(result.tumorShift/unit,.1);
    near(result.inflammationShift/unit,-.2);
  }
  const [tie]=evaluate(triple('ID',[0.1+0.2,0.3,0.8]),matched);
  assert.equal(tie.tumorShift,0);
  assert.equal(tie.pattern,'Zero shift');
});

test('Unique sections and subject IDs are necessary for every included record', () => {
  const rows=triple('a',[.3,.4,.5]);
  assert.throws(()=>evaluate([...rows,rows[0]],matched),/per section/);
  assert.throws(()=>evaluate(triple(' ',[.3,.4,.5]),matched),/subject IDs/);
  assert.throws(()=>evaluate(rows,{...matched,metric:'typo'}),/outcome/);
  const other=triple('B',[.5,.1,.2],{organ:'Abdomen'});
  const joined=rows.concat(other);
  assert.deepEqual(evaluate(joined,matched),evaluate([...joined].reverse(),matched));
});

test('Role choices survive restore and no context is assigned from an ambiguous name', () => {
  const ctx={unique:a=>[...new Set(a)],metrics:{fraction:'Contact fraction'}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/parallels.js'),'utf8'),ctx);
  const data={discovery:triple('A',[.2,.5,.3])};
  assert.equal(ctx.parallelConfig(data).tumor,'Tumor');
  const cleared={...plan,reference:''};
  assert.equal(ctx.parallelConfig(data,cleared).reference,'');
  const duplicate=ctx.parallelConfig(data,{...plan,tumor:'Reference'});
  assert.equal(duplicate.tumor,'Reference');
  assert.deepEqual(Array.from(ctx.NWParallels.evaluate(data.discovery,duplicate)),[]);
  data.discovery.push(row('b','Cancer',.1));
  assert.equal(ctx.parallelConfig(data).tumor,'');
  data.discovery=[row('x','Non-tumor',.1),row('y','No inflammation',.3),row('z','Control',.4)];
  assert.equal(ctx.parallelConfig(data).tumor,'');
  assert.equal(ctx.parallelConfig(data).inflammation,'');
  assert.equal(ctx.parallelLabel('W'.repeat(100),183,17).length<=11,true);
});

test('CSV-ready parallel rows describe their cell pair, units, cohort and simulation status', () => {
  const ctx={S:{parallel:matched,query:{source:'A',target:'B',radius:4},R:{sections:triple('A',[.2,.5,.3])},synthetic:true}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/parallels.js'),'utf8'),ctx);
  const [r]=ctx.parallelData();
  assert.equal(r.source,'A');assert.equal(r.target,'B');assert.equal(r.radius_um,4);
  assert.equal(r.cohort,'Discovery');assert.equal(r.simulated,true);assert.equal(r.unit,'proportion');
  near(r.tumorShift,.3);
});

test('omission ledger separates unavailable cases from shared or incomplete subjects',()=>{
  const x=[...triple('Full',[.5,.4,.6]),row('Absent','Reference',null),row('Partial','Tumor',.7)];
  const a=evaluate(x,matched)[0],b=evaluate(x,plan)[0];
  assert.deepEqual([a.omitted,a.unusable,a.incomplete,a.shared],[2,1,1,0]);
  assert.deepEqual([b.omitted,b.unusable,b.incomplete,b.shared],[2,1,0,1]);
  assert.throws(()=>evaluate(x,{...matched,paired:'false'}),/independent/);
  assert.throws(()=>evaluate([row('A','Tumor',.5,{section:null})],matched),/section ID/);
  assert.throws(()=>evaluate([row('A ','Tumor',.5)],matched),/subject IDs/);
});

test('balanced signed readings and small matched shifts retain the intended direction',()=>{
  const signed=[...triple('P',[0,.1,.5]),row('P','Tumor',.2),row('P','Tumor',-.3)]
    .map(r=>({...r,log2:r.fraction}));
  const zero=evaluate(signed,{...matched,metric:'log2'})[0];
  assert.equal(zero.meanTumor,0);
  assert.equal(zero.tumorShift,0);
  assert.equal(zero.pattern,'Zero shift');
  const balanced=[...triple('A',[.2,.21,.25]),...triple('B',[.7,.69,.75])];
  assert.equal(evaluate(balanced,matched)[0].pattern,'Zero shift');
  const scaled=[...triple('A',[1e5,1e5,1e5]),...triple('B',[0,1e-12,2e-12])]
    .map(r=>({...r,medianDistance:r.fraction}));
  const out=evaluate(scaled,{...matched,metric:'medianDistance'})[0];
  assert.equal(out.tumorShift,5e-13);
  assert.equal(out.inflammationShift,1e-12);
  assert.equal(out.pattern,'Both higher');
  const opposing=[...triple('A',[1e308,-1e308,0]),...triple('B',[-1e308,1e308,0])]
    .map(r=>({...r,log2:r.fraction}));
  assert.equal(evaluate(opposing,{...matched,metric:'log2'})[0].pattern,'Zero shift');
});
