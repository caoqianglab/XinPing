'use strict';
// Regular grid with known degree counts. Synthetic points in arbitrary labels A and B.
const assert=require('node:assert/strict'),D=require('../src/data'),E=require('../src/engine');
const cells=[],nx=50,ny=50,ns=60;
for(let s=0;s<ns;s++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
 cells.push({section:'Field'+s,id:'P'+(y*nx+x),x:x*10,y:y*10,type:(x+y)%2?'A':'B',subject:'Unit'+s,cohort:'Discovery',time:'Visit',organ:'Synthetic',context:'Grid',zone:'Whole section'});
}
D.check(cells);
assert.equal(cells.length,150000);
const result=E.analyze(cells,{section:'Field0',source:'A',target:'B',radius:10,permutations:0,seed:4231});
assert.equal(result.sections.length,ns);
for(const r of result.sections){
 assert.equal(r.fraction,1);
 assert.equal(r.medianDistance,10);
 assert.equal(r.edges,(nx-1)*ny+(ny-1)*nx);
 assert.equal(r.totalEdges,2*r.edges);
}
console.log('Verified 150,000 points in 60 independent checkerboard fields at a radius equal to grid spacing.');
console.log('Every field has 4,900 A-to-B edges, 100% contact and median distance 10. Permutations are off.');
