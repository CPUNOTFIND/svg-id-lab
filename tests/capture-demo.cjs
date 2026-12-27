const { chromium }=require('playwright');
const { pathToFileURL }=require('node:url');
const path=require('node:path');
const fs=require('node:fs/promises');
(async()=>{
 const root=path.resolve(__dirname,'..'),docs=path.join(root,'docs');
 const browser=await chromium.launch({headless:true,...(process.env.VECTORSCOPE_CHROMIUM?{executablePath:process.env.VECTORSCOPE_CHROMIUM}:{}),args:['--disable-dev-shm-usage']});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1040},deviceScaleFactor:1,colorScheme:'light',reducedMotion:'reduce'});
  const external=[];await context.route('**/*',route=>{const u=route.request().url();if(u.startsWith('file:')||u.startsWith('data:')||u.startsWith('blob:'))return route.continue();external.push(u);return route.abort()});
  const page=await context.newPage();await page.goto(pathToFileURL(path.join(root,'index.html')).href);
  await page.waitForFunction(()=>document.getElementById('stat-instances').textContent==='3');
  async function painted(theme){
   for(const mode of ['isolated','shared','fixed']){
    const frame=page.frameLocator('#'+mode);
    let paintedScheme='';
    for(let i=0;i<40;i++){
      try{paintedScheme=await frame.locator('html').evaluate(e=>getComputedStyle(e).colorScheme,undefined,{timeout:1000})}catch{}
      if(paintedScheme===theme)break;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    if(paintedScheme!==theme)throw new Error('Theme did not paint in '+mode);
    await frame.locator('[data-vs-art]>'+ (mode==='isolated'?'img':'svg')).last().waitFor();
   }
   await page.locator('#lanes').scrollIntoViewIfNeeded();
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  }
  await painted('light');
  await page.screenshot({path:path.join(docs,'demo.png'),animations:'disabled',fullPage:true});
  const shots=[];
  for(const mode of ['isolated','shared','fixed']){
   const frame=page.frameLocator('#'+mode);
   for(let i=0;i<3;i++){
    const loc=frame.locator('[data-vs-art]>'+ (mode==='isolated'?'img':'svg')).nth(i);
    if(process.env.VECTORSCOPE_CAPTURE_DEBUG){const file=path.join(docs,'debug-'+mode+'-'+i+'.png');await loc.screenshot({path:file,animations:'disabled'});}
    shots.push({mode,i,box:await loc.boundingBox()});
   }
  }
  await page.getByRole('button',{name:'Hide Sunset.svg',exact:true}).click();
  await page.frameLocator('#shared').locator('[data-vs-art][data-hidden="true"]').waitFor({state:'attached'});
  await painted('light');
  await page.screenshot({path:path.join(docs,'hidden-instance.png'),fullPage:true,animations:'disabled'});
  await page.getByRole('button',{name:'Show Sunset.svg',exact:true}).click();
  await page.getByRole('button',{name:'Switch to dark theme'}).click();
  await page.setViewportSize({width:390,height:844});
  await painted('dark');
  await page.screenshot({path:path.join(docs,'mobile-dark.png'),fullPage:true,animations:'disabled'});
  console.log(JSON.stringify({browser:browser.version(),external,shots},null,2));
  await context.close();
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
