const {chromium}=require('playwright'),path=require('node:path'),url=require('node:url'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900}});p.setDefaultTimeout(6000);
 const dst=path.resolve(process.argv[2]||'preview');fs.mkdirSync(dst,{recursive:true});
 p.on('pageerror',x=>console.log('PageError',x.message));p.on('console',m=>console.log(m.type(),m.text().slice(0,120)));p.on('dialog',d=>d.accept());
 await p.goto(url.pathToFileURL(path.resolve(__dirname,'../XinPing.html')).href);
 const capture=async (name,w,h)=>{await p.setViewportSize({width:w,height:h});await p.waitForTimeout(250);await p.screenshot({path:path.join(dst,name+'.png'),fullPage:true});console.log(name,await p.evaluate(()=>[document.body.scrollWidth,document.body.scrollHeight]))};
 const click=k=>p.locator('[data-action="'+k+'"]').first().click();
 await capture('launch',1440,900);await capture('small',390,844);
 await p.setViewportSize({width:1440,height:900});
 await click('demo');await p.waitForSelector('#tissue');
 await capture('map',1440,900);
 await capture('laptop',1280,720);
 await capture('phone',390,844);
 await p.setViewportSize({width:1366,height:850});
 for(const key of ['pairs','parallels','contrasts','replication','seal']){await click(key);await p.waitForSelector('#busy',{state:'hidden'});await capture(key,1366,850)}
 }finally{await browser.close()}
})().catch(x=>{console.error(x);process.exitCode=1})

