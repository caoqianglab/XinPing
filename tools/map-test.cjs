'use strict';
const {chromium}=require('playwright'),path=require('node:path'),url=require('node:url'),assert=require('node:assert/strict');
const file=path.resolve(process.argv[2]||path.join(__dirname,'../XinPing.html')),channel=process.argv[3]||'chrome';
(async()=>{
 const browser=await chromium.launch({channel,headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1400,height:930}}),errors=[];
  page.setDefaultTimeout(8000);
  page.on('pageerror',err=>errors.push(err.message));
  page.on('dialog',d=>d.accept());
  const click=async k=>{await page.locator('[data-action="'+k+'"]:visible').first().click();await page.locator('#busy').waitFor({state:'hidden'})};
  const ready=async()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  const tissue=page.locator('#tissue');
  const center=async()=>{
   await ready();
   return page.evaluate(()=>{
    const box=document.getElementById('tissue').getBoundingClientRect(),b=bounds(activeCells(),box.width,box.height),scale=b.scale*canvasState.k;
    return [b.cx-canvasState.x/scale,b.cy-canvasState.y/scale];
   });
  };
  const close=(a,b,why)=>assert.ok(a.every((n,i)=>Math.abs(n-b[i])<.00001),why+' '+JSON.stringify([a,b]));
  await page.goto(url.pathToFileURL(file).href);
  await click('import');
  const header='section,subject,time,x,y,cell_type,organ,context,cohort\n';
  // Two coincident observations, two adjacent types and one validation-only type.
  const raw=header+['P1','P2','V1','V2'].flatMap((patient,index)=>['Day1','Day2'].flatMap((day,j)=>{
   const valid=index>1,section=patient+'-'+day,x=j?4:500;
   return ['0,0,A','500,250,B','1000,500,C','500,255,A',x+',250,'+(valid?'V':'D')]
    .map(line=>[section,patient,day,line,'Brain','Tumor',valid?'Validation':'Discovery'].join(','));
  })).join('\n');
  await page.setInputFiles('#dataFile',{name:'Map.csv',mimeType:'text/csv',buffer:Buffer.from(raw)});
  await page.waitForSelector('#map_subject');await click('finish');await tissue.waitFor();
  await page.fill('#radius','12.34567');await click('apply');await ready();
  const mid=async()=>{
   await tissue.scrollIntoViewIfNeeded();await ready();
   const b=await tissue.boundingBox();
   return [Math.floor(b.x+b.width/2),Math.floor(b.y+b.height/2)];
  };
  const [mx,my]=await mid();
  await page.mouse.move(mx,my);
  assert.equal(await page.locator('#tooltip b').innerText(),'D');
  await page.mouse.click(mx,my);
  assert.match(await page.locator('#inspection').innerText(),/D · Whole section/);
  await page.locator('#pairOnly').check();
  const [x,y]=await mid();
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+2,y+1);await page.mouse.up();
  close(await center(),[500,250],'Click jitter moved the map');
  assert.match(await page.locator('#inspection').innerText(),/B · Whole section/);
  assert.match(await page.locator('#inspection').innerText(),/2 neighbors within 12\.34567 µm/);
  assert.match(await page.evaluate(()=>mapSvg()),/12\.34567 µm/);
  assert.match(await page.evaluate(()=>curveSvg(S.R.curve)),/>12\.34567<\/text>/);
  await page.selectOption('#target','C');await click('apply');await ready();
  assert.equal(await page.locator('#inspection .inspect').count(),0);
  assert.equal(await page.evaluate(()=>focusID),null);
  console.log('OK · Coincident layers, exact radius, click tolerance and hidden selection');
  await click('fit');const [cx,cy]=await mid();
  await page.mouse.move(cx+112,cy+60);await page.mouse.wheel(0,-1400);
  await page.waitForFunction(()=>canvasState.k>4);
  const start=await center();
  assert.ok(Math.abs(start[0]-500)>20);
  await page.setViewportSize({width:480,height:920});
  close(await center(),start,'Resize shifted the zoomed position');
  await click('pairs');await page.setViewportSize({width:1330,height:930});await click('map');
  close(await center(),start,'Returning to map shifted the zoomed position');
  await click('fit');close(await center(),[500,250],'Fit failed');
  console.log('OK · Zoom anchor, narrow layout, tab changes and fit');
  await click('visible');await click('lasso');
  const [ax,ay]=await mid();
  await page.mouse.move(ax-40,ay-40);await page.mouse.down();
  await page.mouse.move(ax+40,ay-40);await page.mouse.wheel(0,-400);await ready();
  await page.mouse.move(ax+40,ay+40);await page.mouse.move(ax-40,ay+40);await page.mouse.up();
  await page.waitForFunction(()=>S.R.roi);await ready();
  assert.equal(await page.evaluate(()=>canvasState.k),1);
  assert.equal(await page.evaluate(()=>S.R.roi.n),3);
  await click('clearRegion');
  await click('replication');await click('seal');await click('map');
  await page.selectOption('#section','V1-Day1');
  await page.waitForFunction(()=>S.query.section==='V1-Day1');await ready();
  const validation=page.locator('.typeRow').filter({hasText:'V'});
  assert.equal(await validation.count(),1);
  assert.match(await page.evaluate(()=>mapSvg()),/>V<\/text>/);
  await page.mouse.click(...await mid());
  assert.match(await page.locator('#inspection').innerText(),/V · Whole section/);
  await validation.click();
  assert.equal(await page.locator('#inspection .inspect').count(),0);
  await page.mouse.click(...await mid());
  assert.match(await page.locator('#inspection').innerText(),/B · Whole section/);
  console.log('OK · Lasso, region count, validation-only labels and layer toggles');
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
