import inventory from '../../pgmaps/inventory.cjs';
import {chromium,webkit} from 'playwright-core';
import {createServer} from 'node:http';
import {createReadStream,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromePath} from '../../../../src/runtimes/web.js';
import {tapSwift} from '../../test-binder.js';
import {pathToFileURL} from 'node:url';
import {observeMaps,waitForMap} from '../../pgmaps/map-ready.js';
import privateFiles from '../private-files.cjs';

const file=process.env.COMPARE_FILE||'dist/AppPath-Glass.html';
const opaque=process.argv.includes('--opaque');
const disk=process.argv.includes('--disk');
const fast=process.argv.includes('--quick');
const typefaces=process.argv.includes('--typefaces');
const useWebKit=process.argv.includes('--webkit');
const out=process.env.COMPARE_OUT || 'dist/new/reference/'+(useWebKit?'webkit-':'')+(opaque?'offline':'compare');
mkdirSync(out,{recursive:true});
const server=createServer((req,res)=>{
  if(req.url.split('?')[0]!=='/'){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
  createReadStream(file).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await (useWebKit?webkit:chromium).launch({
  ...(useWebKit?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader']}),
  ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})});
const origin=process.env.PREVIEW_URL?new URL(process.env.PREVIEW_URL).origin:'http://127.0.0.1:'+server.address().port;
const p=await browser.newPage({viewport:{width:1240,height:1130},deviceScaleFactor:2,hasTouch:true});
await observeMaps(p,true);
p.setDefaultTimeout(30000);
const errors=[],remote=[];
let apps=false;
p.on('pageerror',error=>{errors.push(error.message.slice(0,145));console.log(error.stack?.slice(0,280))});
p.on('console',line=>{if(line.type()==='error')console.log('Browser',line.text().slice(0,195))});
p.on('request',r=>{if(!apps && /^https?:/.test(r.url())&&!r.url().startsWith(origin))remote.push(r.resourceType())});
const side=i=>p.frameLocator('#'+i+' iframe');
const live=side('right');
const stage=()=>p.locator('#right iframe');
const wait=ms=>p.waitForTimeout(ms);
const shot=async name=>{await wait(500);await p.screenshot({path:out+'/'+name+'.png',scale:'css'});};
const screen=async name=>{
  await wait(550);
  const rect=await stage().boundingBox();
  assert.equal(rect.width,402);
  assert.equal(rect.height,874);
  await p.screenshot({path:out+'/'+name+'-live.png',clip:{...rect,x:Math.round(rect.x),y:Math.round(rect.y)}});
  await shot(name);
};
const open=async name=>p.locator('[data-show="'+name+'"]').click();
const key=(k,frame=live)=>frame.locator('button[data-key="'+k+'"]').tap();
const keys=async (...values)=>{for(const value of values)await key(value)};
const action=name=>live.getByRole('button',{name,exact:true});
const tab=name=>live.getByRole('tab',{name,exact:true});
const tap=async locator=>{await locator.tap();await wait(150)};
const keyboard=live.locator('.ap-keyboard');
const field=live.locator('.grocery-entry input');
const viewport=async(w,h)=>{
  await p.setViewportSize({width:w,height:h});
  await p.waitForFunction(([w,h])=>{
    const root=document.documentElement;
    const split=root.dataset.layout==='pair';
    return innerWidth===w && innerHeight===h && root.scrollWidth<=w+1 &&
      document.querySelector('.phone-choice').hidden===(!split||w>810||root.dataset.expanded==='true');
  },[w,h],{timeout:7000});
  await width();
};
const width=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
async function rendered(name){
  await live.getByTestId(name).first().waitFor({state:'attached',timeout:28000});
  await live.locator('canvas[data-uikit=UILabel]').first().waitFor();
  await wait(340);
  const metrics=await live.locator('html').evaluate(doc=>({
    ...doc.dataset,
    labels:doc.querySelectorAll('canvas[data-uikit=UILabel]').length,
    buttons:doc.querySelectorAll('canvas[data-uikit=UIButton]').length,
    fonts:[...doc.ownerDocument.fonts].filter(f=>f.status==='loaded').map(f=>f.family),
    imageElements:doc.querySelectorAll('img').length,
    elements:[...doc.querySelectorAll('[data-testid]')].slice(0,12).map(n=>{
      const r=n.getBoundingClientRect();
      return [n.dataset.testid,r.x,r.y,r.width,r.height];
    }),
  }));
  console.log('render',name,metrics.appFont,metrics.labels,'UILabels',metrics.buttons,'UIButtons');
  assert.equal(metrics.appFont,'sf-pro');
  assert(metrics.labels>4&&metrics.buttons>1);
  assert.equal(metrics.imageElements,0);
  writeFileSync(out+'/'+name+'.json',JSON.stringify(metrics,null,2));
}
// Substitute one font at a time in the test page. The regular review
// bundle contains the selected typeface and the boot fallback only.
async function compareTypefaces(){
  const directory=(process.env.TRIAL_DIR||'dist/new')+'/reference';
  for(const face of ['variant','boot','fallback']){
    const target=out+'/'+face;
    mkdirSync(target,{recursive:true});
    const bytes=face==='fallback' ? null : privateFiles.reference(directory,face+'.woff2').toString('base64');
    await p.evaluate(b64=>{
      window.originalAsset??=window.asset;
      const primary=b64 && Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
      window.asset=key=>primary&&key==='graded'?Promise.resolve(primary):window.originalAsset(key);
    },bytes);
    for(const scene of ['groceries','chats']){
      if(scene==='groceries' && face==='fallback')await p.locator('#type').selectOption('fallback');
      await open(scene);
      await live.getByTestId(scene==='groceries'?'heading':'chat-heading').waitFor({state:'attached'});
      await live.locator('canvas[data-uikit=UILabel]').first().waitFor();
      const renderedFace=await live.locator('html').getAttribute('data-app-font');
      assert.equal(renderedFace,face==='fallback'?'inter':'sf-pro');
      await wait(850);
      const box=await stage().boundingBox();
      assert.equal(box.width,402);
      await p.screenshot({path:target+'/'+scene+'-live.png',clip:{...box,x:Math.round(box.x),y:Math.round(box.y)}});
      console.log('Measured',scene,face,renderedFace);
    }
  }
}
async function run(){
  if(opaque){
    const template=readFileSync(file,'utf8');
    await p.evaluate(()=>document.open());
    for(let i=0;i<template.length;i+=4e6)await p.evaluate(t=>document.write(t),template.slice(i,i+4e6));
    apps=true;
    await p.evaluate(()=>document.close());
    await live.locator('[aria-label="First editions"]').first().waitFor({state:'attached',timeout:30000});
    await open('groceries');
    await p.locator('#zoom').click();
    apps=false;
  }else await p.goto((disk?pathToFileURL(file).href:origin+'/')+'?scene=groceries&size=1',{waitUntil:'domcontentloaded',timeout:50000});
  await rendered('heading');
  assert.equal(await p.locator('#route option').count(),inventory.entries);
  await screen('groceries');
  if(!fast)await groceries();
  await open('chats');
  await rendered('chat-heading');
  await screen('chats');
  if(typefaces){
    assert(fast,'Run the font comparison with --quick');
    await compareTypefaces();
    assert.deepEqual(remote,[]);
  }
  if(fast)return;
  await chats();
  assert.deepEqual(remote,[]);
  await controls();
  apps=true;
  await open('apps');
  await checkApps();
}
try {
  await run();
  assert.deepEqual(errors,[]);
  writeFileSync(out+'/tests.json',JSON.stringify({engine:browser.browserType().name(),version:browser.version(),opaque,disk,fast,errors,remote,passed:true},null,2));
  console.log('PASS comparison',opaque?'opaque':disk?'file':'http',fast?'initial states':'all');
} catch(error) {
  await shot('failure');
  console.log('Frames',await p.locator('iframe').count(),errors);
  console.log('Viewport',await p.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth,
    ...[...document.querySelectorAll('main *,header *')].filter(n=>n.getBoundingClientRect().right>innerWidth+2)
      .slice(0,10).map(n=>[n.tagName,n.id,n.className?.baseVal||n.className,n.getBoundingClientRect().right])]));
  throw error;
} finally {await browser.close();server.close();}


async function groceries(){
  assert.equal(await live.locator('[role=checkbox]').count(),3);
  assert.equal(await field.getAttribute('inputmode'),'none');
  const moveTo=async locator=>{
    const box=await locator.boundingBox();
    await p.mouse.move(box.x+box.width/2,box.y+box.height/2,{steps:4});
  };
  const letter=k=>live.locator('button[data-key="'+k+'"]');
  const bubble=live.locator('.ap-key-preview');
  await moveTo(letter('q'));
  await p.mouse.down();
  await moveTo(letter('w'));
  assert.equal(await bubble.innerText(),'w');
  await p.mouse.up();
  await bubble.waitFor({state:'hidden'});
  assert.equal(await field.inputValue(),'w','Sliding to another key must commit that key exactly once');
  await moveTo(letter('e'));
  await p.mouse.down();
  const accent=bubble.getByText('é',{exact:true});
  await accent.waitFor({timeout:4000});
  await moveTo(accent);
  assert.equal(await bubble.locator('[data-selected=true]').textContent(),'é');
  await shot('accents');
  await p.mouse.up();
  assert.equal(await field.inputValue(),'wé');
  await moveTo(letter('m'));
  await p.mouse.down();
  await moveTo(live.getByTestId('item-1'));
  await p.mouse.up();
  assert.equal(await field.inputValue(),'wé');
  await bubble.waitFor({state:'hidden'});
  await keys('Delete','Delete');
  assert.equal(await field.inputValue(),'');
  console.log('OK key preview, slide to correct, long press for é, slide out to cancel');
  await field.fill('é🇨🇦👩🏽‍💻e\u0301');
  await key('Delete');
  assert.equal(await field.inputValue(),'é🇨🇦👩🏽‍💻');
  await keys('Delete','Delete');
  assert.equal(await field.inputValue(),'é');
  await key('Delete');
  assert.equal(await field.inputValue(),'');
  await keys('Shift','P','e','a','r','s','Space','Numbers or letters','3','Delete','2');
  assert.equal(await field.inputValue(),'Pears 2');
  await key('Return');
  await live.getByTestId('item-3').waitFor();
  assert.equal(await field.inputValue(),'');
  await keys('Emoji','🍞','Delete','🍏','Emoji');
  await keys('Emoji','Change layout','1');
  assert.equal(await field.inputValue(),'🍏1');
  await keys('Delete','Numbers or letters');
  assert.equal(await field.inputValue(),'🍏');
  await tap(action('Add'));
  await live.getByTestId('item-4').waitFor();
  await field.press('Escape');
  await keyboard.waitFor({state:'hidden'});
  const row=live.getByRole('checkbox',{name:'Pears 2'});
  await tap(row);
  assert.equal(await row.getAttribute('aria-checked'),'true');
  await tap(action('Remove Pears 2'));
  assert.equal(await row.count(),0);
  await tap(action('About this list'));
  await live.getByRole('dialog').waitFor();
  await shot('list-dialog');
  await tap(action('Close'));
  await tap(field);
  await keyboard.waitFor();
  await p.keyboard.type('Bread');
  assert.equal(await field.inputValue(),'Bread');
  await field.press('Enter');
  await live.getByRole('checkbox',{name:'Bread'}).waitFor();
  await p.locator('#reset').click();
  await live.getByTestId('heading').waitFor();
  assert.equal(await live.locator('[role=checkbox]').count(),3);
  console.log('OK grocery list, native editing, touch keys, emoji, Return, modal, removal, restart');
}
async function chats(){
  const list=live.locator('.chat-list');
  const mirror=live.locator('.ap-tabs .ap-frost canvas');
  const mirrored=await mirror.count();
  const strip=async name=>{
    const b=await live.locator('.ap-tabs').boundingBox();
    return p.screenshot({path:out+'/'+name+'.png',clip:b});
  };
  const before=await strip('bar');
  if(mirrored){
    await mirror.waitFor({state:'visible'});
    assert.equal(await mirror.locator('..').getAttribute('aria-hidden'),'true');
  }
  const active=async name=>live.locator('[role=tab][aria-selected=true][aria-label="'+name+'"]').waitFor();
  const center=async target=>{
    const b=await target.boundingBox();
    return [b.x+b.width/2,b.y+b.height/2];
  };
  await active('Chats');
  await list.evaluate(n=>n.scrollTop=122);
  await wait(220);
  assert.equal(await list.evaluate(n=>n.scrollTop),122);
  assert(!before.equals(await strip('bar-after-scroll')),'The glass did not change when the chat list moved');
  const start=await center(tab('Chats')), end=await center(tab('Contacts'));
  await p.mouse.move(...start);await p.mouse.down();
  await p.mouse.move((start[0]+end[0])/2+30,end[1],{steps:10});
  await live.locator('.ap-tab-lens[data-held=true]').waitFor();
  await shot('drag');
  await p.mouse.move(...end,{steps:6});
  await p.mouse.up();
  await active('Contacts');
  await tab('Contacts').press('ArrowRight');
  await active('Calls');
  await tap(tab('Settings'));
  await active('Settings');
  if(mirrored){
    await wait(200);
    assert(await mirror.evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.every(x=>x===255)),
      'The previous screen remained visible under Settings');
  }
  await tap(live.getByLabel('Tab badges'));
  assert.equal(await live.locator('.ap-tab-track b').count(),0);
  await tap(live.getByLabel('Compact rows'));
  await tap(tab('Chats'));
  await active('Chats');
  assert.equal(Math.round((await action('Maya Chen').boundingBox()).height),64);
  await tap(action('Edit'));
  await tap(action('Delete Maya Chen'));
  await tap(action('Done'));
  assert.equal(await action('Maya Chen').count(),0);
  await tap(tab('Settings'));
  await tap(action('Restore sample'));
  await active('Chats');
  assert.equal(await live.locator('.ap-tab-track b').count(),2);
  const search=live.getByRole('searchbox');
  await tap(search);
  await keys('m','a','y','a');
  await action('Maya Chen').waitFor();
  assert.equal(await list.locator('[role=button]').count(),1);
  await shot('chat-search');
  await key('Return');
  await keyboard.waitFor({state:'hidden'});
  await tap(action('Maya Chen'));
  await live.getByLabel('Message',{exact:true}).waitFor();
  await live.locator('.ap-tabs').waitFor({state:'hidden'});
  await tap(action('Back'));
  await tap(action('Compose'));
  await live.getByLabel('Recipient').fill('Alex Tester');
  await tap(live.getByLabel('Message',{exact:true}));
  await keys('Shift','H','i','Return');
  await live.getByText('Hi',{exact:true}).waitFor();
  await tap(action('Back'));
  await search.fill('');
  await action('Alex Tester').waitFor();
  await p.locator('#reset').click();
  await live.getByTestId('chat-heading').waitFor();
  assert.equal(await action('Alex Tester').count(),0);
  console.log('OK scrolling, tab drag, keyboard navigation, preferences, edit, search, local compose');
}
async function controls(){
  await p.locator('button[data-layout="swipe"]').click();
  const left=p.locator('#left .surface'), right=p.locator('#right .surface');
  const check=async()=>{
    const a=await left.boundingBox(), b=await right.boundingBox();
    assert(a.width>200&&a.height>400);
    for(const field of ['x','y','width','height'])assert(Math.abs(a[field]-b[field])<.1,field+' differs');
  };
  await check();
  await p.locator('#wipe').press('Home');
  assert.equal(await p.locator('html').evaluate(e=>e.style.getPropertyValue('--wipe')),'0%');
  await p.locator('#wipe').press('End');
  assert.equal(await p.locator('html').evaluate(e=>e.style.getPropertyValue('--wipe')),'100%');
  await p.locator('#wipe').fill('46');
  await shot('overlay');
  await viewport(390,844);
  await check();
  await shot('overlay-narrow');
  await p.locator('#right .expand').click();
  await check();
  await p.locator('#exit').click();
  await p.locator('button[data-layout="pair"]').click();
  await tap(p.locator('button[data-phone="left"]'));
  assert.equal(await right.isVisible(),false);
  await tap(p.locator('button[data-phone="right"]'));
  assert.equal(await right.isVisible(),true);
  await viewport(320,640);
  await shot('narrow');
  await p.locator('#right .expand').click();
  await shot('narrow-focus');
  await p.locator('#switch').click();
  assert.equal(await left.isVisible(),true);
  await p.locator('#exit').click();
  await p.locator('button[data-phone="right"]').click();
  await p.locator('#type').selectOption('fallback');
  await live.locator('html:is([data-app-font=inter],[data-app-font=native]) [data-testid=chat-heading]').waitFor();
  await p.locator('#type').selectOption('sf');
  await rendered('chat-heading');
  await p.locator('#info').click();
  await p.locator('summary').click();
  await p.waitForFunction(()=>document.querySelector('#licenses').innerText.length>500);
  await p.keyboard.press('Escape');
  await viewport(1240,1130);
  console.log('OK aligned overlay, coverage, 320 and 390 widths, sides, font switching, notices');
}
async function checkApps(){
  const pg=side('left');
  const label=name=>live.locator('[aria-label="'+name+'"]').first();
  const ready=async()=>{
    await pg.getByTestId('current-explore').waitFor({timeout:47000});
    await pg.getByText(/results ·/).first().waitFor({timeout:37000});
  };
  await label('First editions').waitFor({state:'attached',timeout:37000});
  await ready();
  for(const frame of [pg,live])assert.equal(await frame.locator('html').getAttribute('data-app-font'),'sf-pro');
  const loaded=await waitForMap(pg);
  console.log('Map content',loaded);
  if(loaded)assert(loaded.some(m=>m.ready&&m.overlays>0));
  await shot('apps');
  if(await live.locator('.ap-frost').count()){
    await live.locator('.ap-frost canvas').waitFor({state:'visible',timeout:8000});
    await pg.locator('.pg-platter .ap-frost canvas').waitFor({state:'visible',timeout:8000});
    console.log('OK glass on both the map and SwiftUI canvas');
  }
  await tapSwift(p,live,'First editions');
  await label('Sunburst').waitFor({state:'attached'});
  await tapSwift(p,live,'+');
  await tapSwift(p,live,'‹ Back');
  await live.locator('[aria-label*="TOTAL COPIES 13"]').waitFor({state:'attached'});
  await tapSwift(p,live,'Collections');
  await tapSwift(p,live,'New Binder');
  await tapSwift(p,live,'Binder Name');
  await keyboard.waitFor();
  await keys('Shift','R','e','d');
  assert.equal(await label('Binder Name').inputValue(),'Red');
  await shot('app-editor');
  await key('Return');
  await tapSwift(p,live,'Create');
  await label('Red').waitFor({state:'attached'});
  for(const id of ['maps','saved','field','explore']){
    await tap(pg.getByTestId('tab-'+id));
    await pg.getByTestId('current-'+id).waitFor();
  }
  await viewport(390,844);
  await tap(p.locator('button[data-phone="right"]'));
  await tapSwift(p,live,'Home');
  await label('Folder BINDERS 3').waitFor({state:'attached'});
  await shot('app-narrow');
  await p.locator('#right .expand').click();
  await shot('app-expanded');
  await p.locator('#exit').click();
  await tap(p.locator('button[data-phone="left"]'));
  await p.locator('#route').selectOption('field');
  await pg.getByTestId('current-field').waitFor({timeout:35000});
  await pg.getByTestId('place-on-map').waitFor();
  assert.equal(await p.locator('#left iframe').isVisible(),true);
  await viewport(1240,1130);
  await shot('apps-edited');
  console.log('OK apps, live SwiftUI card and keyboard binder edits, all PGMaps tabs, narrow route selection');
}
