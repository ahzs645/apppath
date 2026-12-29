// A Linux session must already be running with the optional iOS app.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {chromePath} from '../../../src/runtimes/web.js';

const url=new URL(process.argv[2]||'http://127.0.0.1:4852/');
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.protocol,'http:');
const out=process.env.NATIVE_OUT||'dist/portable';
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({
  executablePath:chromePath(),args:['--enable-unsafe-swiftshader'],
  ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})});
const p=await browser.newPage({viewport:{width:1440,height:1060},hasTouch:true});
p.setDefaultTimeout(60000);
const errors=[],actions=[];
p.on('pageerror',e=>errors.push(e.message.slice(0,140)));
p.on('response',r=>{
  if(!r.url().endsWith('/device')||r.request().method()!=='POST')return;
  const {slot,points,open,close,text}=r.request().postDataJSON();
  actions.push([slot,open||points||(close?'close':text?'edit':'unknown'),r.status()]);
});
const pane=i=>p.locator('figure.slot').nth(i);
const label=async(i,text)=>{
  await pane(i).locator('.native-phone[aria-busy=false] img[alt*="'+text+'"]').waitFor();
};
const shot=async name=>{
  await p.waitForTimeout(500);
  await p.screenshot({path:out+'/ios-'+name+'.png'});
};
async function act(i,fn){
  const screen=pane(i).locator('.native-phone[aria-busy=false]');
  const prev=await screen.getAttribute('data-frame');
  await fn(screen);
  await pane(i).locator('.native-phone[aria-busy=false][data-frame]:not([data-frame="'+prev+'"])').waitFor({timeout:33000});
}
async function tap(i,x,y,after){
  await act(i,async screen=>{
    const r=await screen.boundingBox();
    await p.touchscreen.tap(r.x+r.width*x/402,r.y+r.height*y/874);
  });
  if(after)await label(i,after);
}
async function type(i,value){
  const form=pane(i).locator('.device-entry');
  const input=form.locator('input');
  await input.fill(value);
  await act(i,()=>form.getByRole('button',{name:'Insert'}).click());
  assert.equal(await input.inputValue(),'');
}
async function reset(i){
  await pane(i).getByLabel('Restart preview '+(i?'B':'A')).click();
  await pane(i).locator('.native-phone[data-frame="1"][aria-busy=false]').waitFor();
  await label(i,'Favorites Binder');
}
try{
  await p.goto(url.origin+'/AppPath-lab.html?compare=devices',{waitUntil:'domcontentloaded',timeout:120000});
  assert.equal(await p.locator('meta[name=local-isim]').getAttribute('data-ios'),'1');
  const pg=pane(0).frameLocator('iframe');
  await pg.getByLabel(/Explorer\. .*results/).first().waitFor();
  await pg.locator('[data-control=isim][aria-busy=false]').waitFor();
  await label(1,'Dashboard');
  await shot('apps');
  await tap(1,129,820,'Unsorted Library');
  await tap(1,201,820,'Want List');
  await tap(1,270,818,'Tap Shutter');
  await tap(1,345,820,'Accent Color');
  await tap(1,58,820,'Dashboard');
  await tap(1,365,85,'Search All Cards');
  await tap(1,284,185,'Search My Collection');
  await tap(1,172,142);
  await type(1,'Lotus');
  await shot('typing');
  await tap(1,352,762,'Black Lotus');
  await pane(1).locator('.device-entry').waitFor({state:'detached'});
  await shot('search');
  await tap(1,109,252,'Showcase cards and personal favorites');
  await pg.getByRole('tab',{name:'Maps'}).tap();
  await pg.getByTestId('mode-parks').waitFor();
  await label(1,'Favorites Binder');
  await shot('binder');
  console.log('OK independent devices, five iOS tabs, local text input, keyboard return and search result');
  await reset(1);
  await tap(1,129,820,'Unsorted Library');
  await tap(1,43,83);
  await tap(1,124,122,'New Binder');
  await tap(1,126,185);
  await type(1,'Lab picks');
  await tap(1,349,97,'Lab picks');
  await tap(1,59,820,'Dashboard');
  await label(1,'Lab picks');
  await shot('created');
  await reset(1);
  assert.doesNotMatch(await pane(1).locator('.native-phone img').getAttribute('alt'),/Lab picks/);
  console.log('OK local binder, refreshed dashboard and clean restart');
  await p.locator('[data-preset="iosbuilds"]').click();
  await label(0,'Favorites Binder');
  await pane(1).locator('iframe[data-build=running]').waitFor({timeout:105000});
  await shot('pair');
  await tap(0,127,474,'Showcase cards and personal favorites');
  const peer=pane(1).frameLocator('iframe[data-build]').locator('.sc-screen');
  const r=await peer.boundingBox();
  await p.touchscreen.tap(r.x+r.width*122/402,r.y+r.height*481/874);
  await peer.evaluate(el=>new Promise((resolve,reject)=>{
    const start=performance.now();
    const check=()=>{
      if(window.__scHost?.list?.ops?.some(op=>op.lines?.some(l=>l.s==='Black Lotus')))return resolve();
      if(performance.now()-start>20000)return reject(Error('Favorites not open'));
      setTimeout(check,150);
    };
    check();
  }));
  await shot('pair-binders');
  await p.locator('[data-preset="isim"]').click();
  await p.waitForTimeout(900);
  assert(!actions.some(([, , status])=>status>=400));
  assert.deepEqual(errors,[]);
  writeFileSync(out+'/ios-actions.json',JSON.stringify(actions,null,2)+'\n');
  console.log('OK two interactive builds and shared binder route, '+actions.length+' successful actions');
} catch(e){
  await shot('failure').catch(()=>{});
  console.error(errors,actions.slice(-6),await p.locator('.native-phone img').evaluateAll(els=>els.map(el=>el.alt.slice(0,245))));
  throw e;
} finally{
  await browser.close();
}
