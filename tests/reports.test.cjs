'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/data.js');
require('../src/parallels.js');
const { analyze } = require('../src/engine.js');
const { compare } = require('../src/contrast.js');
const { bundle, report } = require('../src/reports.js');

function fixture() {
  const cells = [];
  for (const cohort of ['Discovery', 'Validation']) {
    for (let i = 1; i <= 5; i++) {
      for (const time of ['Before', 'After']) {
        const subject = (cohort === 'Discovery' ? 'D' : 'PRIVATE') + i;
        const section = subject + '-' + time;
        const info = {subject, section, time, cohort, context:'Tumor', organ:'Brain'};
        cells.push({ ...info, id:'a', type:'A', x:0, y:0, zone:'Core' },
          { ...info, id:'b', type:'B', x:time === 'Before' ? 5 : 1, y:0, zone:'Margin' },
          { ...info, id:'c', type:'C', x:1, y:2, zone:'Margin' });
      }
    }
  }
  const query = { section:cells[0].section, source:'A', target:'B', radius:3, seed:4231, permutations:9,
    polygon:[[-1,-1],[3,-1],[3,4],[-1,4]] };
  const plan = { axis:'time',a:'Before',b:'After',organ:'Brain',context:'Tumor',time:'Before',paired:true,seed:4231,metric:'fraction' };
  const R = analyze(cells,query);
  const comparison = compare(R.sections.map(r => ({...r, value:r.fraction})),plan);
  return {name:'Study',synthetic:true,inferred:false,locked:true,seen:true,lockedAt:'2026-12-26T01:00:00.000Z',
    version:'1.0.0',query,plan,R,comparison,provenance:'Synthetic',notes:'Check selected cells'};
}

function crc(bytes) {
  let x = 0xffffffff;
  for (const b of bytes) {
    x ^= b;
    for (let j=0; j<8; j++) x = x & 1 ? (x >>> 1) ^ 0xedb88320 : x >>> 1;
  }
  return (~x) >>> 0;
}

function unpack(bytes) {
  const b = Buffer.from(bytes);
  const tail = b.length - 22;
  assert.equal(b.readUInt32LE(tail),0x06054b50);
  const count = b.readUInt16LE(tail+10);
  let d = b.readUInt32LE(tail+16);
  assert.equal(d + b.readUInt32LE(tail+12),tail);
  const out = {};
  for (let i=0;i<count;i++) {
    assert.equal(b.readUInt32LE(d),0x02014b50);
    assert.equal(b.readUInt16LE(d+8),0x800);
    assert.equal(b.readUInt16LE(d+10),0);
    const size = b.readUInt32LE(d+24);
    const n = b.readUInt16LE(d+28);
    const name = b.toString('utf8',d+46,d+46+n);
    const loc = b.readUInt32LE(d+42);
    assert.equal(b.readUInt32LE(loc),0x04034b50);
    assert.equal(b.toString('utf8',loc+30,loc+30+n),name);
    assert.equal(b.readUInt32LE(loc+22),size);
    const data = b.subarray(loc+30+n,loc+30+n+size);
    assert.equal(crc(data),b.readUInt32LE(d+16));
    assert.equal(crc(data),b.readUInt32LE(loc+14));
    out[name] = data.toString('utf8');
    d += 46+n;
  }
  assert.equal(d,tail);
  return out;
}

test('report ZIP is deterministic, standard, and preserves UTF-8 and analytical scope', () => {
  const z=fixture();
  const a = { 'maps/α.svg':'<svg>µm</svg>', 'example.txt':Uint8Array.of(65,66) };
  const input = JSON.stringify(z);
  const b = bundle(z,a);
  assert.ok(b instanceof Uint8Array);
  assert.deepEqual(b,bundle(z,a));
  assert.equal(JSON.stringify(z),input);
  const files = unpack(b);
  assert.equal(Object.keys(files).length,15);
  assert.equal(files['maps/α.svg'],a['maps/α.svg']);
  assert.equal(files['example.txt'],'AB');
  assert.equal(files['methods.html'],report(z));
  assert.match(files['methods.html'],/<svg/);
  assert.match(files['methods.html'],/\+100 pp/);
  assert.match(files['methods.html'],/Simulated tissue/);
  assert.equal(JSON.parse(files['settings.json']).lockedAt,z.lockedAt);
  const counts = {sections:20,matrix:9,curve:4,zones:2,region:1,region_vertices:4,links:0,contrasts:2,donors:10,eligibility:10};
  for (const [key,n] of Object.entries(counts)) {
    assert.equal(files[key+'.csv'].trimEnd().split('\r\n').length,n+1,key);
  }
  assert.match(files['donors.csv'],/D1,1,1,0,1,1/);
  assert.match(files['region_vertices.csv'],/D1-Before,1,-1,-1/);
});

test('discovery export with mixed input suppresses held-out rows and assets', () => {
  const z=fixture();
  z.locked=false;
  z.seen=false;
  z.comparison.overlap=['PRIVATE1'];
  const files=unpack(bundle(z,{'validation.svg':'PRIVATE1'}));
  assert.ok(!('validation.svg' in files));
  for (const value of Object.values(files)) assert.doesNotMatch(value,/PRIVATE|Validation/);
  assert.equal(JSON.parse(files['settings.json']).visibleSections,10);
  assert.equal(files['donors.csv'].trimEnd().split('\r\n').length,6);
});

test('a withheld active section cannot supply figures, a region, or a section name', () => {
  const z=fixture();
  z.locked=false;
  z.query.section='PRIVATE1-Before';
  z.R.active=z.R.sections.find(r => r.section === z.query.section);
  const files=unpack(bundle(z,{'map.svg':'PRIVATE1'}));
  assert.ok(!('map.svg' in files));
  assert.doesNotMatch(JSON.stringify(files),/PRIVATE/);
  for (const k of ['matrix','zones','curve','links','region','region_vertices']) {
    assert.equal(files[k+'.csv'].trimEnd().split('\r\n').length,1);
  }
});

test('inferred IDs suppress subject-level analysis and missing fields are printable', () => {
  const z=fixture();
  z.inferred=true;
  z.R.roi=null;
  const files=unpack(bundle(z));
  assert.equal(files['donors.csv'].trimEnd().split('\r\n').length,1);
  assert.equal(files['contrasts.csv'].trimEnd().split('\r\n').length,1);
  assert.equal(files['region_vertices.csv'].trimEnd().split('\r\n').length,1);
  assert.match(report(z),/No subject IDs were supplied/);
  z.inferred=false;
  z.comparison=null;
  assert.doesNotMatch(report(z),/NaN|undefined|<script|<iframe/);
});

test('escaping protects the printable document and CSV formula-like labels', () => {
  const z=fixture();
  z.name='</title><script>alert(1)</script>';
  z.notes='</p><img src=x>';
  z.query.target='=1+1';
  z.plan.a='<iframe src="bad">';
  z.R.zones[0].zone='@check';
  z.provenance='A & B';
  const files=unpack(bundle(z));
  assert.doesNotMatch(files['methods.html'],/<script|<img|<iframe/);
  assert.match(files['methods.html'],/&lt;script&gt;/);
  assert.match(files['methods.html'],/A &amp; B/);
  assert.match(files['sections.csv'],/'=1\+1/);
  assert.match(files['zones.csv'],/'@check/);
});

test('archive rejects path traversal, duplicate names and unsupported data', () => {
  const z=fixture();
  for (const key of ['../a','a\\b','/root','CON.txt','MEthods.HTML','one/trailing.','methods.HTML/extra']) {
    assert.throws(() => bundle(z,{[key]:'a'}),/portable/);
  }
  assert.throws(() => bundle(z,{'entry.txt':{}}),/text or bytes/);
});

test('CSV provenance, radius profile units and fixed strata describe the displayed values', () => {
  const files=unpack(bundle(fixture()));
  const read=k=>{
    const {headers,rows}=globalThis.NWData.parse(files[k+'.csv']);
    return rows.map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]])));
  };
  const curve=read('curve');
  assert.deepEqual(curve.map(r=>+r.radius_um),[1.5,3,4.5,6]);
  assert.ok(curve.every(r=>r.radius_um===r.radius));
  for (const type of ['donors','contrasts']) {
    const [r]=read(type);
    assert.equal(r.simulated,'true');
    assert.equal(r.unit,'proportion');
    assert.equal(r.delta,'1');
    assert.equal(r.fixedOrgan,'Brain');
    assert.equal(r.fixedTime,'');
    assert.equal(r.fixedContext,'Tumor');
    assert.equal(r.source,'A'); assert.equal(r.target,'B');
    assert.equal(r.seed,'4231');assert.equal(r.radius_um,'3');
  }
  assert.match(files['methods.html'],/within each cohort/);
});

test('a mixed import retains discovery provenance without leaking the held-out import size', () => {
  const z=fixture();
  z.locked=false;
  z.provenance='Local · Discovery + Validation · 61873 cells · 1 µm/unit\nPRIVATE · Validation · 300 cells · 2 µm/unit';
  const files=unpack(bundle(z));
  assert.doesNotMatch(files['methods.html'],/PRIVATE|Validation|61873/);
  assert.equal(JSON.parse(files['settings.json']).provenance,'Local · Discovery · subset of a joint import · 1 µm/unit');
  z.locked=true;
  z.R.sections=z.R.sections.filter(r=>r.cohort==='Discovery');
  z.provenance='Local';
  const fixed=unpack(bundle(z,{'validation.svg':'PRIVATE'}));
  assert.ok(!('validation.svg' in fixed));
  assert.match(fixed['methods.html'],/No second cohort/);
  assert.doesNotMatch(fixed['donors.csv'],/PRIVATE/);
});

test('unavailable plans and inferred subject IDs do not create spurious contrasts', () => {
  const z=fixture();
  z.plan.b='';
  const noB=unpack(bundle(z));
  assert.match(noB['methods.html'],/Two distinct levels/);
  assert.equal(noB['contrasts.csv'].trimEnd().split('\r\n').length,1);
  z.inferred=true;
  const t=globalThis.NWData.parse(unpack(bundle(z))['sections.csv']);
  assert.ok(t.rows.every(r=>r[t.headers.indexOf('subject')]===''));
});

test('report preserves exact edge counts, small radii and the chosen parallel comparison', () => {
  const z=fixture();
  z.R.active.edges=1234567;
  z.query.radius=.001049;
  z.parallel={time:'Before',reference:'Reference',tumor:'Tumor',inflammation:'A < B',metric:'fraction',paired:false};
  const files=unpack(bundle(z,{'parallels.csv':'fields'})), text=files['methods.html'];
  assert.match(text,/1,234,567/);
  assert.match(text,/0.001049 µm radius/);
  assert.match(text,/Inflammatory parallels/);
  assert.match(text,/A &lt; B/);
  assert.match(files['README.txt'],/parallels.csv/);
  const settings=JSON.parse(files['settings.json']);
  assert.equal(settings.parallel.inflammation,z.parallel.inflammation);
  assert.equal(settings.parallel.cohort,'Discovery');
  assert.equal(settings.parallel.unit,'proportion');
});

test('patient ledger and report recompute from visible sections when overlap or missing results replace prior estimates',()=>{
  const z=fixture();
  z.seen=false;
  for(const r of z.R.sections){
    if(r.subject==='PRIVATE1')r.subject='D1';
    if(r.subject==='PRIVATE2')r.fraction=null;
    if(r.subject==='PRIVATE3'&&r.time==='After')r.fraction=null;
  }
  const files=unpack(bundle(z));
  const read=key=>{
    const {headers,rows}=globalThis.NWData.parse(files[key+'.csv']);
    return rows.map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]]))).filter(r=>r.cohort==='Validation');
  };
  const [v]=read('contrasts'),id=read('eligibility');
  assert.deepEqual([v.nPairs,v.sections,v.usedSections,v.missing,v.excludedShared,v.excludedUnusable,v.onlyA],
    ['2','10','4','3','1','1','1']);
  assert.deepEqual([v.priorReveal,v.fixedPlan],['false','true']);
  assert.equal(id.length,5);
  assert.equal(id.find(r=>r.subject==='D1').status,'Seen in discovery');
  assert.equal(id.find(r=>r.subject==='PRIVATE2').status,'No usable outcome');
  assert.equal(id.find(r=>r.subject==='PRIVATE3').status,'No usable B');
  assert.deepEqual(read('donors').map(r=>r.subject),['PRIVATE4','PRIVATE5']);
  const t=JSON.parse(files['settings.json']);
  assert.equal(t.labelsSharedAcrossCohorts,1);
  assert.equal(t.comparisonScope,'Shared IDs removed');
  assert.match(files['methods.html'],/excluded from the validation contrast/);
  assert.match(files['README.txt'],/eligibility.csv/);
});

test('unlocked exports never repeat stale cohort warnings or a previously cached donor table',()=>{
  const z=fixture();
  z.locked=false;z.seen=false;
  z.comparison.discovery=z.comparison.validation;
  z.R.warnings=['Validation · PRIVATE','Discovery · Density check'];
  const files=unpack(bundle(z));
  assert.match(files['methods.html'],/Density check/);
  assert.match(files['eligibility.csv'],/D1,Included/);
  for(const value of Object.values(files))assert.doesNotMatch(value,/Validation|PRIVATE/);
  z.locked=true;z.seen=true;
  const reopened=unpack(bundle(z));
  assert.match(reopened['methods.html'],/Exploratory comparison/);
  assert.equal(JSON.parse(reopened['settings.json']).comparisonScope,'Post-reveal exploration');
});

test('spot-level reports identify the observational unit in every section and retain it in settings',()=>{
  const z=fixture(),cells=unpack(bundle(z));
  assert.equal(JSON.parse(cells['settings.json']).spots,false);
  assert.match(cells['methods.html'],/3 cells/);
  assert.doesNotMatch(cells['methods.html'],/spot centroids/);
  z.spots=true;
  const out=unpack(bundle(z)),html=out['methods.html'];
  assert.equal(JSON.parse(out['settings.json']).spots,true);
  assert.match(html,/proximity between spot centroids/);
  assert.match(html,/3 spots/);
  assert.match(html,/1 source spot had a distinct target/);
  assert.match(html,/1 target spot\./);
  assert.match(html,/region contains 2 spots/);
  assert.match(html,/>Spots<\/th>/);
  assert.doesNotMatch(html,/source cells?|target cells?|[0-9] cells?/);
  assert.match(out['README.txt'],/target spot IDs/);
  assert.match(out['README.txt'],/mapped spot coordinates/);
  assert.equal(out['sections.csv'],cells['sections.csv']);
});

test('report separates adjacent Monte Carlo results and preserves zero, small and missing changes',()=>{
  const z=fixture();
  z.R.active.p=.0498;
  z.R.active.q=.0502;
  for(const r of z.R.sections){
    if(r.cohort==='Validation')r.fraction=null;
    else if(r.subject==='D1')r.fraction=r.time==='Before'?.20:.21;
    else if(r.subject==='D2')r.fraction=r.time==='Before'?.70:.69;
    else r.fraction=null;
  }
  const files=unpack(bundle(z));
  assert.match(files['methods.html'],/Permutation p 0\.0498 · Adjusted q 0\.0502/);
  assert.match(files['methods.html'],/Discovery<\/td><td>2 \/ 2<\/td><td>45%<\/td><td>45%<\/td><td>0 pp/);
  assert.match(files['methods.html'],/Validation<\/td><td>0 \/ 0<\/td><td>—<\/td><td>—<\/td><td>—/);
  const rows=NWData.parse(files['contrasts.csv']);
  assert.deepEqual(rows.rows.map(r=>r[rows.headers.indexOf('delta')]),['0','']);
  z.R.sections.find(r=>r.subject==='D2'&&r.time==='After').fraction+=1e-10;
  assert.match(report(z),/\+5\.000e-9 pp/);
  z.plan.a=' ';
  assert.match(report(z),/Two distinct levels/);
});

test('discovery exports omit stale cross-cohort identifiers while retaining special characters',()=>{
  const z=fixture();
  z.locked=false;z.seen=false;
  z.R.sections=z.R.sections.filter(r=>r.cohort==='Discovery');
  z.provenance='Local · Discovery · 10 spots\rPRIVATE · Validation · 120 spots';
  z.R.warnings=['Identical coordinates and labels across cohorts in 1 field pair(s), including D1 and PRIVATE1.'];
  const donor='α, 組 "D" & <before>';
  for(const r of z.R.sections)if(r.subject==='D1')r.subject=donor;
  z.name=donor;
  const out=unpack(bundle(z));
  assert.doesNotMatch(JSON.stringify(out),/PRIVATE|120 spots|across cohorts in 1/);
  assert.match(out['methods.html'],/α, 組 &quot;D&quot; &amp; &lt;before&gt;/);
  const rows=NWData.parse(out['donors.csv']);
  assert.ok(rows.rows.some(r=>r[rows.headers.indexOf('subject')]===donor));
});
