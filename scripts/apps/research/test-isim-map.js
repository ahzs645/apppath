// Verify that real UITabBar selections change actual PGMaps content.
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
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
const p=await browser.newPage({viewport:{width:1510,height:1100},hasTouch:true});
p.setDefaultTimeout(62000);
const errors=[],requests=[];
p.on('pageerror',e=>errors.push(e.message.slice(0,119)));
p.on('response',res=>{
  if(res.url().endsWith('/device') && res.request().method()==='POST'){
    const msg=res.request().postDataJSON();
    if(msg.slot===0 && msg.points)requests.push([msg.points,res.status()]);
  }
});
const map=p.locator('.slot').first().frameLocator('iframe');
const tc=p.locator('.slot').last();
const shot=name=>p.screenshot({path:out+'/hybrid-'+name+'.png'});
const tab=name=>map.getByRole('tab',{name,exact:true});
async function assertState(title,n){
  const el=map.getByTestId('current-'+title.toLowerCase());
  await el.waitFor();
  const control=map.locator('[data-control=isim][aria-busy=false]');
  await control.waitFor();
  assert.equal(await control.getAttribute('data-observed'),title);
  assert.equal(await control.getAttribute('data-frame'),String(n));
  const image=control.locator('.device-crop');
  const [w,h]=await image.evaluate(async node=>{await node.decode();return [node.naturalWidth,node.naturalHeight]});
  assert.deepEqual([w,h],[804,1748]);
  await p.waitForTimeout(350);
  console.log('OK',title,'isim frame',n);
}
try{
  await p.goto(url.origin+'/AppPath-lab.html?compare=hybrid',{waitUntil:'domcontentloaded',timeout:120000});
  await assertState('Explore',1);
  await map.getByLabel(/Explorer\. .*results/).first().waitFor();
  await tc.locator('img[alt*="$129.00"]').waitFor();
  await p.waitForTimeout(2300);
  await shot('explore');
  await tab('Maps').tap();
  await assertState('Maps',2);
  await map.getByTestId('mode-parks').waitFor();
  await shot('maps');
  await tab('Maps').press('ArrowRight');
  await assertState('Saved',3);
  await map.getByText('Offline maps, schedules and data',{exact:false}).first().waitFor();
  await shot('saved');
  await tab('Field').click();
  await assertState('Field',4);
  await map.getByTestId('place-on-map').waitFor();
  await shot('field');
  await tab('Field').press('Home');
  await assertState('Explore',5);
  await map.getByLabel(/Explorer\. .*results/).first().waitFor();
  assert.equal(requests.length,4);
  assert(requests.every(([,status])=>status===200));
  assert.deepEqual(requests.map(([point])=>point[0]),[157,245,333,69]);
  await tc.getByRole('button',{name:'First editions',exact:true}).press('Enter');
  await tc.locator('img[alt*=Sunburst]').waitFor();
  await tc.getByRole('button',{name:'+',exact:true}).first().press('Enter');
  await tc.locator('img[alt*="$14.00 · − · 3"]').waitFor();
  await tc.getByRole('button',{name:'‹ Back'}).press('Enter');
  await tc.locator('img[alt*="$143.00"]').waitFor();
  await shot('edited');
  await tab('Field').tap();
  await assertState('Field',6);
  await map.getByTestId('place-on-map').click();
  const canvas=map.locator('canvas.maplibregl-canvas').first();
  const box=await canvas.boundingBox();
  await p.touchscreen.tap(box.x+box.width*.5,box.y+box.height*.44);
  await map.getByTestId('field-title').waitFor();
  await shot('point');
  await p.locator('[data-preset="isim"]').click();
  await p.waitForTimeout(650);
  assert.deepEqual(errors,[]);
  console.log('OK map callback, actual catalogue, field point and independent binder edit');
}catch(e){
  console.error(errors,requests.slice(-8));
  await shot('failed').catch(()=>{});
  throw e;
}finally{await browser.close()}
