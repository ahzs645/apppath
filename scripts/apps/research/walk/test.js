// Run against preview.py. Only the archive and its local captures may load.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright-core';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromePath} from '../../../../src/runtimes/web.js';
const wk=process.argv.includes('--webkit'),disk=process.argv.includes('--disk');
const origin=process.env.PREVIEW_URL||'http://127.0.0.1:4832/';
const url=disk?pathToFileURL(resolve(process.env.WALK_FILE||'dist/AppPath-Views.html')).href:origin+'AppPath-Views.html';
const out=process.env.WALK_TEST_OUT||'dist/new/walk/'+(wk?'webkit':'chromium')+(disk?'-file':'');
mkdirSync(out,{recursive:true});
const browser=await (wk?webkit:chromium).launch(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath()});
const page=await browser.newPage({viewport:{width:1320,height:929},hasTouch:true});
page.setDefaultTimeout(48000);
const errors=[],requests=new Set(),checks=[];
const $=s=>page.locator(s);
const selected=async id=>{
 await page.waitForFunction(id=>location.hash==='#'+id&&document.querySelector('#screen').complete&&
   document.querySelector('#screen').naturalHeight>=620,id);
 const data=await page.evaluate(()=>({
  name:document.querySelector('#title').textContent,hash:location.hash,
  id:document.querySelector('.entry[aria-current]')?.dataset.id,
  url:document.querySelector('#open').getAttribute('href'),
  panel:document.querySelector('#screen').getBoundingClientRect().width,
  font:document.fonts.check('400 16px "AppPath Review"'),
 }));
 assert.equal(data.id,id);
 assert(data.panel>130&&data.font&&data.name&&data.url.startsWith('AppPath-Glass.html?'),id);
 checks.push({id,...data});
};
const shot=async id=>{
 await page.evaluate(()=>document.fonts.ready);
 await page.waitForTimeout(350);
 const layout=await page.evaluate(()=>({doc:document.documentElement.scrollWidth,width:innerWidth,
  title:document.querySelector('#title').getBoundingClientRect().width,over:[...document.querySelectorAll('header,.filters,.foot,#details,#transport')].filter(e=>e.scrollWidth>e.clientWidth+2).map(n=>n.className||n.id)}));
 await page.screenshot({path:out+'/'+id+'.png',fullPage:true});
 assert.deepEqual(layout.over,[],id+' overflow '+layout.over);
 assert(layout.doc<=layout.width,id+' horizontal scroll');
};
page.on('pageerror',e=>{console.log(e.message.slice(0,180));errors.push(e.message.slice(0,100))});
page.on('request',r=>{if(r.url().startsWith(url))requests.add(r.url());else if(!/^(blob:|data:)/.test(r.url()))errors.push('Unexpected request')});
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().slice(0,100))});
try{
 await page.goto(url,{waitUntil:'domcontentloaded',timeout:145000});
 await selected('explore');
 await shot('start');
 const count=await $('.entry').count();
 assert(count>=652);
 const inventory=await page.evaluate(()=>JSON.parse(document.querySelector('#manifest').textContent).rows);
 assert.equal(count,inventory.length);
 await $('#help').click();
 assert.equal(await $('#coverage tbody tr').count(),3);
 assert.match(await $('#coverage tbody tr').first().innerText(),/PGMaps\s+1 \/ \d+\s+0 \/ \d+/);
 await shot('overview');
 await $('#about .close').click();
 await $('#access').selectOption('unseen');
 assert.equal(await $('.entry').count(),count-1);
 await selected('maps');
 assert.equal(await $('.entry[data-id="explore"]').count(),0);
 await $('#access').selectOption('pending');
 const direct=await page.evaluate(()=>JSON.parse(document.querySelector('#manifest').textContent).stats.direct);
 assert.equal(await $('.entry').count(),direct);
 await $('#access').selectOption('');
 await $('.entry[data-id="explore"]').click();
 await $('#next').tap();
 await selected('maps');
 await page.keyboard.press('ArrowRight');
 await selected('saved');
 await page.keyboard.press('ArrowLeft');
 await selected('maps');
 await $('#speed').selectOption('1500');
 await $('#play').click();
 await selected('saved');
 await $('#play').click();
 assert.equal(await $('#play').getAttribute('aria-pressed'),'false');
 await $('#find').fill('dIvErSe prague');
 const chapter='project-example-prague--chapter-4';
 await $('.entry[data-id="'+chapter+'"]').click();
 await selected(chapter);
 assert((await $('#open').getAttribute('href')).includes('chapter=4'));
 await $('#book').click();
 const prague=inventory.filter(r=>r.id==='project-example-prague'||r.parent==='project-example-prague');
 assert.equal(prague.filter(r=>r.kind==='Chapter').length,7);
 assert.equal(await $('.entry').count(),prague.length);
 await $('#zoom').click();
 assert(await $('#enlarged').isVisible());
 await page.keyboard.press('Escape');
 await $('#save').click();
 await $('#bookmarks').click();
 assert.equal(await $('.entry').count(),1);
 await selected(chapter);
 if(!disk){
  const pulling=page.waitForEvent('download');
  await $('#export').click();
  const file=await pulling;
  const list=JSON.parse(readFileSync(await file.path(),'utf8'));
  assert.equal(list.length,1);assert.equal(list[0].id,chapter);
  assert(list[0].seen&&!list[0].openedLive&&list[0].bookmarked);
 }
 await $('#clear').click();
 await $('#find').fill('zzzz-no-matching-views');
 assert(await $('#empty').isVisible());
 await $('#empty button').click();
 assert.equal(await $('.entry').count(),count);
 await $('#apps [data-app="TCGer"]').tap();
 await $('#build').selectOption('uikit');
 const kit=inventory.filter(r=>r.build==='uikit');
 assert(kit.filter(r=>r.direct).length>=36);
 await $('#access').selectOption('steps');
 assert.equal(await $('.entry').count(),kit.filter(r=>!r.direct).length);
 await $('#access').selectOption('direct');
 assert.equal(await $('.entry').count(),kit.filter(r=>r.direct).length);
 await $('.entry[data-id="uikit-recent"]').click();
 await $('#path').click();
 assert.equal(await $('.entry').count(),3);
 await selected('uikit-home');
 await $('#next').tap();
 await selected('uikit-recent');
 await shot('path');
 await $('#exit-path').click();
 await selected('uikit-recent');
 assert((await $('.entry').count())>38);
 await $('#group').selectOption('App Store comparison');
 await $('.entry[data-id="store-tcger-binder"]').click();
 await selected('store-tcger-binder');
 await shot('binder');
 await $('#apps [data-app="PGMaps"]').tap();
 await $('#kind').selectOption('Chapter');
 const chapters=await $('.entry').count();
 assert.equal(chapters,329);
 await $('#clear').click();
 await page.goto(url+'#'+chapter);
 await selected(chapter);
 await shot('story');
 for(const [w,h] of [[1024,768],[820,850],[390,844],[320,640]]){
  await page.setViewportSize({width:w,height:h});
  await page.waitForTimeout(100);
  await selected(chapter);
  await shot('view-'+w);
  if(w<=1000){
   await $('#browse').tap();
   await shot('drawer-'+w);
   await $('#close-list').tap();
  }
 }
 if(process.argv.includes('--all')){
  // Decode every route separately. The same image can support two routes.
  await page.setViewportSize({width:1240,height:920});
  const decoded=await page.evaluate(async()=>{
    const failed=[];
    for(let i=0;i<rows.length;i+=4)await Promise.all(rows.slice(i,i+4).map(async r=>{
      const img=new Image();
      img.src=source(r.id);
      try{
        await img.decode();
        if(img.naturalWidth!==r.pixels[0]||img.naturalHeight!==r.pixels[1])failed.push(r.id);
      }catch{failed.push(r.id)}
      img.removeAttribute('src');
    }));
    return {routes:rows.length,failed};
  });
  checks.push(decoded);
  assert.deepEqual(decoded.failed,[]);
 }
 assert.deepEqual(errors,[]);
 console.log('Passed',{count,chapters,checks:checks.length,requests:requests.size});
} catch(error) {
 await page.screenshot({path:out+'/failure.png'}).catch(()=>{});
 throw error;
} finally{
 writeFileSync(out+'/run.json',JSON.stringify({wk,disk,errors,checks,requests:requests.size},null,2)+'\n');
 await browser.close();
}
