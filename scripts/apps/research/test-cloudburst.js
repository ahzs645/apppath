// Check initial terrain, modal ownership, touch and Escape. The archived
// phone must render the grid even with AWS elevation requests blocked.
import {chromium,webkit} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {decode} from 'fast-png';
import {chromePath} from '../../../src/runtimes/web.js';

const wk=process.argv.includes('--webkit'),pages=process.argv.includes('--pages');
const url=new URL(pages?'lab/pgmaps-uikit/?page=open-cloudburst':'AppPath-Glass.html?page=open-cloudburst&focus=1&size=1',
  pages?process.env.PAGES_URL||'http://127.0.0.1:4683/':process.env.PREVIEW_URL||'http://127.0.0.1:4832/');
assert(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const out=resolve(process.env.CLOUD_OUT||'dist/new/reference/cloud-'+(wk?'webkit':'chrome'));
mkdirSync(out,{recursive:true});
const browser=await (wk?webkit:chromium).launch({
  ...(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader','--mute-audio']}),
  ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})});
const page=await browser.newPage({viewport:pages?{width:402,height:874}:{width:1264,height:1170},
  hasTouch:true,locale:'en-CA',permissions:[]});
const report={service:pages?'online':'blocked',requests:0,detailRequests:0,errors:[],sheets:[]};
page.setDefaultTimeout(180000);
page.on('pageerror',e=>report.errors.push(e.message.slice(0,150)));
page.on('console',m=>{
  if(/THREE.WebGL|WebGL:|shader error|context lost|violates the following Content Security Policy/i.test(m.text()))
    console.log(m.type(),m.text().slice(0,190));
});
await page.route('**/*',r=>{
  const q=r.request(),a=new URL(q.url());
  if(!['GET','HEAD','OPTIONS'].includes(q.method())||q.resourceType()==='media')return r.abort();
  if(a.hostname==='s3.amazonaws.com'&&a.pathname.startsWith('/elevation-tiles-prod/')){
    report.requests++;
    if(!pages)return r.abort();
  }
  if(a.hostname==='tiles.openfreemap.org'&&a.pathname.startsWith('/planet')&&q.resourceType()==='fetch'){
    report.detailRequests++;
    if(!pages)return r.abort();
  }
  if(a.origin===url.origin||['blob:','data:'].includes(a.protocol)||
    a.protocol==='https:'&&!q.isNavigationRequest())return r.continue();
  return r.abort();
});
let shot;
try{
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const phone=pages?null:page.locator('#left iframe').first();
  await phone?.waitFor();
  const frame=pages?page.mainFrame():await (await phone.elementHandle()).contentFrame();
  shot=name=>phone?phone.screenshot({path:out+'/'+name+'.png',scale:'css'}):
    page.screenshot({path:out+'/'+name+'.png',scale:'css'});
  const drain=frame.getByTestId('cloud-drain');
  await drain.waitFor();
  console.log('Opened Cloudburst');
  const elevation=await frame.waitForFunction(()=>{
    const text=document.body.innerText;
    if(text.includes('Could not load terrain'))return 'failed';
    return text.match(/[\d,.]+\s+m\s+–\s+[\d,.]+\s+m\b/)?.[0];
  },null,{timeout:168000});
  report.elevation=await elevation.jsonValue();
  assert.notEqual(report.elevation,'failed','Terrain failed to appear');
  assert.equal(await frame.locator('html').getAttribute('data-app-font'),'sf-pro');
  if(!pages){
    assert.equal(await frame.locator('html').getAttribute('data-terrain'),'local');
    assert.equal(await frame.locator('html').getAttribute('data-streets'),'local');
    assert.equal(report.requests,0,'Expected the bundled elevation tiles');
  }
  console.log('Loaded',report.elevation,'remote terrain requests',report.requests);
  // Labels can settle even when a WebGL surface is empty. Check both
  // the canvas and a screenshot from the browser's compositor.
  report.surfaces=await frame.evaluate(()=>Array.from(document.querySelectorAll('iframe[data-widget=TerrainDOM]')).map(host=>{
    const doc=host.contentDocument;
    if(!host.sandbox.contains('allow-scripts')||doc.URL!=='about:srcdoc'||
      !doc.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content.includes("script-src 'none'"))
      throw Error('Expected the fixed, CSP-protected canvas document');
    return Array.from(doc.querySelectorAll('canvas')).map(el=>{
      const r=el.getBoundingClientRect();
      const css=doc.defaultView.getComputedStyle(el);
      const sample=document.createElement('canvas');
      sample.width=sample.height=64;
      const c=sample.getContext('2d');
      if(el.width&&el.height)c.drawImage(el,0,0,64,64);
      const pixels=c.getImageData(0,0,64,64);
      const gl=el.hasAttribute('data-cloud-terrain')&&el.getContext('webgl2');
      return {size:[el.width,el.height],bounds:[r.x,r.y,r.width,r.height],
        painted:[...pixels.data].filter((x,i)=>i%4===3&&x>10).length,
        visibility:[css.visibility,css.display,css.opacity],error:gl&&gl.getError(),lost:gl&&gl.isContextLost()};
    });
  }));
  assert.equal(report.surfaces.length,1);
  assert(report.surfaces[0][0]?.painted>200&&report.surfaces[0][1]?.painted>0);
  assert.equal(report.surfaces[0][0].error,0);
  assert.equal(report.surfaces[0][0].lost,false);
  console.log('Surfaces',JSON.stringify(report.surfaces));
  const {data,width,height,channels}=decode(await shot('terrain'));
  let ink=0;
  for(let y=Math.ceil(height*.23);y<height*.70;y+=2)
    for(let x=Math.ceil(width*.13);x<width*.87;x+=2)
      if(data[(y*width+x)*channels]<185)ink++;
  report.terrainInk=ink;
  console.log('Terrain detail',ink);
  assert(ink>300,'Missing visible terrain in the phone');
  for(const [button,marker] of [['Gallery','My location'],['Map settings','Use feet']]){
    const opener=frame.locator('[aria-label="'+button+'"]');
    await opener.focus();
    await opener.tap();
    const dialog=frame.locator('[aria-modal=true]:not(.pg-sheet) .pg-sheet[aria-label="'+button+'"]').last();
    await dialog.getByText(marker,{exact:true}).first().waitFor({state:'attached',timeout:60000});
    await page.waitForTimeout(650);
    const observed=await dialog.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return {title:el.ariaLabel,top:Math.round(r.top),front:el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),
        sampled:el.dataset.iosSampled==='true',parent:el.parentElement.parentElement.role,
        blocked:el.ariaModal==='true',focused:el.contains(document.activeElement)};
    });
    report.sheets.push(observed);
    assert(observed.front);
    assert.equal(observed.parent,'dialog');
    if(observed.blocked)assert(observed.focused,'Missing modal focus');
    if(!wk)assert(observed.sampled);
    await shot(button.toLowerCase().replace(' ','-'));
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden',timeout:30000});
    await opener.waitFor({timeout:30000});
    await frame.waitForFunction(name=>document.activeElement?.ariaLabel===name,button,{timeout:26000});
    await drain.waitFor();
    console.log('Opened and closed',button);
  }
  assert.deepEqual(report.errors,[]);
  report.passed=true;
}catch(error){
  await shot?.('failed').catch(()=>{});
  throw error;
}finally{
  writeFileSync(out+'/result.json',JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
