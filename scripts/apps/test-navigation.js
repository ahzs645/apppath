// The native PageStack owns the path. Verify its title, glass and
// interactive pop after closing a map story, and from the library.
// Check both the PGMaps and TCGer toolbars after rotating the device.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium,webkit} from 'playwright-core';
import {chromePath} from '../../src/runtimes/web.js';

const wk=process.argv.includes('--webkit');
const scale=Number(process.env.PGMAPS_TEST_SCALE || 1);
assert(scale>=1 && scale<=6);
const base=process.env.PAGES_URL||'http://127.0.0.1:4677/';
const out=process.env.NAV_OUT||'dist/navigation'+(wk?'-webkit':'');
mkdirSync(out,{recursive:true});
const browser=await (wk?webkit:chromium).launch({
 ...(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader']}),
 ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})});
const page=await browser.newPage({viewport:{width:402,height:874},hasTouch:true});
page.setDefaultTimeout(55000 * scale);
const errors=[];
const metrics=[];
page.on('pageerror',error=>errors.push(error.message));
const shot=name=>page.screenshot({path:out+'/'+name+'.png'});
const start=id=>page.goto(new URL('lab/pgmaps-uikit/?page='+id,base).href,{waitUntil:'domcontentloaded'});
const back=page.getByTestId('navigation-back').last();
const panel=page.locator('[data-ios-page=pushed]').last();
const check=async(name,title,landscape=false)=>{
  await back.waitFor();
  await panel.locator('[data-ios-navigation]').getByText(title,{exact:true}).first().waitFor();
  await page.waitForTimeout(850);
  const record=await back.evaluate(el=>{
    const status=document.querySelector('.ap-status')?.getBoundingClientRect();
    const r=el.getBoundingClientRect(),title=el.closest('[data-ios-navigation]').children[1].getBoundingClientRect();
    const glass=document.querySelector('.pg-platter .ap-frost:not([hidden])');
    return {x:r.x,y:r.y,w:r.width,h:r.height,mid:title.left+title.width/2,clock:status?.bottom,material:el.dataset.iosMaterial,
      source:glass?.dataset.source,stack:document.querySelectorAll('[data-ios-page=pushed]').length,
      safe:window.appPathSafeArea, viewport:innerWidth, documentWidth:document.documentElement.scrollWidth};
  });
  console.log(name,JSON.stringify(record));
  await shot(name);
  metrics.push({name,...record});
  assert.equal(record.safe.top,landscape?0:62);
  assert.equal(record.safe.bottom,landscape?20:34);
  assert.equal(record.documentWidth,record.viewport);
  assert(record.y>=record.safe.top && record.y>=record.clock);
  if(landscape) assert(record.y<30);
  assert(record.w>=44 && record.h>=44);
  assert(Math.abs(record.mid-record.viewport/2)<=.6);
  assert.equal(record.material,'regular');
  if(wk)assert.equal(record.source,'page');
};
const slide=async(x,name)=>{
  await page.mouse.move(7,475);
  await page.mouse.down();
  await page.mouse.move(x,480,{steps:7});
  await page.locator('[data-sliding=true]').waitFor({timeout:3000 * scale});
  if(name)await shot(name);
  await page.mouse.up();
  await page.waitForTimeout(700);
};
// UIKitWeb draws the TCGer layout on one canvas. Check the actual Swift
// hit regions as well as the independent status bar and JS safe area.
async function checkCardRotation(){
  if(wk)await page.addInitScript(()=>{
    Object.defineProperty(navigator,'platform',{value:'MacIntel'});
  });
  await page.goto(new URL('lab/tcger-ios/',base).href,{waitUntil:'domcontentloaded'});
  const positions=[];
  for(const [name,width,height] of [['cards',402,874],['cards-wide',874,402],['cards-restored',402,874]]){
    await page.setViewportSize({width,height});
    const record=await page.waitForFunction(width=>{
      const search=document.querySelector('#app [aria-label="Search Cards"]')?.getBoundingClientRect();
      const title=document.querySelector('#app [aria-label="Overview"]')?.getBoundingClientRect();
      // The trailing search button moves only once Swift has resized.
      const safe=window.appPathSafeArea;
      if(!search || !title || !safe || Math.abs(search.right+safe.right-width)>25)return false;
      const app=document.querySelector('#app');
      // Probe outside the floating bar at both sides of the safe-area edge.
      // Clipped controls must not remain tappable underneath the indicator.
      const hits=[-1,1].map(dy=>app.contains(document.elementFromPoint(8,innerHeight-safe.bottom+dy)));
      return {x:search.left,y:search.top,overview:title.top,safe,hits,app:[app.clientWidth,app.clientHeight],
        top:window.appPathTabs.safeTop,clock:document.querySelector('.ap-status').getBoundingClientRect().bottom};
    },width).then(handle=>handle.jsonValue());
    if(wk)await page.locator('.ap-tabs .ap-frost[data-source=canvas]').waitFor({timeout:8500});
    console.log(name,JSON.stringify(record));
    metrics.push({name,...record});
    positions.push(record);
    await shot(name);
    // A navigation bar starts 24 pt down on a phone that lies on its side.
    assert.equal(record.top,width>height?24:62);
    assert.equal(record.safe.top,width>height?0:62);
    assert.deepEqual(record.app,[width,height]);
    assert.deepEqual(record.hits,[true,false]);
    assert(record.y>=record.top && record.y>=record.clock);
  }
  const [first,wide,restored]=positions;
  for(const key of ['y','overview']){
    assert.equal(first[key]-wide[key],first.top-wide.top,'Swift top padding did not follow rotation');
    assert.equal(restored[key],first[key]);
  }
  console.log('OK TCGer toolbar and content followed the safe area through rotation');
}
async function checkMapNavigation(){
  await start('settings');
  await check('settings','Settings');
  await page.setViewportSize({width:874,height:402});
  await check('wide','Settings',true);
  await page.setViewportSize({width:402,height:874});
  await check('restored','Settings');
  console.log('OK status area, toolbar and content after rotation');
  await slide(33);
  await check('cancel','Settings');
  await slide(260,'edge');
  await back.waitFor({state:'hidden',timeout:6500 * scale});
  await page.getByTestId('mode-parks').waitFor({timeout:5000 * scale});
  await shot('library');
  console.log('OK cancelled and committed edge pop');
  await start('project-where-is-north-bc');
  await page.getByTestId('story-mode').first().waitFor();
  await page.getByLabel('Close',{exact:true}).first().tap();
  await check('projects','Projects');
  await panel.evaluate(stack=>{
    const watcher = new MutationObserver(()=>{
      if (stack.dataset.sliding!=='true') return;
      const under=stack.querySelector('.pg-page-under');
      const slide=node=>node?.getAnimations().some(a=>
        a.effect.getKeyframes().some(frame=>'transform' in frame));
      window.backMotion={underInert:under?.inert,background:slide(under),
        outgoing:slide(stack.querySelector('.pg-page-front'))};
      watcher.disconnect();
    });
    watcher.observe(stack,{attributes:true,attributeFilter:['data-sliding']});
  });
  await back.tap();
  await back.waitFor({state:'hidden',timeout:6500 * scale});
  const motion=await page.evaluate(()=>window.backMotion);
  assert.deepEqual(motion,{underInert:true,background:true,outgoing:true});
  metrics.push({name:'back-motion',...motion});
  await page.waitForTimeout(850);
  await shot('map');
  assert.equal(await page.locator('[data-ios-page=pushed]').count(),0);
  if(wk)assert.equal(await page.locator('.pg-platter .ap-frost:not([hidden])').first().getAttribute('data-source',{timeout:5500}),'map');
  console.log('OK story, title, leading glass Back, underlying layer');
}
try{
  if(!process.argv.includes('--cards-only'))await checkMapNavigation();
  await checkCardRotation();
  assert.deepEqual(errors,[]);
} catch(error){
  await shot('failed').catch(()=>{});
  console.log(await page.locator('body').innerText().then(t=>t.slice(0,260)).catch(()=>''),errors);
  throw error;
} finally {
  writeFileSync(out+'/navigation.json',JSON.stringify({metrics,errors},null,2));
  await browser.close();
}
