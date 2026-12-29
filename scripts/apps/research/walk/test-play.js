// Check the timer against real apps. It should wait for Swift, skip manual
// entries and pause when the person using the phone takes over.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium,webkit} from 'playwright-core';
import {chromePath} from '../../../../src/runtimes/web.js';
const opts=process.argv.slice(2);
const wk=opts.includes('--webkit'),maps=opts.includes('--maps'),swift=opts.includes('--swift');
const origin=process.env.PREVIEW_URL||'http://127.0.0.1:4832/';
assert(['127.0.0.1','localhost','[::1]'].includes(new URL(origin).hostname));
const out=process.env.PLAY_OUT||'dist/new/walk/'+(wk?'wk-':'')+'playback';
mkdirSync(out,{recursive:true});
const browser=await (wk?webkit:chromium).launch({
 ...(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--mute-audio','--enable-unsafe-swiftshader']}),
 ...(maps&&process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'localhost,127.0.0.1'}}:{})
});
const page=await browser.newPage({viewport:{width:1310,height:955},hasTouch:true,permissions:[]});
const log={events:[],errors:[],blocked:[],engine:wk?'WebKit':'Chromium'};
page.setDefaultTimeout(220000);
const $=s=>page.locator(s);
const playing=()=>$('#play').getAttribute('aria-pressed');
const id=()=>$('.entry[aria-current]').getAttribute('data-id');
const state=async wanted=>{
 await page.waitForFunction(wanted=>location.hash==='#live='+wanted&&
   ['manual','ready'].includes(document.querySelector('#mount').dataset.state),wanted);
 const data=await page.evaluate(()=>({id:location.hash.slice(6),ready:document.querySelector('#mount').dataset.state,
   note:document.querySelector('#live-note').textContent,visible:!!document.querySelector('#mount iframe')?.getClientRects().length,
   playing:document.querySelector('#play').getAttribute('aria-pressed'),at:Math.round(performance.now())}));
 log.events.push(data);
 console.log(data.id,data.ready,data.at);
 assert.equal(data.ready,'ready',data.note);
 assert(data.visible);
};
const shot=key=>page.screenshot({path:out+'/'+key+'.png',scale:'css',timeout:20000});
page.on('pageerror',error=>log.errors.push(error.message.slice(0,180)));
page.on('console',message=>{if(message.type()==='error')console.log(message.text().slice(0,100))});
await page.route('**/*',route=>{
 const request=route.request(),url=request.url();
 if(url.startsWith(origin)||/^(blob:|data:)/.test(url))return route.continue();
 if(maps&&url.startsWith('https:')&&request.method()==='GET'&&!url.includes('.mzstatic.com/'))return route.continue();
 log.blocked.push(new URL(url).hostname);
 return route.abort();
});
try{
 await page.goto(origin+'AppPath-Views.html#uikit-home',{waitUntil:'domcontentloaded'});
 await $('#apps [data-app=TCGer]').click();
 await $('#build').selectOption('uikit');
 await $('#access').selectOption('steps');
 assert.equal(await $('.entry').count(),2);
 await $('#live').click();
 assert(await $('#play').isDisabled());
 await $('#capture').click();
 await $('#access').selectOption('direct');
 assert.equal(await $('.entry').count(),80);
 await $('.entry[data-id="uikit-home"]').click();
 await $('#speed').selectOption('5000');
 await $('#live').click();
 await $('#play').click();
 await state('uikit-home');
 assert.equal(await playing(),'true');
 await state('uikit-recent');
 assert.equal(await playing(),'true');
 assert(log.events.at(-1).at-log.events[0].at>=4850);
 await $('#speed').selectOption('10000');
 const display=page.frameLocator('#mount iframe').frameLocator('#right .surface iframe');
 const rect=await display.locator('body').boundingBox();
 await page.touchscreen.tap(rect.x+rect.width*.4,rect.y+rect.height*.5);
 await page.waitForFunction(()=>document.querySelector('#play').getAttribute('aria-pressed')==='false',null,{timeout:4900});
 assert.equal(await id(),'uikit-recent');
 await shot('paused');
 await $('#access').selectOption('');
 await $('.entry[data-id="uikit-keyboard-accents"]').click();
 await $('#play').click();
 await state('uikit-search-game');
 await $('#play').click();
 assert.equal(await playing(),'false');
 await $('#capture').click();
 await $('#apps [data-app=Samples]').click();
 await $('#speed').selectOption('1500');
 await $('#live').click();
 await $('#play').click();
 await state('sample-groceries');
 await state('sample-chats');
 assert.equal(await playing(),'false');
 await shot('end');

 if(maps){
   await $('#capture').click();
   await $('#apps [data-app=PGMaps]').click();
   await $('#access').selectOption('direct');
   await $('#live').click();
   await $('#play').click();
   await state('explore');
   await state('maps');
   await $('#play').click();
   await shot('pgmaps');
   for(const key of ['store-parks','project-example-prague--chapter-4','extra-map-scale']){
     const entry=$('.entry[data-id="'+key+'"]');
     if(!await entry.count())continue;
     await entry.click();
     await state(key);
   }
 }
 if(swift){
   await $('#capture').click();
   await $('#apps [data-app=TCGer]').click();
   await $('#group').selectOption('App Store comparison');
   await $('#live').click();
   const ids=await $('.entry').evaluateAll(entries=>entries.map(e=>e.dataset.id));
   await $('#play').click();
   await state(ids[0]);
   await state(ids[1]);
   await $('#play').click();
   await shot('release');
   await $('#capture').click();
   await $('#clear').click();
   await $('.entry[data-id="project-dashboard"]').click();
   await $('#live').click();
   await state('project-dashboard');
   await shot('project');
 }
 assert.deepEqual(log.errors,[]);
 assert.deepEqual(log.blocked,[]);
 console.log('Live playback passed');
}catch(error){
 await shot('failed').catch(()=>{});
 const frames=await Promise.all(page.frames().map(f=>f.evaluate(()=>[location.pathname.slice(0,40),
  document.documentElement.dataset.jump,document.getElementById('app')?.childElementCount,
  document.getElementById('mobile')?.childElementCount,document.body.innerText.slice(0,110)]).catch(()=>null)));
 console.log(frames);
 throw error;
}finally{
 writeFileSync(out+'/summary.json',JSON.stringify(log,null,2)+'\n');
 await browser.close();
}
