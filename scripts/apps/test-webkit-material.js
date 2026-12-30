// Verify WebKit's glass using the map itself as a moving background.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {webkit} from 'playwright-core';
import {observeMaps,settleMaps} from './pgmaps/map-ready.js';

const out=process.env.MATERIAL_OUT||'dist/webkit-material';
mkdirSync(out,{recursive:true});
const url=new URL('lab/pgmaps-uikit/',process.env.PAGES_URL||'http://127.0.0.1:4677/');
const browser=await webkit.launch({executablePath:process.env.WEBKIT_PATH,
  ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'localhost,127.0.0.1'}}:{})});
const page=await browser.newPage({viewport:{width:402,height:874},hasTouch:true});
await observeMaps(page);
// Exercise WebKit's actual renderer with Apple platform values. This
// catches accidental platform restrictions, without claiming hardware QA.
await page.addInitScript(()=>{
  const platform=new URLSearchParams(location.search).get('platform');
  if(!['MacIntel','iPhone'].includes(platform))return;
  Object.defineProperty(navigator,'platform',{value:platform});
  if(platform==='iPhone')Object.defineProperty(navigator,'userAgent',{value:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 '+
    '(KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'});
});
// Playwright cannot emulate Reduce Transparency. Exercise the sampler's
// subscription lifecycle on an idle map without changing the CSS engine.
await page.addInitScript(()=>{
  if(new URLSearchParams(location.search).get('page')!=='explore')return;
  const match=window.matchMedia.bind(window);
  const queries=[];
  let reduced=true;
  window.matchMedia=query=>{
    const media=match(query);
    if(query.includes('prefers-reduced-transparency')){
      Object.defineProperty(media,'matches',{get:()=>reduced});
      queries.push(media);
    }
    return media;
  };
  window.setReducedForTest=value=>{
    reduced=value;
    for(const media of queries)media.dispatchEvent(new Event('change'));
  };
});
const scale=Number(process.env.PGMAPS_TEST_SCALE||1);
assert(scale>=1 && scale<=6);
page.setDefaultTimeout(50000*scale);
const errors=[],results={};
page.on('pageerror',e=>errors.push(e.message));
const wait=ms=>page.waitForTimeout(ms);
const shot=name=>page.screenshot({path:out+'/'+name+'.png'});
const inspect=async name=>{
  await wait(480);
  // Include compositor frames after the detent animation, even on a
  // software renderer. A visible sheet must still have a painted sampler.
  if (name==='medium' || name==='large' || name==='dark') {
    await page.locator('.pg-sheet').evaluate(async el => {
      await Promise.allSettled(el.getAnimations().map(a=>a.finished));
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
  }
  // A theme change replaces the samplers. Read membership and bounds in
  // the same task so the old nodes cannot detach between the two calls.
  const items=await page.evaluate(()=>[...document.querySelectorAll('.ap-frost:not([hidden])')].map(el=>{
    const m=el.parentElement,c=el.firstElementChild;
    const r=m.getBoundingClientRect();
    return [m.dataset.iosMaterial||m.dataset.testid,Math.round(r.x),Math.round(r.y),c.width,c.height];
  }));
  results[name]=items;
  console.log(name,JSON.stringify(items));
  await shot(name);
  return items;
};
const open=async (route,platform)=>{
  const target=new URL('?page='+route,url);
  if(platform)target.searchParams.set('platform',platform);
  await page.goto(target.href,{waitUntil:'domcontentloaded'});
  if(platform)assert.equal(await page.evaluate(()=>navigator.platform),platform);
  await page.getByText(/results ·/).first().waitFor();
  const state=await settleMaps(page,'explore',scale);
  assert(state.maps.some(m=>m.ready&&m.overlays>0),'Missing map data');
};
const drag=async(x,y,dx,dy)=>{
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+dx,y+dy,{steps:10});
  await page.mouse.up();
};
try {
  await open('explore');
  const mapSample=page.locator('.pg-platter .ap-frost[data-source=map]');
  assert.equal(await page.locator('.ap-frost').count(),0);
  await page.evaluate(()=>window.setReducedForTest(false));
  await mapSample.waitFor({timeout:7000*scale});
  const items=await inspect('rest');
  assert(items.some(([kind])=>kind==='bar'));
  assert(items.some(([kind])=>kind==='glass'));
  const selector='.pg-platter .ap-frost canvas';
  const sampled=async()=>page.locator(selector).evaluate(c=>c.toDataURL());
  const before=await sampled();
  await drag(132,366,110,74);
  await settleMaps(page,'explore',scale);
  await inspect('panned');
  assert.notEqual(before,await sampled(),'Map moved but the bar stayed frozen');
  // Unlike the tab bar, the toolbar does not shrink during a pan.
  const toolbar=()=>page.locator('[data-testid=glass] > .ap-frost[data-source=map] canvas')
    .evaluateAll(items=>items.map(c=>c.toDataURL()));
  const previous=await toolbar();
  assert(previous.length>0);
  await page.evaluate(()=>window.setReducedForTest(true));
  assert.equal(await page.locator('.ap-frost').count(),0);
  await drag(242,440,-110,-74);
  await settleMaps(page,'explore',scale);
  await page.evaluate(()=>window.setReducedForTest(false));
  await mapSample.waitFor({timeout:7000*scale});
  const restored=await toolbar();
  assert(restored.length>0);
  assert(!restored.every((image,i)=>image===previous[i]),'Restored glass retained the pre-pan camera');
  await inspect('restored');
  await page.getByTestId('tab-maps').tap();
  await page.getByTestId('current-maps').waitFor();
  await inspect('library');
  await page.locator('.pg-platter .ap-frost[data-source=maps]').waitFor({timeout:5000*scale});
  assert.equal(await page.locator('.ap-frost[data-source=map]:visible').count(),0);
  const library=await sampled();
  await page.mouse.move(153,453);
  await page.mouse.wheel(0,224);
  await wait(800);
  await inspect('library-scroll');
  assert.notEqual(library,await sampled(),'The visible library did not scroll behind the bar');
  await page.getByTestId('tab-saved').tap();
  await page.locator('.pg-platter .ap-frost[data-source=saved]').waitFor({timeout:5000*scale});
  await inspect('saved');
  await page.getByTestId('tab-explore').tap();
  await page.locator('.pg-platter .ap-frost[data-source=map]').waitFor({timeout:5000*scale});
  await inspect('reopened');
  await open('search','iPhone');
  const sheet=page.locator('.pg-sheet[data-ios-material=sheet]');
  await sheet.waitFor();
  const medium=await inspect('medium');
  assert(medium.some(([kind,,,w,h])=>kind==='sheet'&&w===386&&h===455));
  const handle=await page.locator('.pg-handle').boundingBox();
  await drag(handle.x+handle.width/2,handle.y+handle.height/2,0,-312);
  await page.locator('[data-detent=large]').waitFor();
  const large=await inspect('large');
  assert(large.some(([kind,,,,h])=>kind==='sheet'&&h>800));
  await page.emulateMedia({colorScheme:'dark'});
  await page.locator('html[data-appearance=dark] .pg-sheet .ap-frost[data-source=map]').waitFor();
  await settleMaps(page,'explore',scale);
  const dark=await inspect('dark');
  assert(dark.some(([kind])=>kind==='sheet'));
  await page.emulateMedia({colorScheme:'light'});
  await open('explore','MacIntel');
  await page.evaluate(()=>window.setReducedForTest(false));
  await mapSample.waitFor({timeout:7000*scale});
  const desktop=await inspect('desktop');
  assert(desktop.some(([kind])=>kind==='bar'));
  assert(desktop.some(([kind])=>kind==='glass'));
  console.log('OK sampled WebKit surfaces with iPhone and MacIntel navigator values');
  assert.deepEqual(errors,[]);
  console.log('OK map glass, live panning, removal, sheet resizing and dark mode');
} catch(e) {
  console.error(errors);
  await shot('failure').catch(()=>{});
  throw e;
} finally {
  writeFileSync(out+'/measurements.json',JSON.stringify({results,errors},null,2));
  await browser.close();
}
