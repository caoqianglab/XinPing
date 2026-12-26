'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { COLUMNS, parse, convert, check, csv, teaching } = require('../src/data.js');
const { analyze } = require('../src/engine.js');
const { compare } = require('../src/contrast.js');

function read(text, scale = 1, defaults = {}) {
  const tab = parse(text);
  return convert(tab, tab.map, scale, defaults);
}
function record(extra = {}) {
  return {
    section: 'S', id: 'A', x: 1, y: 2, type: 'T cell',
    subject: 'P01', organ: 'Lung', context: 'Tumor', time: 'Before',
    cohort: 'Discovery', zone: 'Margin', ...extra
  };
}
function runWorker(cells, options) {
  let message;
  const browser = { NWEngine: { analyze }, postMessage(response) { message = structuredClone(response); } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/worker.js'), 'utf8'), browser);
  browser.onmessage({ data: { cells, options } });
  assert.ok(message, 'Worker did not answer.');
  assert.equal(message.error, undefined);
  return message.result;
}

test('Browser loading creates no demo records and accepts the minimum X, Y and type input', () => {
  const browser = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/calibration.js'), 'utf8'), browser);
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/data.js'), 'utf8'), browser);
  const api = browser.NWData;
  assert.equal(typeof api.teaching, 'function');
  assert.ok(!Object.values(api).some(v => Array.isArray(v) && v.some(c => c && c.section)));
  const tab = api.parse('Y,Annotation,X\n-4.25,Microglia,1.5\n.5,CD8 T cell,+2.');
  const actual = JSON.parse(JSON.stringify(api.convert(tab, tab.map)));
  assert.deepEqual(actual[0], record({
    section: 'Section 1', id: 'Cell 1', subject: 'Section 1', type: 'Microglia',
    x: 1.5, y: -4.25, organ: 'Unspecified', context: 'Unspecified',
    time: 'Unspecified', zone: 'Whole section'
  }));
  assert.equal(actual[1].id, 'Cell 2');
  assert.equal(actual[1].y, 0.5);
  assert.equal(check(actual).sections[0].n, 2);
});

test('BOM, Unicode, quoted delimiters, escape pairs and ignored multiline annotations', () => {
  const source = '\uFEFF"Slide ID","Object ID","Centroid X (µm)","Y centroid (μm)",Phenotype,Patient,Tissue,Diagnosis,Visit,Split,Compartment,"Notes, A;B"\r\n' +
    '\r\n  "脑, left" ,001,-1.2e+2,.5,"CD8, ""bright""",供者α,Brain,Tumor,Before,Holdout,Core,"line 1\r\nline 2, note"\r\n' +
    '"脑, left",002,1.5,+2,"B ""α"" cell",供者α,Brain,Tumor,Before,Validation,Margin,\r\n';
  const tab = parse(new TextDecoder('utf-8', { ignoreBOM: true }).decode(new TextEncoder().encode(source)));
  assert.equal(tab.headers.length, 12);
  assert.equal(tab.rows.length, 2);
  assert.equal(tab.rows[0][11], 'line 1\r\nline 2, note');
  assert.deepEqual(COLUMNS.map(k => tab.map[k]), COLUMNS.map((_, i) => i));
  const records = convert(tab, tab.map);
  assert.deepEqual(records[0], record({
    section:'脑, left', id:'001', subject:'供者α', x:-120, y:0.5,
    type:'CD8, "bright"', organ:'Brain', cohort:'Validation', zone:'Core'
  }));
  assert.equal(records[1].type, 'B "α" cell');
  assert.equal(records[1].id, '002');
  assert.equal(records[1].cohort, 'Validation');
});

test('Delimiter detection ignores leading empty lines and delimiters in quoted headers', () => {
  const tab = parse('\uFEFF\r\n \r\nx,y,type,"a;\t;b"\n1,2,"T; cell",c\n');
  assert.deepEqual(tab.headers, ['x','y','type','a;\t;b']);
  assert.equal(convert(tab, tab.map)[0].type, 'T; cell');
  assert.equal(read('X;Y;Type\r1;2;"A, B"\r\r3;4;C\r')[0].type, 'A, B');
});

test('TSV preserves empty ignored fields in the final row with and without a final newline', () => {
  const source='x_location\ty_location\tcell_type\toptional\talso optional\r\n' +
    '2\t-3\tB cell\t.\t\r\n4\t6\tStromal\t\t';
  for (const suffix of ['', '\r\n', '\n\n']) {
    const tab = parse(source + suffix);
    assert.deepEqual(tab.rows[1], ['4','6','Stromal','','']);
    const data = convert(tab, tab.map, 0.25, {section:'Slice 06',organ:'Brain',zone:'Inner'});
    assert.equal(data[0].x, 0.5); assert.equal(data[0].y, -0.75);
    assert.equal(data[1].y, 1.5);
    assert.equal(data[1].subject, 'Slice 06'); assert.equal(data[0].zone, 'Inner');
  }
});

test('Manual mapping enforces one source column per role and leaves source rows intact', () => {
  const tab = parse('X dim,Y dim,Description,Code\n+1,0.2e1,T cell,001\n2,3,Endothelial,002');
  const snapshot = JSON.stringify(tab);
  assert.throws(() => convert(tab, tab.map), /Map both/);
  const map = {...tab.map, x:0, y:1, type:2, id:3};
  assert.throws(() => convert(tab, {...map, subject:3}), /more than once/);
  assert.throws(() => convert(tab, {...map, x:1}), /more than once/);
  const results = convert(tab, map, 2.5);
  assert.equal(results[0].id, '001'); assert.equal(results[0].x, 2.5);
  assert.equal(results[0].y, 5); assert.equal(results[1].x, 5);
  assert.equal(JSON.stringify(tab), snapshot);
  for (const bad of [0, -1, NaN, Infinity, '1']) assert.throws(() => convert(tab, map, bad), /positive scale/);
});

test('Rejects malformed encodings, broken tables, missing coordinates and out-of-range values', () => {
  for (const text of ['', 'x,y,type', 'x,y\n1,2', 'x,x,type\n3,5,B', 'x,y, \n3,5,B',
    'x,y,type\n1,2', 'x,y,type\n1,2,B,x', 'x,y,type\n1,2,"unclosed',
    'x,y,type\n1,2,"quoted"x', 'x,y,type\n1,2,\0', 'x,y,type\n1,2,\ufffd']) {
    assert.throws(() => parse(text));
  }
  for (const bad of ['', '--1', '1e', '1.2.3', '1px', 'NaN', 'null', 'Infinity',
    '0xff', '"1,2"', '1e500', '1e-500', '-.2E-450', '1000000001', '-1e10']) {
    assert.throws(() => read('x,y,type\n'+bad+',1,B'));
  }
  assert.throws(() => read('x,y,type\n9e8,1,B', 2), /coordinate/);
  assert.throws(() => read('x,y,type\n1e-300,2,B', 1e-50), /coordinate/);
  assert.equal(read('x,y,type\n0e-900,2,B')[0].x, 0);
  assert.throws(() => read('x,y,type\n1,2,"Alpha\nBeta"'), /label/);
  assert.throws(() => read('x,y,type\n1,2,'), /label/);
  assert.throws(() => read('x,y,type,cohort\n1,2,A,Training'), /cohort/i);
  assert.equal(read('x,y,type,cohort\n1,2,A,RePLicaTION')[0].cohort, 'Validation');
});

test('Validates metadata per section and separately flags duplicate positions and subject overlap', () => {
  const rows = [
    record(), record({id:'B', zone:'Core', type:'Myeloid'}),
    record({section:'S2', cohort:'Validation'}), record({id:'B', section:'S2', cohort:'Validation', x:3})
  ];
  const meta = check(rows);
  assert.deepEqual(meta.sections.map(s => [s.section,s.n]), [['S',2],['S2',2]]);
  assert.deepEqual(meta.types, ['T cell','Myeloid']);
  assert.deepEqual(meta.overlap, ['P01']);
  assert.equal(meta.coincident, 1);
  assert.throws(() => check([record(),record({x:4})]), /Repeated cell ID/);
  for (const key of ['subject','organ','time','context','cohort']) {
    assert.throws(() => check([record(), record({id:'B',[key]:key==='cohort' ? 'Validation' : 'Other'})]), /changes within section/);
  }
  for (const patch of [{id:''},{zone:'   '},{type:'Label\nbreak'},{organ:'a'.repeat(151)},
    {time:' after'},{section:'A\0B'},{x:Infinity},{y:NaN},{x:null},{id:23}])
    assert.throws(() => check([record(patch)]));
  assert.throws(() => check([null]));
  assert.throws(() => check([]));
  assert.equal(check([record({section:'__proto__',type:'constructor'})]).types[0], 'constructor');
});

test('Size and cardinality checks reject inputs exceeding the supported dimensions', () => {
  assert.throws(() => parse(Array.from({length:513}, (_,i) => 'H'+i).join(',')+'\n1,2,A'), /512/);
  assert.throws(() => check(new Array(150001)), /150,000/);
  for (const [key,cap] of [['section',5000], ['zone',1000], ['type',128]]) {
    const rows=Array.from({length:cap+1}, (_,i) => record({id:String(i),[key]:'key-'+i}));
    assert.equal(check(rows.slice(0,-1)).sections.length, key==='section'?cap:1);
    assert.throws(() => check(rows), /5,000 sections/);
  }
});

test('CSV export quotes text, emits a BOM, guards spreadsheet prefixes and preserves negative numbers', () => {
  assert.equal(csv([], COLUMNS), '\uFEFF'+COLUMNS.join(',')+'\r\n');
  const original = [record({x:-1.25, type:'β, "dense"', section:'Slice 归档'})];
  const serialized = csv(original,COLUMNS);
  assert.ok(serialized.startsWith('\uFEFF'));
  assert.ok(serialized.includes('"β, ""dense"""'));
  assert.deepEqual(read(serialized),original);
  const special = ['=A1','+ABC','-study','@field','  =cmd','\tformula','\rformula'];
  const rows = special.map(label=>({label,value:-2.5,note:null}));
  const out = parse(csv(rows,['label','value','note']));
  for (const [i,row] of out.rows.entries()) {
    assert.equal(row[0], "'"+special[i]);
    assert.equal(row[1], '-2.5'); assert.equal(row[2], '');
    assert.equal(rows[i].label,special[i]);
  }
});

test('Simulated sections reproduce on demand and survive export, worker analysis and paired subject contrasts', () => {
  const generated=teaching();
  assert.deepEqual(generated,teaching());
  const controls=check(generated);
  assert.equal(controls.sections.length,88);
  assert.equal(controls.overlap.length,0);
  assert.deepEqual(new Set(controls.sections.map(r=>r.organ)),new Set(['Brain','Lung']));
  assert.deepEqual(new Set(controls.sections.map(r=>r.context)),new Set(['Tumor','Inflammation','Reference']));
  assert.equal(controls.sections.filter(r=>r.cohort==='Discovery').length,48);
  assert.deepEqual(new Set(generated.filter(r=>r.type==='Microglia').map(r=>r.organ)),new Set(['Brain']));
  assert.deepEqual(new Set(generated.filter(r=>r.type==='Alveolar macrophage').map(r=>r.organ)),new Set(['Lung']));
  const restored=read(csv(generated,COLUMNS));
  assert.deepEqual(restored,generated);
  const options={section:restored[0].section,source:'CD8 T cell',target:'Myeloid',radius:40,permutations:19,seed:4231};
  const {sections,active,warnings}=runWorker(restored,options);
  assert.equal(sections.length,88); assert.equal(warnings.length,0);
  assert.equal(sections.reduce((n,s)=>n+s.n,0),generated.length);
  const activeCells=restored.filter(c=>c.section===active.section);
  const source=activeCells.filter(c=>c.type===options.source), targets=activeCells.filter(c=>c.type===options.target);
  const count=source.filter(a=>targets.some(b=>Math.hypot(a.x-b.x,a.y-b.y)<=40)).length;
  assert.equal(active.contacted,count);
  assert.equal(active.fraction,count/source.length);
  const discovery=analyze(restored.filter(c=>c.cohort==='Discovery'),options).sections;
  assert.deepEqual(sections.filter(s=>s.cohort==='Discovery'),discovery);
  const summaries=Array.from(sections,r=>({...r,value:r.fraction}));
  const comparison=compare(summaries,{axis:'time',organ:'Brain',context:'Tumor',a:'Before',b:'After',paired:true});
  assert.deepEqual(comparison.overlap,[]);
  for (const [key,n] of [['discovery',6],['validation',5]]) {
    const out=comparison[key];
    assert.equal(out.nPairs,n); assert.equal(out.usedSections,n*2);
    assert.equal(out.method,'exact');
    assert.ok(Math.abs(out.delta-(out.meanB-out.meanA))<1e-12);
  }
});
