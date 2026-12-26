'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {converter}=require('../src/calibration');
const {analyze}=require('../src/engine');

test('Isotropic unit conversion rounds the decimal product once',()=>{
  const convert=converter(.1);
  assert.equal(convert('200001'),20000.1);
  assert.equal(convert(200001),20000.1);
  assert.equal(convert('-.03'),-.003);
  assert.equal(convert('+20.0001E+4'),20000.1);
  assert.equal(convert('-0.00e-400'),-0);
  assert.equal(converter(.2125)('200003'),42500.6375);
  assert.equal(converter(1000)('0.000000123456789'),.000123456789);
  assert.equal(converter(1000)('1e-325'),1e-322);
  assert.equal(converter(1e-7)('1e15'),1e8);
  assert.equal(converter(1)('1.2345678901234567'),1.2345678901234567);
  for(const invalid of [0,-1,Infinity,NaN,'1',null]) assert.throws(()=>converter(invalid),/scale/);
  for(const invalid of ['','9 µm','1e','*','1.0.0',NaN]) assert.ok(Number.isNaN(convert(invalid)));
});

test('Calibrated pixel lattices retain all exact-distance pairs at a large origin',()=>{
  for (const factor of [.1,.12,.085,.186,.2125,.2275,.223,.78,1.01,.1234567,.12345678,.123456789,.1234567891,.12345678912]) {
    const convert=converter(factor);
    const cells=Array.from({length:101},(_,i)=>({section:'F',id:String(i),x:convert(String(200000+i)),
      y:convert('-100001'),type:i%2?'B':'A'}));
    const out=analyze(cells,{section:'F',source:'A',target:'B',radius:factor,permutations:0});
    assert.equal(out.active.contacted,51);
    assert.equal(out.active.edges,100);
    assert.equal(out.active.fraction,1);
    assert.equal(out.active.medianDistance,factor);
    assert.deepEqual(out.curve.map(r=>r.totalEdges),[0,200,200,398]);
  }
});
