// Verify the comparison shell in addition to the two app test suites.
// Exercise Apple image failure and retry without disabling the live side.
import {chromium,webkit} from 'playwright-core';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromePath} from '../../../../src/runtimes/web.js';

const wk=process.argv.includes('--webkit');
const out=process.env.STORE_OUT || 'dist/new/store/'+(wk?'wk-':'')+'navigation';
const origin=process.env.PREVIEW_URL || 'http://127.0.0.1:4832/';
mkdirSync(out,{recursive:true});
const browser=await (wk?webkit:chromium).launch({
  ...(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader']}),
  ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})});
const p=await browser.newPage({viewport:{width:1240,height:1160},hasTouch:true});
p.setDefaultTimeout(46000);
const fatal=[],requests=[],report=[];
p.on('pageerror',e=>fatal.push(e.message.slice(0,180)));
const live=p.frameLocator('#right iframe');
const left=p.frameLocator('#left iframe');
const wait=ms=>p.waitForTimeout(ms);
const tap=async selector=>{await p.locator(selector).tap();await wait(180)};
const snap=async name=>p.screenshot({path:out+'/'+name+'.png'});
const param=name=>new URL(p.url()).searchParams.get(name);
const coords=async(slot='#right')=>p.locator(slot+' .surface').boundingBox();
async function ready(view){
  await live.locator('html[data-store-view=store-'+view+'][data-app-font=sf-pro]').waitFor({state:'attached'});
  await live.locator('canvas[data-uikit=UILabel]').first().waitFor();
}
async function release(text){
  await p.locator('#right iframe[data-build=running]').waitFor({state:'attached',timeout:90000});
  const frame=await (await p.locator('#right iframe').elementHandle()).contentFrame();
  await frame.waitForFunction(t=>window.__scHost?.list?.ops.some(o=>o.lines?.some(l=>l.s===t)),text,{timeout:35000});
  assert.equal(await frame.locator('html').getAttribute('data-app-font'),'sf-pro');
}
async function phoneTap(x,y){
  // Playwright reports the unscaled size inside a transformed iframe.
  const r=await coords();
  const tx=r.x+r.width*x/440,ty=r.y+r.height*y/956;
  assert(ty>=0&&ty<p.viewportSize().height&&tx>=0&&tx<p.viewportSize().width);
  await p.touchscreen.tap(tx,ty);
  await wait(450);
}
async function fit(w,h){
  await p.setViewportSize({width:w,height:h});
  await wait(275);
  const status=await p.evaluate(()=>{
    const selected=document.documentElement.dataset.phone;
    const phone=document.querySelector('#'+selected+' .surface');
    const box=phone.getBoundingClientRect();
    const controls=[...document.querySelectorAll('.bar button,.tools select,.tools button,.phone-choice button')];
    return {
      selected,left:box.x,right:box.right,height:box.height,
      document:document.documentElement.scrollWidth,
      clippedTitles:[...document.querySelectorAll('#store-page')].filter(el=>el.offsetWidth).flatMap(el=>{
        const ctx=document.createElement('canvas').getContext('2d'),s=getComputedStyle(el);
        ctx.font=s.fontWeight+' '+s.fontSize+' '+s.fontFamily;
        const available=el.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight);
        return [...el.options].filter(o=>ctx.measureText(o.text).width>available).map(o=>o.text);
      }),
      clipped:controls.filter(el=>el.offsetWidth>0 && (el.getBoundingClientRect().right>innerWidth+1||el.getBoundingClientRect().left<0)).map(el=>el.id||el.innerText)
    };
  });
  report.push({w,h,...status});
  assert(status.document<=w+1 && status.left>=-1 && status.right<=w+1,JSON.stringify(status));
  assert.deepEqual(status.clipped,[]);
  assert.deepEqual(status.clippedTitles,[]);
}
function ok(s){console.log('OK',s)}
try{
  let refuse=true;
  await p.route(/https:\/\/[^/]+\.mzstatic\.com\//,route=>{
    const referer=route.request().headers().referer;
    requests.push({blocked:refuse,referer});
    return refuse?route.abort('internetdisconnected'):route.continue();
  });
  await p.goto(origin);
  assert.equal(await p.locator('#build').inputValue(),'uikit');
  await left.getByTestId('current-explore').waitFor();
  await live.locator('[aria-label*="First editions"]').first().waitFor({state:'attached'});
  await p.locator('#map-credit').getByText(/OpenStreetMap/).first().waitFor();
  assert.equal(await p.locator('#store-source').isVisible(),false);
  assert.equal(requests.length,0);
  ok('UIKitWeb by default, map credits and no Apple request in Apps');
  await tap('[data-show=store]');
  await p.locator('#store-page').selectOption('parks');
  await ready('parks');
  await live.getByText('Cottonwood Island Park',{exact:true}).first().waitFor();
  await p.locator('#left .action').waitFor();
  assert.equal(await p.locator('#left figcaption span').textContent(),'Offline');
  await snap('offline');
  await tap('button[data-layout=swipe]');
  await p.locator('#retry-reference').waitFor();
  assert(!await p.locator('#wipe').isVisible());
  await tap('#retry-reference');
  await p.locator('#retry-reference').waitFor();
  await snap('offline-overlay');
  refuse=false;
  await tap('#retry-reference');
  await p.waitForFunction(()=>document.querySelector('#left img')?.naturalWidth===1320);
  await p.locator('#wipe').waitFor();
  await tap('button[data-layout=pair]');
  await p.locator('#map-credit').getByText(/OpenStreetMap/).first().waitFor();
  assert.equal(param('view'),'parks');
  assert.equal(await p.locator('select#store-page option').count(),10);
  assert.equal(await p.locator('#store-source').getAttribute('href').then(x=>x.endsWith('6846574919')),true);
  ok('offline reference, live PGMaps, retry and 10 destinations');
  for(const [w,h] of [[930,1024],[811,968],[810,940],[430,932],[390,844],[320,640]]){
    await fit(w,h);
    if(w===390||w===320||w===811)await snap('pair-'+w);
  }
  await tap('button[data-phone=left]');
  assert.equal(param('phone'),'left');
  await tap('button[data-phone=right]');
  await tap('button[data-layout=swipe]');
  assert.equal(param('layout'),'overlay');
  await fit(320,680);
  await p.locator('#wipe').press('Home');
  assert.equal(await p.locator('#wipe').inputValue(),'0');
  await snap('overlay-320');
  await tap('#right .expand');
  assert.equal(param('focus'),'1');
  assert(await p.locator('#map-credit').isVisible());
  await p.locator('#wipe').press('End');
  assert.equal(await p.locator('#wipe').inputValue(),'100');
  await p.keyboard.press('Escape');
  assert.equal(param('focus'),null);
  await tap('button[data-layout=pair]');
  await tap('#right .expand');
  await tap('#switch');
  assert.equal(param('phone'),'left');
  await tap('#exit');
  await tap('button[data-phone=right]');
  ok('six widths, switching, expanded credits, keyboard and overlay endpoints');
  await fit(1240,1160);
  await p.locator('#store-page').selectOption('tcger-binder');
  await release('Black Lotus');
  assert.equal(await p.locator('#map-credit').isVisible(),false);
  assert.equal(await p.locator('#type').isVisible(),false);
  await tap('button[data-layout=swipe]');
  await p.locator('#wipe').press('Home');
  await phoneTap(52,104);
  await p.waitForFunction(()=>document.querySelector('#right iframe')?.dataset.build==='running');
  await phoneTap(146,905);
  await release('Last Opened');
  const state=await live.locator('html').evaluate(root=>root.ownerDocument.defaultView.__scHost.list.ops.some(o=>o.lines?.some(l=>l.s==='Black Lotus')));
  assert(!state,'Overlay should not block the Swift sheet dismissal');
  await tap('#reset');
  await release('Black Lotus');
  const a=await coords('#left'),b=await coords();
  for(const k of ['x','y','width','height'])assert(Math.abs(a[k]-b[k])<=.2);
  await p.locator('#wipe').evaluate(el=>{el.value=46;el.dispatchEvent(new Event('input',{bubbles:true}))});
  await snap('binder-overlay');
  ok('overlay geometry, Swift tap routing and restart');
  await fit(390,844);
  await p.goto(origin+'?tcger=release&focus=1');
  await release('Dashboard');
  assert.equal(await p.locator('#build').inputValue(),'release');
  assert.equal(await p.locator('#active-name').textContent(),'TCGer');
  await phoneTap(147,907);
  await release('Last Opened');
  await snap('release-mobile');
  await tap('#exit');
  await p.locator('#build').selectOption('uikit');
  await live.locator('[aria-label*="First editions"]').first().waitFor({state:'attached'});
  assert.equal(param('tcger'),'uikit');
  await tap('button[data-phone=left]');
  await left.getByTestId('current-explore').waitFor();
  assert.equal(await p.locator('#store-source').isVisible(),false);
  await snap('return-to-apps');
  assert(requests.every(r=>!r.referer));
  assert.deepEqual(fatal,[]);
  ok('release deep link, Swift touch navigation, UIKitWeb return and no referring URL');
}catch(e){
  await snap('failure').catch(()=>{});
  console.error(p.url(),fatal);
  throw e;
}finally{
  writeFileSync(out+'/navigation.json',JSON.stringify({report,requests,fatal},null,2));
  await browser.close();
}
