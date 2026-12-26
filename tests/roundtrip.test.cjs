'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {parse,convert,originFlag,suggestUnits,mappedCsv}=require('../src/data.js');
const {neighbors,validateOutline}=require('../src/engine.js');
function load(text){const t=parse(text);return convert(t,t.map)}
test('calibration follows mapped axes, including common imaging header conventions',()=>{
 for(const [x,y,u] of [['x_px','y_px','px'],['CenterX_global_px','CenterY_global_px','px'],['x_centroid','y_centroid','1'],['x (mm)','y (mm)','1000'],['centroid_x_um','centroid_y_px','mixed']]){
  const t=parse([x,y,'cell_type'].join(',')+'\n1,2,T');
  assert.equal(t.map.x,0);assert.equal(t.map.y,1);
  assert.equal(suggestUnits(t.headers[t.map.x],t.headers[t.map.y]),u)
 }
});
test('mapped coordinates retain section-only status, real subjects and simulation provenance',()=>{
 const rows=load('section,x,y,type,subject\nS1,-1.2,3.1,A,P2\nS1,0,3.2,B,P2');
 for(const inferred of [true,false])for(const simulated of [true,false]){
  const t=parse(mappedCsv(rows,inferred,simulated));
  assert.equal(t.map.subject<0,inferred);
  assert.equal(originFlag(t),simulated);
  const read=convert(t,t.map);
  assert.equal(read[0].subject,inferred?'S1':'P2');assert.equal(read[0].x,-1.2)
 }
});
test('rejects mixed or invalid simulation flags without recoding as observed tissue',()=>{
 for(const v of ['false','','unconfirmed'])assert.throws(()=>originFlag(parse('x,y,type,xinping_simulated\n1,0,A,true\n2,0,B,'+v)),/simulated/);
});
test('single-cell inspector preserves precise boundary, duplicate centroids and section exclusion',()=>{
 const cells=load('section,x,y,type\nA,1000000,0,A\nA,1000000.05,0,B\nA,1000000,0,B\nA,1000000.051,0,C\nB,1000000,0,B');
 assert.deepEqual(neighbors(cells[0],cells,.05),cells.slice(1,3))
});
test('saved outlines can be checked without opening their sections',()=>{
 assert.equal(validateOutline([[1,1],[4,1],[4,4],[1,4]]),true);
 assert.throws(()=>validateOutline([[0,0],[1,1]]));
 assert.throws(()=>validateOutline([[0,0],[3,3],[0,3],[3,0]]));
});
