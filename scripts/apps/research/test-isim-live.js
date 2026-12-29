// Run against the optional Linux launcher. Never issue commands to a remote host.
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {chromePath} from '../../../src/runtimes/web.js';

const origin=new URL(process.argv[2]||'http://127.0.0.1:4852');
assert.equal(origin.protocol,'http:');
assert.equal(origin.hostname,'127.0.0.1');
const out=process.env.NATIVE_OUT||'dist/portable';
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:chromePath()});
const p=await browser.newPage({viewport:{width:1440,height:1030},hasTouch:true});
const errors=[];
const shots=[];
p.setDefaultTimeout(58000);
p.on('pageerror',e=>errors.push(e.message.slice(0,140)));
p.on('response',r=>{if(r.url().endsWith('/device'))shots.push(r.status())});
const pane=i=>p.locator('figure.slot').nth(i);
const screen=i=>pane(i).locator('.native-phone');
const labels=i=>screen(i).locator('img').getAttribute('alt');
const check=async(i,contains)=>p.waitForFunction(([i,target])=>{
  const root=document.querySelectorAll('figure.slot')[i].querySelector('.native-phone');
  return root?.getAttribute('aria-busy')==='false' && root.querySelector('img')?.alt.includes(target);
},[i,contains]);
const act=async(i,fn)=>{
  const prev=await screen(i).getAttribute('data-frame');
  await fn();
  await p.waitForFunction(([i,prev])=>{
    const node=document.querySelectorAll('figure.slot')[i].querySelector('.native-phone');
    return node?.dataset.frame && node.dataset.frame!==prev && node.getAttribute('aria-busy')==='false';
  },[i,prev]);
};
const tap=async(i,x,y)=>act(i,async()=>{
  const r=await screen(i).boundingBox();
  await p.touchscreen.tap(r.x+r.width*x/402,r.y+r.height*y/874);
});
const key=async(i,name)=>act(i,()=>screen(i).getByRole('button',{name,exact:true}).first().press('Enter'));
const save=async(name)=>p.screenshot({path:out+'/'+name+'.png'});
try{
  const route=origin.origin+'/device';
  const bad=await p.request.post(route,{data:{slot:0,open:'tabs'}});
  assert.equal(bad.status(),403);
  const other=await p.request.get(origin.origin+'/package.json');
  assert.equal(other.status(),404);
  await p.goto(origin.origin+'/AppPath-lab.html?compare=native',{timeout:120000,waitUntil:'domcontentloaded'});
  const denied=await p.evaluate(async()=>{
    const results=[];
    for(const msg of [{slot:2,open:'cards'},{slot:0,open:'../../x'},{slot:1,session:'none',points:['0;quit',0]}]){
      const r=await fetch('/device',{method:'POST',headers:{'Content-Type':'application/json',
        'X-AppPath':document.querySelector('meta[name=local-isim]').content},body:JSON.stringify(msg)});
      results.push(r.status);
    }
    return results;
  });
  assert.deepEqual(denied,[400,400,400]);
  await Promise.all([check(0,'$129.00'),check(1,'Explore')]);
  const delayed=await p.evaluate(async()=>{
    const send=()=>fetch('/device',{method:'POST',headers:{'Content-Type':'application/json',
      'X-AppPath':document.querySelector('meta[name=local-isim]').content},
      body:JSON.stringify({slot:0,session:'a'.repeat(24),close:true})});
    return [(await send()).status,(await send()).status];
  });
  assert.deepEqual(delayed,[200,200]);
  console.log('OK local-only connection, restricted requests and independent launch');
  await save('devices');
  await tap(0,116,523);
  await check(0,'Sunburst');
  await key(0,'+');
  await check(0,'$14.00 · − · 3');
  await tap(1,148,816);
  await check(1,'Maps');
  await key(1,'Saved');
  await check(1,'Saved');
  await key(1,'Field');
  await check(1,'Field');
  await key(0,'‹ Back');
  await check(0,'$143.00');
  await check(0,'13');
  await save('devices-edit');
  await key(1,'Explore');
  await check(1,'Explore');
  await key(0,'Collections');
  await key(0,'Trade binder');
  await check(0,'Twilight');
  await save('devices-trade');
  await key(0,'‹ Back');
  await key(0,'Settings');
  await key(0,'Show pricing, on');
  await key(0,'Home');
  await check(0,'TOTAL COPIES');
  assert.doesNotMatch(await labels(0),/\$/);
  console.log('OK Sunburst, correct total, trade binder, pricing switch and 4 tab callbacks');
  await pane(1).locator('.route').selectOption('test');
  await check(1,'$42');
  await key(1,'Add copy');
  await check(1,'$84');
  await key(1,'Save stop');
  await check(1,'180053 saved');
  await p.setViewportSize({width:375,height:820});
  await p.locator('#phones button').nth(1).click();
  await save('devices-phone');
  await tap(1,201,562);
  assert.doesNotMatch(await labels(1),/180053 saved/);
  await key(1,'Remove');
  await check(1,'$42');
  await p.locator('#phones button').first().click();
  await pane(0).getByLabel('Restart preview A').click();
  await check(0,'$129.00');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),375);
  await p.locator('[data-preset="isim"]').click();
  await p.waitForTimeout(850);
  assert(!shots.some(x=>x>=500),shots.join(','));
  assert.deepEqual(errors,[]);
  console.log('OK mobile, keyboard, touch, undo and restart. Simulator frames:',shots.filter(x=>x===200).length);
}catch(e){
  await save('devices-failed').catch(()=>{});
  console.error(errors,shots.slice(-12));
  throw e;
}finally{await browser.close()}
