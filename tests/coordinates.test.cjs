'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const D=require('../src/data'),E=require('../src/engine');
const read=(s,f=1)=>{const t=D.parse(s);return D.convert(t,t.map,f)};
test('an empty optional header remains optional in the real template',()=>{
 const header=require('node:fs').readFileSync(require.resolve('../templates/cells.csv'),'utf8').trim();
 const raw=header+'\n,,1,2,A,,,,,,\n,,3,4,B,,,,,,';
 const t=D.parse(raw);
 assert.deepEqual(D.COLUMNS.filter(k=>t.map[k]>=0),['x','y','type']);
 assert.deepEqual(read(raw),read('x,y,type\n1,2,A\n3,4,B'));
 const other='x,y,type,subject,patient,id,cellid\n1,1,A,,P2,,AB';
 assert.equal(read(other)[0].subject,'P2');assert.equal(read(other)[0].id,'AB');
 assert.throws(()=>read(other+'\n1,2,B,one,P2,,0'),/Subject ID/);
 assert.throws(()=>read('x,y,type\n1,1,'),/Cell type/);
});
test('field-local axes separate adjacent coordinates on the same slide',()=>{
 const raw='slide,fov,CenterX_local_px,CenterY_local_px,type\nA,1,0,0,T\nA,2,0,0,B';
 const t=D.parse(raw),cells=read(raw,.25);
 assert.equal(t.map.section,1);assert.equal(D.check(cells).sections.length,2);
 assert.equal(D.check(cells).coincident,0);
 const result=E.analyze(cells,{section:'1',source:'T',target:'B',radius:5,permutations:0});
 assert(result.sections.every(r=>r.edges===0&&r.fraction==null));
 for(const i of [-1,0])assert.throws(()=>D.convert(t,{...t.map,section:i}),/field of view/);
 assert.throws(()=>read(raw+'\nB,1,1,1,B'),/field of view/);
 assert.throws(()=>read(raw+'\nB,,1,1,B'),/field of view/);
 const full=read(raw.replaceAll('local','global'));
 assert.equal(D.check(full).sections.length,1);
 const both=D.parse('slide,fov,CenterX_local_px,CenterY_local_px,type,CenterX_global_px,CenterY_global_px\nS,1,0,0,T,1,2');
 assert.deepEqual([both.map.section,both.map.x,both.map.y],[0,5,6]);
 assert.throws(()=>read(raw.replace('Y_local','Y_global')),/coordinate frame/);
});
test('calibration recognizes nanometers and rejects mixed units for direct calls',()=>{
 for(const h of ['X (nm),Y (nm)','center_x_nm,center_y_nm','x_centroid_nm,y_centroid_nm','x_nanometers,y_nanometers']){
  const t=D.parse(h+',type\n1250,2500,B');
  const u=D.suggestUnits(t.headers[t.map.x],t.headers[t.map.y]);
  assert.equal(u,'0.001');const [c]=D.convert(t,t.map,+u);
  assert.equal(c.x,1.25);assert.equal(c.y,2.5);
 }
 assert.throws(()=>read('x_nm,y_um,type\n1,2,T'),/different units/);
});
test('malformed provenance and invalid mappings do not silently change a study',()=>{
 for(const k of ['xinping_validation_seen','xinping_escaped','xinping_spots','xinping_simulated'])
  assert.throws(()=>D.parse('x,y,type,'+k+','+k.toUpperCase()+'\n0,1,T,false,true'),/metadata heading/);
 const t=D.parse('x,y,type\n1,2,A');
 for(const i of [3,'0',.5,NaN,-3])assert.throws(()=>D.convert(t,{...t.map,cohort:i}),/valid column/);
});

test('a study with repeated long labels uses a lossless fallback before it exceeds the reader limit',()=>{
 const raw=Array.from({length:110},(_,i)=>[i%2===0?'A':'B',i,-i,'注'.repeat(150),'patient '+i%2].join(',')).join('\n');
 const cells=read('section,x,y,type,subject\n'+raw),original={version:'1.0.3',cells,format:'XinPing',notes:'測量'};
 assert.deepEqual(JSON.parse(D.encodeStudy(original)),original);
 const encoded=D.encodeStudy(original,11000),packed=JSON.parse(encoded);
 assert('cellTable' in packed);assert(Buffer.byteLength(encoded)<11000);
 assert.deepEqual(D.unpackStudy(packed),cells);
 assert.equal(D.unpackStudy(original),cells);
 assert.throws(()=>D.unpackStudy({...packed,cells}),/label table/);
 assert.throws(()=>D.encodeStudy(original,100),/150 MB/);
 packed.cellTable.records[0][0]=9999;
 assert.throws(()=>D.unpackStudy(packed),/label table/);
});
