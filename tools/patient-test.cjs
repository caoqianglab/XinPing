'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),url=require('node:url'),assert=require('node:assert/strict');
const channel=process.argv[3]||'chrome',dir=path.resolve(process.argv[2]||'checks',channel);
const file=path.resolve(process.argv[4]||path.join(__dirname,'../XinPing.html'));
fs.mkdirSync(dir,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel,headless:true}),p=await browser.newPage({viewport:{width:1300,height:850}});
 const results={channel,checks:[],errors:[],network:[]};
 const check=t=>{results.checks.push(t);console.log('OK',t)};
 const a=k=>p.locator('[data-action="'+k+'"]:visible').first();
 const wait=async()=>{await p.locator('#busy').waitFor({state:'hidden'});await p.waitForTimeout(60)};
 const click=async k=>{await a(k).click();await wait()};
 const put=async text=>{await click('import');await p.setInputFiles('#dataFile',{name:'Inputs.csv',mimeType:'text/csv',buffer:Buffer.from(text)});await p.waitForSelector('#map_subject');await click('finish')};
 p.setDefaultTimeout(9000);p.on('pageerror',err=>results.errors.push(err.message));p.on('dialog',d=>d.accept());
 p.on('request',r=>{if(/^https?:/.test(r.url()))results.network.push(r.url())});
 try{
  const header='section,x,y,type,subject,context,cohort\n';
  const cells=(s,t,g,cohort='Discovery',x=1,A='A',B='B')=>[s,0,0,A,t,g,cohort].join(',')+'\n'+[s,x,0,B,t,g,cohort].join(',')+'\n';
  const data=header+cells('V1','V1','Control','Validation',0,'B','A')+cells('V2','V2','Tumor','Validation',60)+cells('V3','P1','Control','Validation',2)+cells('C1','-patient1','Control')+cells('C2',"'-patient1",'Control','Discovery',150)+cells('T1','P1','Tumor','Discovery',90)+cells('T2','P2','Tumor','Discovery',50)+cells('E1','P3','Inflamed','Discovery',44);
  await p.goto(url.pathToFileURL(file).href);
  await put(header+cells('C','unknown','Control'));assert.match(await p.innerText('#error'),/missing-value/);await click('close');
  await put(data);await p.waitForSelector('#tissue');assert.equal(await p.locator('.warning:visible').count(),0);
  const colors=await p.evaluate(()=>S.types.map(t=>[t,color(t)]));assert.equal(colors.length,2);
  await click('contrasts');await p.selectOption('#a','Inflamed');await p.selectOption('#b','Inflamed');
  assert.deepEqual(await p.evaluate(()=>[S.plan.a,S.plan.b]),['Tumor','Inflamed']);
  await p.selectOption('#a','Control');await p.selectOption('#b','Tumor');
  await click('replication');await click('seal');
  assert.deepEqual(await p.evaluate(()=>S.types.map(t=>[t,color(t)])),colors);
  const z=await p.evaluate(()=>comparison().validation);
  assert.equal(z.excludedShared,1);assert.equal(z.nA,1);assert.equal(z.nB,1);
  assert.equal(z.eligibility.find(t=>t.subject==='P1').status,'Seen in discovery');
  assert.match(await p.innerText('.studio'),/share a centroid/);
  check('Placeholder ID guard, QC concealment, three-level reversal and palette stability');
  check('Repeated patient excluded from validation while retaining the section and eligibility record');
  await click('exports');const [d]=await Promise.all([p.waitForEvent('download'),click('annotated')]);const csv=fs.readFileSync(await d.path(),'utf8');await click('close');
  await click('home');await put(csv);
  assert(await p.evaluate(()=>S.seen));assert.equal(await p.evaluate(()=>comparison().discovery.subjects.length),4);
  check('CSV retains exploratory status and distinct spreadsheet-sensitive subject labels');
  await click('home');await put(header+cells('S1','A','Control','Discovery',12.011)+cells('S2','B','Tumor','Discovery',12.014));
  await click('contrasts');await p.selectOption('#metric','medianDistance');
  const labels=await p.locator('.plot text').allTextContents();
  assert(labels.some(t=>t.includes('12.011'))&&labels.some(t=>t.includes('12.014')));
  check('Mean labels retain precision for close patient measurements');
  assert.deepEqual(results.errors,[]);assert.deepEqual(results.network,[]);
 }catch(err){results.failure=String(err);console.error(err);process.exitCode=1}
 finally{fs.writeFileSync(path.join(dir,'patients.json'),JSON.stringify(results,null,2));await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
