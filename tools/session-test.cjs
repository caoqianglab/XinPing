'use strict';
// Exercise the public local HTML in an isolated browser profile.
const fs=require('node:fs'),path=require('node:path'),url=require('node:url');
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const channel=process.argv[3]||'chrome',out=path.resolve(process.argv[2]||'checks',channel);
const file=path.resolve(process.argv[4]||path.join(__dirname,'../XinPing.html'));
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({channel,headless:true}),p=await browser.newPage();
 const log={channel,browser:browser.version(),errors:[],requests:[],checks:[]};
 p.setDefaultTimeout(7000);
 p.on('pageerror',e=>log.errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')log.errors.push(m.text())});
 p.on('request',r=>{if(/^https?:/.test(r.url()))log.requests.push(r.url())});
 p.on('dialog',d=>d.accept());
 const report=t=>{log.checks.push(t);console.log('OK',t)};
 const action=k=>p.locator('[data-action="'+k+'"]:visible').first();
 const settle=()=>p.locator('#busy').waitFor({state:'hidden'});
 const click=async k=>{await action(k).click();await settle()};
 const put=async(text,mode='import')=>{
  await click(mode);
  await p.setInputFiles('#dataFile',{name:'Research.csv',mimeType:'text/csv',buffer:Buffer.from(text)});
  await p.waitForSelector('#map_subject');
 };
 const get=async k=>{
  const [d]=await Promise.all([p.waitForEvent('download'),click(k)]);
  assert.match(d.suggestedFilename(),/^XinPing-/);
  return fs.readFileSync(await d.path(),'utf8')
 };
 const open=async json=>{
  const [fc]=await Promise.all([p.waitForEvent('filechooser'),action('restore').click()]);
  await fc.setFiles({name:'Saved.json',mimeType:'application/json',buffer:Buffer.from('\uFEFF'+json)});
  await p.waitForFunction(()=>!modal.open||!$('#error').hidden);
  await settle()
 };
 try{
  await p.goto(url.pathToFileURL(file).href);
  await click('import');
  const template=await get('template');await click('close');
  await put(template+',,0,0,A,,,,,,\n,,3,4,B,,,,,,');
  assert.equal(await p.inputValue('#map_subject'),'-1');
  await p.fill('#firstRadius','5');await click('finish');
  assert.deepEqual(await p.evaluate(()=>[S.inferred,S.R.active.edges,S.R.active.medianDistance]),[true,1,5]);
  assert(await p.evaluate(()=>staged===null&&!$('#map_x')));
  await click('study');
  const withId='section,x,y,type,subject\nP,1,2,T,C1';
  await put(withId,'append');await p.keyboard.press('Control+s');
  assert.match(await p.innerText('#error'),/Finish the import/);assert(await p.evaluate(()=>dirty));
  await click('finish');assert.match(await p.innerText('#error'),/Unmap Subject ID/);
  await p.selectOption('#map_subject','-1');await click('finish');
  assert.deepEqual(await p.evaluate(()=>[S.inferred,S.cells.length,S.R.sections.length,staged]),[true,3,2,null]);
  report('Template round trip, unfinished import, explicit section-only append and cleanup');
  await click('home');
  await put('slide,fov,CenterX_local_px,CenterY_local_px,type\nS,1,0,0,A\nS,2,0,0,B');
  assert.equal(await p.inputValue('#map_section'),'1');await p.fill('#px','0.2');
  await p.selectOption('#map_section','0');await click('finish');assert.match(await p.innerText('#error'),/field of view/);
  await p.selectOption('#map_section','1');await click('finish');
  assert.deepEqual(await p.evaluate(()=>S.R.sections.map(r=>r.edges)),[0,0]);await click('home');
  report('A slide with separate local fields cannot create cross-image neighbors');
  let text='section,x_nm,y_nm,type,subject,organ,context,time,cohort,xinping_spots\n';
  for(const [id,organ,context,time,cohort] of [
   ['V0','Lung','B','T1','Validation'],['D0','Lung','A','T1','Discovery'],['D1','Lung','B','T1','Discovery'],
   ['D2','Kidney','C','T2','Discovery'],['D3','Kidney','B','T1','Discovery'],['V1','Lung','A','T1','Validation']
  ])for(const [x,t] of [[0,'A'],[1250,'B'],[3000,'Other']])text+=[id,x,0,t,id,organ,context,time,cohort,true].join(',')+'\n';
  await put(text);
  assert.equal(await p.inputValue('#units'),'0.001');
  assert(await p.isChecked('#spots')&&await p.isDisabled('#spots'));
  assert(!(await p.textContent('#preview')).includes('V0'));
  await p.fill('#firstRadius','1.25');await click('finish');
  assert.deepEqual(await p.evaluate(()=>[S.spots,S.R.active.n,S.R.active.contacted,S.R.active.medianDistance,S.R.sections.length]),[true,3,1,1.25,4]);
  await p.check('#pairOnly');assert(await p.locator('.typeRow:disabled').count()===1);
  await click('contrasts');assert.equal(await p.inputValue('#axis'),'context');
  await p.selectOption('#a','B');await p.selectOption('#axis','organ');
  assert.equal(await p.inputValue('#context'),'B');assert.equal(await p.inputValue('#b'),'Kidney');
  await p.selectOption('#axis','context');await p.selectOption('#a','A');
  await click('replication');await click('seal');
  assert.deepEqual(await p.evaluate(()=>[S.locked,S.R.sections.length,S.seen]),[true,6,false]);
  assert.match(await p.innerText('.validation'),/Zero difference/);
  report('Nanometers, spot metadata, hidden validation rows, reference filters and exact zero');
  await click('exports');const json=await get('save');
  assert.equal(await p.innerText('#modalStatus'),'Download prepared.');await click('close');
  assert(!await p.isVisible('#status'));
  const project=JSON.parse(json);
  assert.equal(project.format,'XinPing');
  await click('study');await open(JSON.stringify({...project,format:'NicheWeave'}));
  assert.deepEqual(await p.evaluate(()=>project()),project);
  report('Legacy study restored with all measurement and cohort fields retained');
  for(const broken of [{parallel:{metric:['fraction']}},{outlines:false},{lockedAt:'2026-02-30T12:00:00.000Z'}]){
   await click('study');await open(JSON.stringify({...project,...broken}));assert.match(await p.innerText('#error'),/Invalid study/);
   await click('close');assert(await p.evaluate(()=>S.locked&&S.R.sections.length===6))
  }
  const packed=await p.evaluate(()=>NWData.encodeStudy(project(),2200));
  assert('cellTable' in JSON.parse(packed));await click('study');await open(packed);
  assert.deepEqual(await p.evaluate(()=>project()),project);
  await click('study');await open(json);assert.deepEqual(await p.evaluate(()=>project()),project);
  assert.deepEqual(await p.evaluate(()=>[pv(.0498),pv(.0502)]),['0.0498','0.0502']);
  report('BOM and shared-label restores, invalid state rejection, four-place probability display');
  await click('study');
  await p.evaluate(()=>{
   window.oldRead=readFile({size:2,text:()=>new Promise(res=>window.late=res)},'restore');
  });
  await click('close');await click('guide');
  await p.evaluate(async()=>{window.late('{');await window.oldRead});
  assert(!await p.isVisible('#error'));
  await click('close');assert.deepEqual(log.errors,[]);assert.deepEqual(log.requests,[]);
  report('Stale file errors ignored, no external requests or browser errors');
 }finally{
  fs.writeFileSync(path.join(out,'session.json'),JSON.stringify(log,null,2));
  await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1});
