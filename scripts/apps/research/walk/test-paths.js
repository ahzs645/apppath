// Directory navigation and source evidence. This checks captures only.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright-core';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {chromePath} from '../../../../src/runtimes/web.js';

const wk=process.argv.includes('--webkit');
const url=new URL('AppPath-Views.html',process.env.PREVIEW_URL||'http://127.0.0.1:4832/');
assert(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const out=process.env.WALK_TEST_OUT||'dist/new/walk/paths-'+(wk?'wk':'ch');
mkdirSync(out,{recursive:true});
const browser=await(wk?webkit:chromium).launch({executablePath:wk?process.env.WEBKIT_PATH:chromePath()});
const page=await browser.newPage({viewport:{width:1210,height:915},hasTouch:true});
page.setDefaultTimeout(95000);
const errors=[],report={};
page.on('pageerror',e=>errors.push(e.message.slice(0,220)));
page.on('request',req=>{if(!req.url().startsWith(url.href)&&!req.url().startsWith('blob:'))errors.push('Unexpected request')});
const $=s=>page.locator(s);
const shot=async id=>{
 await page.evaluate(()=>document.fonts.ready);
 const layout=await page.evaluate(()=>[...document.querySelectorAll('header,.tools,#paths,.paths-head,#paths-items,.path-controls,.path-row,.path-chain')].filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.id||n.className||n.nodeName));
 await page.screenshot({path:out+'/'+id+'.png'});
 assert.deepEqual(layout,[],id);
};
const goto=async id=>{
 await page.goto(url.href+'#'+id,{waitUntil:'domcontentloaded'});
 await $('#paths').waitFor();
};
async function select(id,count){
 await $('#paths-items [data-stop="'+id+'"]').first().click();
 await $('#paths').waitFor({state:'hidden'});
 await page.waitForFunction(id=>location.hash==='#'+id&&document.querySelector('#screen').naturalWidth>300,id);
 assert.equal(await $('.entry[aria-current]').getAttribute('data-id'),id);
 if(count)assert.equal(await $('.entry').count(),count);
}
try{
 await goto('paths');
 const stats=await page.evaluate(()=>JSON.parse(document.querySelector('#manifest').textContent).stats);
 report.paths=await $('.path-row').count();
 assert.equal(report.paths,stats.paths);
 report.tours=await $('#paths-items [data-tour]').count();
 assert.equal(report.tours,4);
 await shot('paths');
 await $('#paths-build').selectOption('uikit');
 assert.equal(await $('#paths-items [data-tour]').count(),1);
 await $('#paths-items [data-tour="uikit-home"]').click();
 await $('#paths').waitFor({state:'hidden'});
 await page.waitForFunction(()=>location.hash==='#tour=uikit-home'&&document.querySelector('#tap-all').checked);
 assert.equal(await $('#progress').getAttribute('aria-label'),'Tour position');
 await $('#paths-open').click();
 await $('#paths-build').selectOption('uikit');
 await $('#paths-find').fill('Recent binders');
 assert.equal(await $('#paths-items [data-tour]').count(),0);
 await select('uikit-recent',3);
 await $('#prev').click();
 assert.equal(await $('.entry[aria-current]').getAttribute('data-id'),'uikit-home');
 await $('#paths-open').click();
 await $('#paths-tabs [data-section=books]').click();
 report.books=await $('.path-row').count();
 assert.equal(report.books,stats.books);
 await $('#paths-find').fill('Diverse Prague');
 await shot('stories');
 await select('project-example-prague--chapter-4',10);
 await goto('source');
 report.names=await $('.path-row').count();
 assert(report.names>200);
 await $('#paths-build').selectOption('project');
 await $('#paths-evidence').selectOption('missing');
 report.projectMissing=await $('.path-row').count();
 assert(report.projectMissing>0);
 assert.equal(await $('#paths-items [data-stop]').count(),0);
 if(!wk){
   const pending=page.waitForEvent('download');
   await $('#paths-export').click();
   const file=await pending,rows=JSON.parse(readFileSync(await file.path(),'utf8'));
   assert.equal(rows.length,report.projectMissing);
   assert(rows.every(r=>r.build==='project'&&!r.stops.length&&r.id&&!('terms' in r)));
 }
 await shot('missing');
 for(const [width,height] of [[820,814],[390,844],[320,640],[740,360]]){
   await page.setViewportSize({width,height});
   await shot('source-'+width);
 }
 await page.setViewportSize({width:1240,height:880});
 if(stats.byKind.Isolated>=60){
   await $('#paths-evidence').selectOption('study');
   await $('#paths-find').fill('ScannerMatchPickerView');
   assert.equal(await $('.path-row').count(),1);
   assert.equal(await $('.study-link').count(),2);
   assert.equal(await $('[data-study="project-example-isolated-scan-match"]').count(),1);
   assert.equal(await $('[data-study="project-example-isolated-scan-removed"]').count(),1);
   await $('#paths-find').fill('Review a removed scan');
   assert.equal(await $('.path-row').count(),1);
   await shot('isolated-inputs');
 }
 await $('#paths-build').selectOption('release');
 await $('#paths-evidence').selectOption('found');
 await $('#paths-find').fill('CollectionDetailView');
 await shot('captures');
 await select('release-binder');
 await goto('back-paths');
 await $('#back-choice').waitFor();
 report.returnPaths=await $('#back-choice option').count();
 assert(report.returnPaths>300);
 assert.equal(await $('#back-now').textContent(),'Place details');
 await shot('route');
 await $('[data-action="back"]').click();
 assert.equal(await $('#back-now').textContent(),'Search');
 await $('[data-action="panel.saved"]').click();
 assert.equal(await $('#back-now').textContent(),'Saved');
 await $('[data-action="showFavourite"]').click();
 assert.equal(await $('#back-now').textContent(),'Favourite');
 await $('#back-choice').selectOption(String(report.returnPaths-1));
 assert(await $('button[aria-label="Next route"]').isDisabled());
 await $('button[aria-label="Previous route"]').click();
 assert.equal(await $('#back-choice').inputValue(),String(report.returnPaths-2));
 await page.setViewportSize({width:320,height:640});
 await shot('route-phone');
 await page.setViewportSize({width:1240,height:880});
 await $('#back-choice').selectOption('0');
 assert.equal(await $('#back-now').textContent(),'Explore');
 await $('.back-image').click();
 await $('#paths').waitFor({state:'hidden'});
 assert.equal(await $('.entry[aria-current]').getAttribute('data-id'),'explore');
 await $('#help').click();
 await $('#forget').click();
 await $('#keep').click();
 await $('#forget').click();
 await $('#confirm-forget').click();
 assert(await $('#forget').isDisabled());
 await $('#about .close').click();
 await $('#paths-open').click();
 await page.keyboard.press('Escape');
 await $('#paths').waitFor({state:'hidden'});
 if(stats.byKind.Isolated){
   await $('#clear').click();
   await $('#access').selectOption('isolated');
   assert.equal(await $('.entry').count(),stats.byKind.Isolated);
   assert(await $('#live').isDisabled());
   assert.match(await $('#source').textContent(),/Capture only/);
   await shot('isolated');
 }
 assert.deepEqual(errors,[]);
 console.log('Passed',report);
} catch(e){
 await page.screenshot({path:out+'/failed.png'}).catch(()=>{});
 throw e;
} finally {
 writeFileSync(out+'/results.json',JSON.stringify({wk,report,errors},null,2)+'\n');
 await browser.close();
}
