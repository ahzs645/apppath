// Exercise links as they are opened by a reviewer, including a change of
// fragment on the same page. Observe the phone, not just the selected row.
import {chromium,webkit} from 'playwright-core';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromePath} from '../../../../src/runtimes/web.js';
const wk=process.argv.includes('--webkit'),maps=process.argv.includes('--maps');
const origin=new URL(process.env.PREVIEW_URL||'http://127.0.0.1:4832/');
assert(['127.0.0.1','localhost','[::1]'].includes(origin.hostname));
const url=new URL('AppPath-Views.html',origin).href;
const out=process.env.WALK_TEST_OUT||'dist/new/walk/live-links-'+(wk?'wk':'ch');
mkdirSync(out,{recursive:true,mode:0o700});
const browser=await (wk?webkit:chromium).launch({
 ...(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader']}),
 ...(maps&&process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{}),
});
const page=await browser.newPage({viewport:{width:1320,height:963},hasTouch:true,permissions:[]});
page.setDefaultTimeout(310000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,150)));
await page.route('**/*',route=>{
 const req=route.request(),target=req.url();
 if(target.startsWith(origin.href)||/^(data:|blob:)/.test(target))return route.continue();
 if(maps&&target.startsWith('https:')&&['GET','OPTIONS','HEAD'].includes(req.method())
    &&!req.isNavigationRequest()&&req.resourceType()!=='media')return route.continue();
 errors.push(new URL(target).hostname);
 return route.abort();
});
const $=selector=>page.locator(selector);
const follow=id=>page.goto(url+'#'+id,{waitUntil:'domcontentloaded'});
const shot=id=>page.screenshot({path:out+'/'+id+'.png',timeout:85000});
const live=async id=>{
 await page.waitForFunction(id=>location.hash==='#live='+id&&
   document.querySelector('#mount iframe')?.dataset.key===id&&
   ['ready','manual'].includes(document.querySelector('#mount').dataset.state),id);
 assert.equal(await $('#mount').getAttribute('data-state'),'ready',await $('#live-note').innerText());
 assert.equal(await $('#live').getAttribute('aria-pressed'),'true');
 assert.equal(await $('#play').getAttribute('aria-pressed'),'false');
 assert.equal(await $('#entries [aria-current]').getAttribute('data-id'),id);
 assert.equal(await $('#mount iframe').count(),1);
 console.log('Live',id);
};
const capture=async id=>{
 await page.waitForFunction(id=>document.querySelector('#entries [aria-current]')?.dataset.id===id&&
   document.querySelector('#screen')?.naturalWidth>250&&
   document.querySelector('#capture')?.getAttribute('aria-pressed')==='true',id);
 assert.equal(await $('#mount iframe').count(),0);
};
try{
 await follow('live=uikit-search-card');
 await live('uikit-search-card');
 assert.equal(await $('#build').inputValue(),'uikit');
 const phone=page.frameLocator('#mount iframe').frameLocator('#right .surface iframe');
 const field=phone.locator('input[aria-label="Search cards or binders"]');
 assert((await field.inputValue()).length>0);
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('walk-v1-history')).capture),[]);
 await shot('search');
 await follow('uikit-search-card');
 await capture('uikit-search-card');
 await follow('route=uikit-search-card');
 await page.waitForFunction(()=>document.querySelector('#trace').textContent==='Exit route');
 await follow('live=uikit-home');
 await live('uikit-home');
 assert.equal(await phone.locator('.ap-tabs [aria-selected=true]').getAttribute('aria-label'),'Home');
 await $('#capture').click();
 await capture('uikit-home');
 assert.equal(new URL(page.url()).hash,'#uikit-home');
 const isolated=await page.evaluate(()=>JSON.parse(document.querySelector('#manifest').textContent)
   .rows.find(row=>row.captureOnly)?.id);
 if(isolated){
   await follow('live='+isolated);
   await capture(isolated);
   assert(await $('#live').isDisabled());
 }
 await follow('live=missing-unlisted-view');
 await capture('explore');
 if(maps){
   const id='project-example-sidecar-slideshow--chapter-1';
   await follow('live='+id);
   await live(id);
   const list=await $('.entry').evaluateAll(items=>items.map(item=>item.dataset.id));
   assert(list.length>2&&list.every(key=>key.startsWith('project-example-sidecar-slideshow')));
   const reader=page.frameLocator('#mount iframe').frameLocator('#left .surface iframe');
   assert.equal(await reader.locator('html').getAttribute('data-chapter'),'1');
   // PGMaps mounts the Maps and Saved pages in an idle callback. They
   // must not override the status style of the active dark story.
   await reader.locator('[aria-hidden=true] [data-ios-status=auto]').first().waitFor({state:'attached'});
   assert.equal(await reader.locator('html').getAttribute('data-status-style'),'light');
   assert.equal(await reader.locator('.ap-clock').evaluate(n=>getComputedStyle(n).color),'rgb(255, 255, 255)');
   assert.equal(await reader.locator('.ap-home').evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(255, 255, 255)');
   await shot('story');
 }
 assert.deepEqual(errors,[]);
 console.log('Live, capture, route and invalid links passed');
}catch(error){
 console.log(new URL(page.url()).hash,errors);
 await shot('failed').catch(()=>{});
 throw error;
}finally{await browser.close()}
