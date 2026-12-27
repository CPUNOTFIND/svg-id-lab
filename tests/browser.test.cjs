'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
const { inflateSync } = require('node:zlib');
const root=path.resolve(__dirname,'..'),entry=pathToFileURL(path.join(root,'index.html')).href;
// Decode a tiny Chromium screenshot using Node's built-in zlib. Compare color
// samples instead of PNG hashes: subpixel positioning can change antialiasing.
function samplePNG(png,x=.43,y=.30) {
  const w=png.readUInt32BE(16),h=png.readUInt32BE(20),depth=png[24],type=png[25],interlace=png[28];
  assert.equal(depth,8);assert.equal(interlace,0);assert.ok(type===2||type===6);
  const bpp=type===6?4:3,stride=w*bpp,chunks=[];
  for(let i=8;i+12<=png.length;){const n=png.readUInt32BE(i),tag=png.toString('ascii',i+4,i+8);if(tag==='IDAT')chunks.push(png.subarray(i+8,i+8+n));i+=n+12;if(tag==='IEND')break}
  const src=inflateSync(Buffer.concat(chunks)),rows=Buffer.alloc(h*stride);
  const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c};
  for(let row=0;row<h;row++){const off=row*(stride+1),f=src[off];for(let col=0;col<stride;col++){const a=col>=bpp?rows[row*stride+col-bpp]:0,b=row?rows[(row-1)*stride+col]:0,c=row&&col>=bpp?rows[(row-1)*stride+col-bpp]:0;const add=f===0?0:f===1?a:f===2?b:f===3?Math.floor((a+b)/2):f===4?paeth(a,b,c):NaN;assert.ok(Number.isFinite(add));rows[row*stride+col]=(src[off+1+col]+add)&255}}
  const i=(Math.floor(y*h)*w+Math.floor(x*w))*bpp;return [...rows.subarray(i,i+3)];
}
const closeColor=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])))<12;
const warm=c=>c[0]-c[2]>55, cool=c=>c[2]-c[0]>35;
const svg=(body,more='')=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" '+more+'>'+body+'</svg>';
let browser;
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.VECTORSCOPE_CHROMIUM?{executablePath:process.env.VECTORSCOPE_CHROMIUM}:{}),args:['--disable-dev-shm-usage']})});
after(async()=>{await browser?.close()});
async function withPage(fn,options={}){
  const context=await browser.newContext({viewport:{width:1366,height:1000},acceptDownloads:true,...options});
  const unexpected=[],errors=[];
  const allowedFiles=new Set(['index.html','core.js','app.js','styles.css','icon.svg'].map(n=>pathToFileURL(path.join(root,n)).href));
  const allowFile=file=>{const url=pathToFileURL(file).href;allowedFiles.add(url);return url};
  await context.route('**/*',route=>{
    const url=route.request().url();
    if(allowedFiles.has(url)||url.startsWith('data:')||url.startsWith('blob:')||url==='about:srcdoc')return route.continue();
    unexpected.push(url);return route.abort();
  });
  const page=await context.newPage();page.on('pageerror',error=>errors.push(String(error)));
  try{
    await page.goto(entry);
    await page.waitForFunction(()=>document.getElementById('stat-instances').textContent==='3');
    await fn(page,context,allowFile);
    assert.deepEqual(unexpected,[],'no outbound requests');assert.deepEqual(errors,[],'no page exceptions');
  }finally{await context.close()}
}
async function add(page,name,markup){
  await page.getByRole('button',{name:'New',exact:true}).click();
  await page.locator('#source-name').fill(name);
  await page.locator('#source-svg').fill(markup);
  await page.getByRole('button',{name:'Add SVG',exact:true}).click();
}
const sharedFrame=page=>page.frameLocator('#shared');
const fixedFrame=page=>page.frameLocator('#fixed');
async function waitFrames(page,count){
  await sharedFrame(page).locator('body>section[data-vs-tile]').last().waitFor();
  await fixedFrame(page).locator('body>section[data-vs-tile]').last().waitFor();
  assert.equal(await sharedFrame(page).locator('body>section[data-vs-tile]').count(),count);
  assert.equal(await fixedFrame(page).locator('body>section[data-vs-tile]').count(),count);
}
test('actual Chromium opens the offline HTML, renders a real duplicate-gradient collision, and repairs it',()=>withPage(async page=>{
  await waitFrames(page,3);
  assert.equal(await page.locator('#stat-duplicates').innerText(),'2');
  assert.equal(await page.locator('#stat-captured').innerText(),'4'); // title and paint in two later instances
  const a=sharedFrame(page).locator('[data-vs-art]>svg').nth(0),b=sharedFrame(page).locator('[data-vs-art]>svg').nth(1);
  const first=samplePNG(await a.screenshot()),second=samplePNG(await b.screenshot());
  assert.ok(warm(first)&&warm(second)&&closeColor(first,second),'the second inline gradient visibly uses the first definition: '+JSON.stringify([first,second]));
  const f1=samplePNG(await fixedFrame(page).locator('[data-vs-art]>svg').nth(0).screenshot());
  const f2=samplePNG(await fixedFrame(page).locator('[data-vs-art]>svg').nth(1).screenshot());
  const f3=samplePNG(await fixedFrame(page).locator('[data-vs-art]>svg').nth(2).screenshot());
  assert.ok(warm(f1)&&cool(f2)&&cool(f3)&&closeColor(f2,f3),'same repeated icon stays its own intended color: '+JSON.stringify([f1,f2,f3]));
  const ids=await fixedFrame(page).locator('[id]').evaluateAll(nodes=>nodes.map(n=>n.id));
  assert.equal(new Set(ids).size,ids.length);
  assert.equal(await fixedFrame(page).locator('[id="vs-i2-paint"]').count(),1);
}));
test('deterministic reference analysis covers href/xlink, quoted url(), ARIA and safe style',()=>withPage(async page=>{
  const value=await page.evaluate(({s})=>{
    const p=VectorScope.parse(s),fixed=VectorScope.fix(p,'i7');
    return {p,fixed,again:VectorScope.fix(p,'i7'),other:VectorScope.fix(p,'i8')};
  },{s:svg('<title id="t">Label</title><defs><linearGradient id="g"><stop offset="0" stop-color="#ff6677"/></linearGradient><path id="node" d="M0 0H20V20Z"/></defs><g aria-labelledby="t"><use href="#node" xlink:href="#node" style="fill:url(\'#g\');stroke: #123456"/></g>','xmlns:xlink="http://www.w3.org/1999/xlink"')});
  assert.equal(value.p.valid,true);assert.deepEqual(value.p.issues,[]);
  assert.equal(value.p.refs.length,4);assert.equal(value.fixed,value.again);assert.notEqual(value.fixed,value.other);
  assert.match(value.fixed,/href="#vs-i7-node"/);
  assert.match(value.fixed,/aria-labelledby="vs-i7-t"/);
  assert.match(value.fixed,/url\('#vs-i7-g'\)/);assert.match(value.fixed,/#123456/);
}));
test('hide and reorder preserve scoped IDs while updating first-owner risk',()=>withPage(async page=>{
  await page.getByRole('button',{name:'Hide Sunset.svg',exact:true}).click();
  await waitFrames(page,3);
  assert.equal(await sharedFrame(page).locator('[data-vs-art][data-hidden="true"]>svg').count(),1,'hidden SVG remains in DOM');
  const hiddenColor=samplePNG(await sharedFrame(page).locator('[data-vs-art]>svg').nth(1).screenshot());
  const preservedColor=samplePNG(await fixedFrame(page).locator('[data-vs-art]>svg').nth(1).screenshot());
  assert.ok(!warm(hiddenColor)&&!cool(hiddenColor)&&cool(preservedColor),'hidden first definition causes the shared gradient to disappear, while the scoped gradient remains: '+JSON.stringify([hiddenColor,preservedColor]));
  await page.getByRole('button',{name:'Move Lagoon.svg earlier',exact:true}).click();
  await waitFrames(page,3);
  assert.match(await page.locator('#definition-list').innerText(),/Lagoon.svg \(i2\).*Sunset.svg \(i1, hidden\)/);
  const first=await fixedFrame(page).locator('[data-vs-art]>svg').first().locator('[id="vs-i2-paint"]').count();
  assert.equal(first,1);
  await page.getByRole('button',{name:'Duplicate Lagoon.svg',exact:true}).click();
  await waitFrames(page,4);
  const ids=await fixedFrame(page).locator('[id]').evaluateAll(nodes=>nodes.map(n=>n.id));
  assert.equal(ids.length,new Set(ids).size);assert.equal(await fixedFrame(page).locator('[id="vs-i4-paint"]').count(),1);
}));
test('malformed, DTD, duplicate-local and missing-local sources fail closed; external attachment attempts do not fetch',()=>withPage(async page=>{
  const values=await page.evaluate(({bad,dup,missing,evil})=>{
    const a=VectorScope.parse(bad),b=VectorScope.parse(dup),c=VectorScope.parse(missing),d=VectorScope.parse(evil);
    return {a,b,c,d,fixes:[a,b,c,d].map(p=>VectorScope.fix(p,'i1'))};
  },{bad:'<svg><broken></svg>',dup:svg('<g id="x"/><rect id="x" fill="url(#x)"/>'),missing:svg('<use href="#missing"/>'),evil:'<!DOCTYPE svg [<!ENTITY x SYSTEM "https://example.invalid/private">]><svg xmlns="http://www.w3.org/2000/svg"><text>&x;</text></svg>'});
  assert.equal(values.a.valid,false);assert.ok(values.b.issues.some(x=>x.code==='duplicate-local'));assert.ok(values.c.issues.some(x=>x.code==='missing-local'));
  assert.equal(values.d.valid,false);assert.deepEqual(values.fixes,[null,null,null,null]);
  await add(page,'Missing.svg',svg('<rect fill="url(#paint)"/>'));
  assert.equal(await page.locator('#export-fixed').isDisabled(),true);
  assert.match(await page.locator('#issues').innerText(),/no target in its own SVG/);
  await page.locator('#filter').selectOption('missing');
  assert.match(await page.locator('#refs').innerText(),/Missing in source/);
}));
test('untrusted SVG is analyzed but actively dangerous markup is removed; no external connections or script execution',()=>withPage(async page=>{
  const evil=svg('<script>globalThis.pwned=1</script><foreignObject width="100" height="40"><body xmlns="http://www.w3.org/1999/xhtml"><img src="https://example.invalid/pixel"/></body></foreignObject><style>@import url(https://example.invalid/steal.css)</style><image href="https://example.invalid/network.png"/><rect id="safe" width="50" height="50" fill="url(https://example.invalid/x)" onload="globalThis.pwned=2"/><text><![CDATA[</text><script>globalThis.pwned=3</script>]]></text>');
  const scan=await page.evaluate(src=>VectorScope.parse(src),evil);
  assert.ok(scan.issues.length>=5);
  assert.doesNotMatch(scan.safeSvg,/<(?:script|foreignObject|style|image)\b|onload=|https:\/\/example\.invalid/);
  assert.doesNotMatch(scan.safeSvg,/<!\[CDATA\[/);
  await add(page,'Untrusted.svg',evil);await waitFrames(page,4);
  assert.equal(await page.evaluate(()=>globalThis.pwned),undefined);
  assert.equal(await sharedFrame(page).locator('script,foreignObject,image').count(),0);
  assert.equal(await page.locator('#export-fixed').isDisabled(),true);
  assert.equal(await page.locator('#export-svg').isDisabled(),true);
}));
test('actual file picker import and safe download produce scoped SVG and a JSON reference report',()=>withPage(async page=>{
  await page.locator('#svg-files').setInputFiles({name:'test.svg',mimeType:'image/svg+xml',buffer:Buffer.from(svg('<defs><linearGradient id="c"><stop offset="0" stop-color="#000"/></linearGradient></defs><rect width="100" height="100" fill="url(#c)"/>'))});
  await page.waitForFunction(()=>document.getElementById('stat-instances').textContent==='4');
  const d1=page.waitForEvent('download');await page.locator('#export-svg').click();const download=await d1;
  const contents=await fs.readFile(await download.path(),'utf8');
  assert.equal(download.suggestedFilename(),'scoped-i4-test.svg');assert.match(contents,/id="vs-i4-c"/);assert.match(contents,/url\(#vs-i4-c\)/);
  const d2=page.waitForEvent('download');await page.locator('#export-report').click();const report=JSON.parse(await fs.readFile(await (await d2).path(),'utf8'));
  assert.equal(report.version,1);assert.equal(report.counts.instances,4);assert.equal(report.repairable,true);assert.ok(report.refs.some(r=>r.ref.id==='c'));
  const d3=page.waitForEvent('download');await page.locator('#export-fixed').click();const html=await fs.readFile(await (await d3).path(),'utf8');
  assert.match(html,/Content-Security-Policy/);assert.match(html,/vs-i4-c/);assert.doesNotMatch(html,/<script\b/);
}));
test('light and dark mobile layout has no page overflow; keyboard source editing is usable',()=>withPage(async page=>{
  await page.setViewportSize({width:360,height:844});
  const width=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(width<=360,'mobile horizontal overflow');
  await page.getByRole('button',{name:'Switch to dark theme'}).click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth)<=360);
  // Wait for the newly themed iframe documents rather than accepting a blank
  // screenshot of an in-flight srcdoc reload.
  for(const mode of ['isolated','shared','fixed']){
    const frame=page.frameLocator('#'+mode);
    let paintedScheme='';
    for(let i=0;i<40;i++){
      try{paintedScheme=await frame.locator('html').evaluate(e=>getComputedStyle(e).colorScheme,undefined,{timeout:1000})}catch{}
      if(paintedScheme==='dark')break;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    if(paintedScheme!=='dark')throw new Error('Theme did not paint in '+mode);
    await frame.locator('[data-vs-art]>'+ (mode==='isolated'?'img':'svg')).last().waitFor();
  }
  await page.getByRole('button',{name:'New',exact:true}).click();
  assert.equal(await page.locator('#source-name').evaluate(e=>document.activeElement===e),true);
  await page.locator('#source-name').fill('Keyboard.svg');await page.keyboard.press('Tab');assert.equal(await page.locator('#source-svg').evaluate(e=>document.activeElement===e),true);
},{reducedMotion:'reduce'}));

test('complex CSS, namespaced external references and processing instructions require manual review; none are auto-fixed',()=>withPage(async page=>{
  const samples=[
    svg('<style>#g { fill: url(#g) }</style><rect id="g"/>'),
    svg('<rect width="20" height="20" style="fill:image-set(\'https://example.invalid/a\' 1x)"/>'),
    svg('<rect width="20" height="20" font-family="url(file:///tmp/private-font)"/>'),
    svg('<rect fill="src(https://example.invalid/a)"/>'),
    svg('<rect style="fill:src(https://example.invalid/a)"/>'),
    svg('<rect font-family="src(file:///tmp/private-font)"/>'),
    svg('<use href="#g" xml:base="https://example.invalid/"/><g id="g"/>'),
    svg('<use ext:href="https://example.invalid/a"/>','xmlns:ext="http://www.w3.org/1999/xlink"'),
    svg('<?xml-stylesheet href="https://example.invalid/x.css" type="text/css"?><rect/>'),
    svg('<path style="fill:u\\72l(https://example.invalid/a)"/>'),
    svg('<use href="file:///tmp/forbidden.svg"/>'),
    svg('<rect fill="url(#g)"/><g id="g"/><g id="g"/>')
  ];
  const results=await page.evaluate(xs=>xs.map(x=>{const p=VectorScope.parse(x);return {issues:p.issues,fix:VectorScope.fix(p,'i1'),safe:p.safeSvg}}),samples);
  assert.equal(results.length,samples.length);
  for (const r of results) {
    assert.ok(r.issues.length>0,'manual review needed: '+JSON.stringify(r));
    assert.equal(r.fix,null);
    assert.doesNotMatch(r.safe,/https:\/\/example\.invalid|file:\/\/\/tmp|<style\b|<\?xml-stylesheet/);
  }
}));
test('downloaded limited repro remains inert when opened as real standalone HTML; name/CDATA markup is text',()=>withPage(async(page,context,allowFile)=>{
  const evil=svg('<script>globalThis.pwned=11</script><image href="https://example.invalid/read"/><rect onload="globalThis.pwned=12" fill="url(file:///tmp/protected.svg)" width="50" height="50"/><text><![CDATA[</text><img src="https://example.invalid/secret"><script>globalThis.pwned=13</script>]]></text>');
  const name='<img src=x onerror=alert(1)>';
  await add(page,name,evil);
  await waitFrames(page,4);
  assert.equal(await page.locator('#export-svg').isDisabled(),true);
  assert.equal(await page.locator('#export-fixed').isDisabled(),true);
  const pending=page.waitForEvent('download');
  await page.locator('#export-repro').click();
  const body=await fs.readFile(await (await pending).path(),'utf8');
  assert.match(body,/Content-Security-Policy/);
  assert.doesNotMatch(body,/<(?:script|foreignObject|image)\b|<img src=x|onload=/);
  assert.match(body,/&lt;img src=x onerror=alert\(1\)&gt;/);
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'vectorscope-repro-test-'));
  try{
    const file=path.join(dir,'repro.html');
    await fs.writeFile(file,body,'utf8');
    const exportPage=await context.newPage();
    try{
      await exportPage.goto(allowFile(file));
      assert.equal(await exportPage.locator('script,foreignObject,image,img').count(),0);
      assert.equal(await exportPage.evaluate(()=>globalThis.pwned),undefined);
      assert.equal(await exportPage.locator('[data-vs-tile]').count(),4);
      assert.ok((await exportPage.locator('[data-vs-label]').last().innerText()).includes(name));
    }finally{await exportPage.close()}
  }finally{await fs.rm(dir,{recursive:true,force:true})}
}));
