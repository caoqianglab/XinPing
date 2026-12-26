'use strict';
// Tests at the browser boundary, including older studies and failed/cancelled worker jobs.
const {chromium}=require('playwright'),path=require('node:path'),url=require('node:url'),fs=require('node:fs'),assert=require('node:assert/strict');
const out=path.resolve(process.argv[2]||'checks'),channel=process.argv[3]||'chrome';
const file=path.resolve(process.argv[4]||path.join(__dirname,'../XinPing.html'));
const dest=path.join(out,channel);fs.mkdirSync(dest,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel,headless:true}),log={channel,browser:browser.version(),checks:[],errors:[],network:[]};
 const p=await browser.newPage({viewport:{width:1366,height:850}});
 const check=s=>{log.checks.push(s);console.log('OK',s)};
 p.on('pageerror',x=>log.errors.push(x.message));
 p.on('console',m=>{if(m.type()==='error')log.errors.push(m.text().slice(0,250))});
 p.on('request',r=>{if(/^https?:/.test(r.url()))log.network.push(r.url())});
 p.on('dialog',d=>d.accept());p.setDefaultTimeout(9000);
 const a=k=>p.locator('[data-action="'+k+'"]:visible').first();
 const wait=async()=>{await p.locator('#busy').waitFor({state:'hidden'});await p.waitForTimeout(40)};
 const click=async k=>{await a(k).click();await wait()};
 const put=async(text,mode='import')=>{await click(mode);await p.setInputFiles('#dataFile',{name:'Case.csv',mimeType:'text/csv',buffer:Buffer.from(text)});await p.waitForSelector('#map_subject')};
 const restore=async obj=>{
  const [fc]=await Promise.all([p.waitForEvent('filechooser'),a('restore').click()]);
  await fc.setFiles(typeof obj==='string'?obj:{name:'Project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))});
  await p.waitForTimeout(160);await wait()
 };
 const download=async action=>{
  const [d]=await Promise.all([p.waitForEvent('download'),click(action)]);return fs.readFileSync(await d.path(),'utf8')
 };
 const home=async()=>{await click('home')};
 try{
 await p.goto(url.pathToFileURL(file).href);
 await put('section,x_px,y_px,type\nSection 2,0,0,A\nSection 2,3,4,B');
 assert.equal(await p.inputValue('#units'),'px');
 await p.fill('#px','0.0000005');await click('finish');assert.match(await p.innerText('#error'),/scale/);
 await p.fill('#px','0.01');await p.fill('#firstRadius','0.05');await click('finish');
 assert.equal(await p.evaluate(()=>S.R.active.contacted),1);assert.match(await p.innerText('.stats'),/0.05 µm/);
 await p.fill('#radius','-2');await p.selectOption('#perms','0');await click('swap');
 assert.equal(await p.inputValue('#radius'),'-2');assert.equal(await p.inputValue('#perms'),'0');await click('discard');
 check('Pixel calibration, valid micrometer boundary and invalid reversal preservation');
 await click('study');await put('x,y,type\n1,0,A\n3,0,B','append');await click('finish');
 assert.deepEqual(await p.evaluate(()=>S.R.sections.map(s=>s.section)),['Section 2','Section 3']);
 await click('exports');const draft=JSON.parse(await download('save')),mapped=await download('annotated');await click('close');
 assert(!mapped.split('\n')[0].includes('subject'));
 await home();await put(mapped);await click('finish');await click('replication');
 assert.equal(await p.locator('[data-action="seal"]').count(),0);
 check('Section-only append is visible, generated ID avoids collisions, CSV keeps valid inference scope');
 await click('study');await restore({...draft,outlines:[['Section 3',[[0,0],[1,1]]]]});
 assert.match(await p.innerText('#error'),/vertices|region/i);await click('close');
 await click('study');await restore({...draft,version:'1.0.0'});assert.equal(await p.locator('#section option').count(),2);
 check('Malformed inactive outline rejected and valid 1.0.0 project restored');
 await home();await put('x,y,type,x_px,y_px\n1,2,A,100,200\n3,4,B,300,400');
 await p.selectOption('#map_x','3');await p.selectOption('#map_y','4');assert.equal(await p.inputValue('#units'),'px');
 await p.selectOption('#units','1000');await p.selectOption('#map_y','1');assert.equal(await p.inputValue('#units'),'1000');
 await click('close');await put('x_mm,y_px,type\n1,2,A\n3,4,B');await click('finish');
 assert.match(await p.innerText('#error'),/different units/);await click('close');
 check('Coordinate remapping refreshes units, honors explicit choices and reports inconsistent axes');
 await put('x,y,type,cohort\n0,0,T,Discovery\n1,0,T,Discovery\n2,0,T,Discovery');
 await p.evaluate(()=>{document.querySelector('[data-action="finish"]').click();document.querySelector('[data-action="stop"]').click()});
 assert.equal(await p.isVisible('#map_x'),true);await click('close');
 const grid='x,y,type\n'+Array.from({length:8100},(_,i)=>[i%90,Math.floor(i/90),i%2?'A':'B'].join(',')).join('\n');
 await put(grid);await p.fill('#firstRadius','300');await click('finish');
 assert.match(await p.innerText('#error'),/dense/);assert.equal(await p.inputValue('#firstRadius'),'300');
 await p.fill('#firstRadius','1');await click('finish');assert.equal(await p.evaluate(()=>S.R.active.n),8100);
 await p.fill('#radius','300');await click('apply');assert.equal(await p.inputValue('#radius'),'300');assert.equal(await p.evaluate(()=>S.query.radius),1);
 await click('discard');assert.equal(await p.inputValue('#radius'),'1');
 check('Cancelled import and excessive density retain the mapping, draft and last valid result');
 await home();await click('demo');await click('parallels');
 await p.selectOption('#par_reference','');await click('exports');
 const sim=JSON.parse(await download('save')),simCsv=await download('annotated');
 await click('close');await click('study');await restore(sim);await click('parallels');
 assert.equal(await p.inputValue('#par_reference'),'');assert.equal(await p.locator('.below tbody tr').count(),0);
 await home();await put(simCsv);await click('finish');assert.equal(await p.evaluate(()=>S.synthetic),true);
 await click('study');assert.equal(await p.locator('#modal [data-action="append"]').count(),0);await click('close');
 check('Cleared Parallels role stays empty and simulated coordinates remain labeled after import');
 if(process.argv[5]){
  await click('study');await restore(path.resolve(process.argv[5]));await p.waitForSelector('[data-action="unlock"]');
  assert.equal(await p.locator('#section option').count(),88);check('Original fixed '+JSON.parse(fs.readFileSync(path.resolve(process.argv[5]),'utf8')).version+' study with 88 sections opens');
 }
 assert.deepEqual(log.errors,[]);assert.deepEqual(log.network,[]);check('No browser errors or remote requests')
 }catch(err){log.failure=String(err);console.error(err);console.log((await p.innerText('body')).slice(-450));await p.screenshot({path:path.join(dest,'guard-failure.png')});process.exitCode=1}
 finally{fs.writeFileSync(path.join(dest,'guards.json'),JSON.stringify(log,null,2));await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
