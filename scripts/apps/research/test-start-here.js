// Verify the four sample strips and all controls without a server.
import {chromium,webkit} from 'playwright-core';
import {mkdirSync,existsSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve,dirname} from 'node:path';
import assert from 'node:assert/strict';
import {chromePath} from '../../../src/runtimes/web.js';
import starter from './start-here.cjs';
import inventory from '../pgmaps/inventory.cjs';
const expected=starter.choices.flatMap(group=>group.views.map(([id])=>id));
const titles=new Map(inventory.all.map(([id,title])=>[id,title]));
const wk=process.argv.includes('--webkit');
const files=process.argv.slice(2).filter(v=>v!=='--webkit');
assert(files.length);
const out=resolve(process.env.POCKET_OUT||'dist/new/deliver/'+(wk?'start-wk':'start-ch'));
mkdirSync(out,{recursive:true,mode:0o700});
const browser=await (wk?webkit:chromium).launch(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath()});
const page=await browser.newPage({viewport:{width:1200,height:905},hasTouch:true});
page.setDefaultTimeout(65000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const documents=new Map();
await page.route('**/*',route=>{
 const url=route.request().url();
 if(documents.has(url))return route.fulfill({path:documents.get(url),contentType:'text/html; charset=utf-8'});
 if(url.startsWith('file:'))return route.continue();
 errors.push('Unexpected request');return route.abort();
});
try{
 for(const file of files){
   const src=wk?pathToFileURL(resolve(file)):new URL('http://127.0.0.1:4832/check-'+documents.size+'.html');
   if(!wk)documents.set(src.href,resolve(file));
   await page.goto(src.href);
   await page.evaluate(()=>document.fonts.ready);
   await page.setViewportSize({width:1200,height:905});
   const $=s=>page.locator(s);
   const linked=await $('nav').isVisible();
   const report=await page.evaluate(async()=>{
     const screens=[],builds=document.querySelectorAll('#builds button');
     const q=s=>document.querySelector(s);
     for(const b of builds){
       b.click();
       for(const option of q('#screen').options){
         q('#screen').value=option.value;
         q('#screen').dispatchEvent(new Event('change'));
         await q('#shot').decode();
         const {naturalWidth:w,naturalHeight:h}=q('#shot');
         screens.push({w,h,id:option.value,alt:q('#shot').alt,hash:location.hash,link:q('#locate').href,jump:q('#open').href});
       }
     }
     return screens;
   });
   assert.deepEqual(report.map(s=>s.id),expected);
   assert.equal(new Set(report.map(s=>s.id)).size,report.length);
   for(const s of report){
     assert(s.w>=360&&s.h>=760);
     assert.equal(s.hash,'#'+s.id);
     if(titles.has(s.id)){
       assert(s.alt.endsWith(' · '+titles.get(s.id)),s.id);
       if(linked)assert.equal(new URL(s.jump).search,'?page='+s.id+'&focus=1');
     }
     if(linked)for(const href of [s.link,s.jump]){
       const url=new URL(href);
       assert.equal(url.origin,src.origin);
       assert(existsSync(resolve(dirname(file),url.pathname.split('/').at(-1))));
     }
   }
   await $('#builds button').nth(0).click();
   await $('#screen').selectOption('unbc-floor-picker');
   const snap=async key=>{
     await $('#shot').evaluate(img=>img.decode());
     const dimensions=await page.evaluate(()=>{
       const el=document.querySelector('#shot'),box=el.getBoundingClientRect();
       return {fits:document.documentElement.scrollWidth<=innerWidth+1,pixels:box.width,
       spacing:box.left>document.querySelector('#before').getBoundingClientRect().right&&
         box.right<document.querySelector('#after').getBoundingClientRect().left};
     });
     assert(dimensions.fits&&dimensions.pixels>=200&&dimensions.spacing,JSON.stringify(dimensions));
     await page.screenshot({path:out+'/'+(linked?'linked':'offline')+'-'+key+'.png',fullPage:true});
   };
   await snap('desktop');
   await page.keyboard.press('Tab');
   await page.keyboard.press('ArrowRight');
   assert.equal(new URL(page.url()).hash,'#unbc-library-desk');
   await $('#before').tap();
   assert.equal(new URL(page.url()).hash,'#unbc-floor-picker');
   await $('#screen').selectOption('ski-last-spike');
   await $('#after').tap();
   assert.equal(new URL(page.url()).hash,'#ski-last-spike-options');
   await $('#after').tap();
   assert.equal(new URL(page.url()).hash,'#ski-last-spike-expanded');
   await $('#shot').evaluate(img=>img.decode());
   await page.setViewportSize({width:390,height:844});
   await $('#switch').selectOption('2');
   assert.equal(new URL(page.url()).hash,'#project-dashboard');
   await snap(390);
   await page.setViewportSize({width:320,height:680});
   await $('#switch').selectOption('3');
   await $('#screen').selectOption('release-sets');
   await snap(320);
   for(const width of [826,865,940,1800]){
     await page.setViewportSize({width,height:780});
     await snap(width);
   }
   assert.deepEqual(errors,[]);
   console.log('Verified',report.length,'captures, all builds, 7 widths,',linked?'linked':'offline');
 }
}finally{await browser.close()}
