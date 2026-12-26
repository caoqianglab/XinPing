'use strict';
const {chromium}=require('playwright'),path=require('node:path'),url=require('node:url'),fs=require('node:fs'),assert=require('node:assert/strict');
const out=path.resolve(process.argv[2]||'checks'),channel=process.argv[3]||'chrome';
const file=path.resolve(process.argv[4]||path.join(__dirname,'../XinPing.html'));
const dest=path.join(out,channel);fs.mkdirSync(dest,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel,headless:true});
 const stats={channel,version:browser.version(),site:'local HTML',errors:[],network:[],checks:[]};
 try{
 const p=await browser.newPage({viewport:{width:1366,height:850}});
 const check=s=>{stats.checks.push(s);console.log('OK',s)};
 p.on('pageerror',x=>stats.errors.push(x.message));
 p.on('console',m=>{if(m.type()==='error')stats.errors.push(m.text().slice(0,250))});
 p.on('request',r=>{if(/^https?:/.test(r.url()))stats.network.push(r.url())});
 p.on('dialog',d=>d.accept());
 p.setDefaultTimeout(10000);
 const a=k=>p.locator('[data-action="'+k+'"]:visible').first();
 const wait=async()=>{await p.locator('#busy').waitFor({state:'hidden'});await p.waitForTimeout(55)};
 const click=async k=>{await a(k).click();await wait()};
 const change=async(sel,value)=>{await p.selectOption('#'+sel,value);await wait()};
 const shot=async name=>p.screenshot({path:path.join(dest,name+'.png'),fullPage:true});
 const save=async (k,filename)=>{
  const [dl]=await Promise.all([p.waitForEvent('download'),click(k)]);
  assert.match(dl.suggestedFilename(),/^XinPing-/);
  await dl.saveAs(path.join(dest,filename));
  assert.ok(fs.statSync(path.join(dest,filename)).size>10);
 };
 const widths=[360,390,510,650,760,900,1024,1150,1280,1440];
 const size=async(w,h=820)=>{await p.setViewportSize({width:w,height:h});await p.waitForTimeout(55)};
 async function layouts(label){
  for(const w of widths){
   await size(w);
   const issues=await p.evaluate(()=>{
    const bad=[];
    if(document.documentElement.scrollWidth>innerWidth+2)bad.push('page overflow '+document.documentElement.scrollWidth);
    for(let el of document.querySelectorAll('header,nav,.pair,.slide,.parameters,.settings,.fields,.plan,.tools,.maphead,.strip,.intro,.landing,.layout,.stats')){
     const a=[...el.children].filter(q=>q.offsetWidth&&q.offsetHeight&&!q.matches('.grow')).map(q=>q.getBoundingClientRect());
     for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){
      let x=Math.min(a[i].right,a[j].right)-Math.max(a[i].left,a[j].left),y=Math.min(a[i].bottom,a[j].bottom)-Math.max(a[i].top,a[j].top);
      if(x>2&&y>2)bad.push('overlap '+el.tagName+'.'+el.className+' '+i+' '+j);
     }
    }
    return bad;
   });
   if(issues.length)stats.errors.push([label,w,issues]);
  }
  await size(1366,850);check('Responsive layout · '+label);
 }
 await p.goto(url.pathToFileURL(file).href);await p.waitForSelector('.landing');await layouts('start');
 await click('guide');await click('close');await click('demo');
 await p.waitForSelector('#tissue');
 assert.match(await p.locator('.stats').innerText(),/40\.7%/);
 check('Load 41,710 simulated cells with 48 discovery sections visible');
 await layouts('map');
 await click('zoomin');assert.equal(await p.locator('#zoomValue').innerText(),'1.4×');await click('fit');
 const box=await p.locator('#tissue').boundingBox();
 const X=u=>box.x+u*box.width,Y=u=>box.y+u*box.height;
 await click('lasso');await p.mouse.move(X(.34),Y(.22));await p.mouse.down();
 for(const [x,y] of [[.66,.22],[.66,.78],[.34,.78],[.34,.23]])await p.mouse.move(X(x),Y(y),{steps:9});
 await p.mouse.up();await wait();await p.locator('.minorstats').waitFor();await shot('region');
 assert.match(await p.locator('.stats').innerText(),/40\.7%/);
 check('Zoom, fit, regional analysis and whole-section isolation');
 await click('exports');await save('bundle','discovery.zip');await click('close');
 await click('next');await click('prev');await p.locator('.minorstats').waitFor();await click('clearRegion');
 await p.fill('#radius','45');await p.locator('#pending').waitFor();await click('discard');
 assert.equal(await p.locator('#radius').inputValue(),'40');
 check('Remember outline across sections and discard unapplied pair edits');
 await click('pairs');await layouts('neighborhoods');
 await p.locator('[data-action="matrix"][title^="CD8 T cell → Microglia"]').click();await wait();
 assert.equal(await p.locator('#target').inputValue(),'Microglia');await change('target','Myeloid');await click('apply');
 await click('parallels');await layouts('parallels');await shot('parallels');
 assert.equal(await p.locator('.below tbody tr').count(),2);
 await save('parallelcsv','three-context.csv');check('Type matrix selection, three tissue contexts, two organs and export');
 await click('contrasts');await layouts('contrasts');
 assert.match(await p.locator('.effect').innerText(),/23.0 pp/);
 await change('axis','context');assert.equal(await p.locator('#design').inputValue(),'independent');
 await change('axis','organ');await change('metric','medianDistance');await change('axis','time');await change('metric','fraction');
 await click('replication');await click('seal');await layouts('replication');
 assert.equal(await p.locator('#section option').count(),88);assert.ok(await p.locator('#source').isDisabled());
 await click('exports');await save('save','teaching.study.json');await save('bundle','results.zip');await save('report','report.html');await save('mapfile','tissue.svg');await save('sections','sections.csv');await click('close');
 check('Time, organ, context, sealed validation and five download formats');
 const report=await browser.newPage();await report.goto(url.pathToFileURL(path.join(dest,'report.html')).href);
 assert.ok((await report.locator('body').innerText()).includes('Validation'));await report.close();
 await click('unlock');assert.equal(await p.locator('#section option').count(),48);
 await click('home');await click('resume');await click('study');
 const [fc]=await Promise.all([p.waitForEvent('filechooser'),a('restore').click()]);await fc.setFiles(path.join(dest,'teaching.study.json'));await wait();
 await p.waitForSelector('[data-action="unlock"]');assert.equal(await p.locator('#section option').count(),88);
 check('Reopen saved project and recover the fixed plan');
 await click('home');await click('import');
 const fixture=(id,t,dx)=>[1,2].flatMap(i=>['A','B'].map((type,j)=>[id+i+t,'D'+id+i,t,10*j*dx,0,type,'Brain','Tumor'].join(','))).join('\r\n');
 const header='section,subject,time,x,y,cell_type,organ,context\r\n';
 const raw=header+fixture('A','Before',6)+'\r\n'+fixture('A','After',1);
 await p.setInputFiles('#dataFile',{name:'Local study.csv',mimeType:'text/csv',buffer:Buffer.from(raw)});await p.waitForSelector('#map_subject');
 await shot('mapping');await click('finish');await p.waitForSelector('#tissue');
 assert.equal(await p.locator('#section option').count(),4);await click('contrasts');
 assert.equal(await p.locator('.effect').innerText(),'+100.0 pp');await click('replication');await click('seal');
 await click('append');await p.locator('#modal summary').click();
 await p.fill('#paste',header+fixture('B','Before',7)+'\r\n'+fixture('B','After',2));await click('paste');await click('finish');await wait();
 await p.locator('.validation').waitFor();assert.equal(await p.locator('#section option').count(),8);
 assert.ok((await p.locator('.validation').innerText()).includes('Same direction'));
 check('Local CSV and pasted independent cohort give the hand-calculated 100 pp change in both sets');
 await click('home');await click('import');await p.locator('#modal summary').click();
 await p.fill('#paste','x\ty\ttype\n0\t0\tA\n3\t4\tB');await click('paste');await click('finish');await wait();
 await p.waitForSelector('#tissue');assert.match(await p.locator('.stats').innerText(),/5\.0 µm/);
 await click('contrasts');assert.match(await p.locator('main').innerText(),/Section-level/);
 check('Tab-separated input, 3–4–5 distance and missing subject guard');
 assert.deepEqual(stats.network,[]);assert.deepEqual(stats.errors,[]);check('No page errors or remote requests');
 }catch(err){
  stats.failure=String(err);console.error(err);
  const tab=browser.contexts()[0].pages()[0];await tab.screenshot({path:path.join(dest,'failure.png')});console.log((await tab.locator('body').innerText()).slice(-650));process.exitCode=1;
 }finally{
  fs.writeFileSync(path.join(dest,'checks.json'),JSON.stringify(stats,null,2));await browser.close()
 }
})().catch(e=>{console.error(e);process.exitCode=1})

