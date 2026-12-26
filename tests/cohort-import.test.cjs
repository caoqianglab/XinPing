'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const data=require('../src/data.js'),engine=require('../src/engine.js');
function rows(str,factor=1){const t=data.parse(str);return data.convert(t,t.map,factor)}
test('decimal calibration retains all closed-disk contacts on a large pixel origin',()=>{
 const raw='x_px,y_px,type\n'+Array.from({length:101},(_,i)=>[200000+i,0,i%2?'B':'A'].join(',')).join('\n');
 const cells=rows(raw,.1);
 const r=engine.analyze(cells,{section:cells[0].section,source:'A',target:'B',radius:.1,permutations:0}).active;
 assert.equal(r.edges,100);assert.equal(r.contacted,51);assert.equal(r.medianDistance,.1)
});
test('mapped export preserves literal apostrophes, protected spreadsheet prefixes, units and prior reveal',()=>{
 const ids=['-A',"'-A","''-A",'+B','=C','@D',"'E",'007'];
 const source=rows('section,x,y,type,subject\n'+ids.map((v,i)=>[i,1,2,'A',v].join(',')).join('\n'));
 const csv=data.mappedCsv(source,false,false,true,true);
 assert(!csv.includes(',-A,'));
 const reportRows=data.parse(data.csv(source,['section','subject','type'])).rows;
 assert.equal(new Set(reportRows.map(r=>r[1])).size,ids.length);
 const input=data.parse(csv);
 assert.equal(data.readFlag(input,'xinping_validation_seen'),true);
 assert.equal(data.readFlag(input,'xinping_spots'),true);
 assert.deepEqual(data.convert(input,input.map),source);
 assert.deepEqual(source.map(c=>c.subject),ids);
 const mapped=data.mappedCsv(source,false,true,true,true);
 assert.match(mapped,/xinping_escaped,xinping_spots,xinping_validation_seen,xinping_simulated/);
 const prior=data.parse(mapped.replaceAll('xinping_','NicheWeave_'));
 assert(data.originFlag(prior));
 assert(data.readFlag(prior,'xinping_spots'));
 assert(data.readFlag(prior,'xinping_validation_seen'));
 assert.deepEqual(data.convert(prior,prior.map),source);
 assert.throws(()=>data.parse('x,y,type,xinping_spots,nicheweave_spots\n0,1,T,true,false'),/metadata heading/);
});
test('a concealed validation collision is independent from discovery QC',()=>{
 const a=rows('section,x,y,type,cohort\nA,1,2,T,Discovery\nV,0,0,T,Validation\nV,0,0,B,Validation');
 const q=data.check(a);assert.equal(q.coincident,1);assert.equal(q.discoveryCoincident,0)
});
test('cross-study duplicate map checks are label-aware, row- and ID-invariant',()=>{
 const cells=Array.from({length:25},(_,i)=>({x:i,y:i+2,id:'cell '+i,type:i%2?'A':'B',section:'X',cohort:'Discovery'}));
 const copy=cells.toReversed().map((c,i)=>({...c,id:'another '+i,section:'Y',cohort:'Validation'}));
 assert.deepEqual(data.matchingMaps([...cells,...copy]),[['X','Y']]);
 copy[0].type='new type';assert.deepEqual(data.matchingMaps([...cells,...copy]),[])
});
test('missing-subject codes remain distinguishable from valid patient IDs',()=>{
 for(const v of ['NA','N/A','unknown','NAN','None','-','NULL','not available'])assert(data.placeholder(v));
 for(const v of ['NA1','A-01','0','P001','NORTH'])assert(!data.placeholder(v))
});
test('prevents silently mixing spot and cell tables or different reveal flags',()=>{
 const tab=data.parse('x,y,type,xinping_spots\n0,0,T,true\n0,2,T,false');
 assert.throws(()=>data.readFlag(tab,'xinping_spots'),/true or false/)
});
