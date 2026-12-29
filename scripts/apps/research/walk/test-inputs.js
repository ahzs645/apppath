// Check the samples on both engines without entering either live app.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright-core';
import {mkdirSync,readFileSync} from 'node:fs';
import {chromePath} from '../../../../src/runtimes/web.js';

const wk=process.argv.includes('--webkit');
const url=new URL('AppPath-Views.html',process.env.PREVIEW_URL||'http://127.0.0.1:4832/');
assert(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const out=process.env.WALK_TEST_OUT||'dist/new/walk/inputs-'+(wk?'wk':'ch');
mkdirSync(out,{recursive:true});
const browser=await(wk?webkit:chromium).launch({executablePath:wk?process.env.WEBKIT_PATH:chromePath()});
const page=await browser.newPage({viewport:{width:1210,height:915},hasTouch:true});
page.setDefaultTimeout(95000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,220)));
page.on('request',r=>{if(!r.url().startsWith(url.href)&&!r.url().startsWith('blob:'))errors.push('Unexpected request')});
const $=s=>page.locator(s);
const shot=async id=>{
 await page.waitForFunction(()=>document.querySelector('.sample-preview img')?.naturalWidth>=300);
 await page.evaluate(()=>document.fonts.ready);
 await page.screenshot({path:out+'/'+id+'.png'});
 const overflow=await page.evaluate(()=>[...document.querySelectorAll('#paths,.paths-head,#paths-items,.sample-panel,.sample-controls,.sample-frame,.sample-filters, #paths-tabs')].filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.id||n.className));
 assert.deepEqual(overflow,[],id);
};
async function download(){
 const [item]=await Promise.all([page.waitForEvent('download'),$('#paths-export').click()]);
 return JSON.parse(readFileSync(await item.path(),'utf8'));
}
async function goto(key){
 await page.goto(url.href+'#'+key,{waitUntil:'domcontentloaded'});
 await $('#sample-kind').waitFor();
 assert.equal(await $('[data-section=inputs]').getAttribute('aria-pressed'),'true');
}
const field=$('#sample-query'),preview=$('.sample-preview');
async function opens(node,id){
 await node.click();
 await $('#paths').waitFor({state:'hidden'});
 await page.waitForFunction(id=>location.hash==='#'+id&&document.querySelector('#screen').naturalWidth>300,id);
}
try{
 await goto('inputs');
 assert.equal(await field.inputValue(),'twi');
 assert.equal(await $('.sample-binder').getAttribute('data-target'),'uikit-trade');
 assert.equal(await $('#sample-list option').count(),34);
 await field.fill('TH');
 assert.deepEqual(await $('.sample-binder span').allTextContents(),['Thunder','North Star']);
 assert.match(await $('.sample-frame p').textContent(),/Same results/);
 await shot('search');
 await field.fill(' ');
 assert.deepEqual(await $('.sample-binder span').allTextContents(),['8 copies','North Star']);
 await field.fill('');
 assert.deepEqual(await $('.sample-binder span').allTextContents(),['8 copies','4 copies']);
 await field.fill('POKE\u0301');
 assert.equal(await preview.getAttribute('data-capture'),'uikit-search-game');
 const privateQuery='avoid-saving-this-example';
 await field.fill(privateQuery);
 assert.equal(await $('.sample-binder').count(),0);
 assert.equal(await preview.getAttribute('data-capture'),'uikit-search-empty');
 const all=await download();
 assert.equal(all.length,34);
 assert.equal(all.flatMap(r=>r.queries).length,365);
 assert(!JSON.stringify(all).includes(privateQuery));
 assert(!await page.evaluate(q=>[location.href,JSON.stringify(localStorage),JSON.stringify(sessionStorage)].some(s=>s.includes(q)),privateQuery));
 // Exercise each represented string and inspect the rendered rows. Keep
 // this synchronous so identical references need no repeated image decode.
 const counts=await page.evaluate(all=>{
   const $=s=>document.querySelector(s),q=$('#sample-query');
   let count=0;
   for(const {queries,id,rows} of all){
     for(const key of queries){
       q.value=key;
       q.dispatchEvent(new Event('input',{bubbles:true}));
       const buttons=[...document.querySelectorAll('.sample-binder')];
       if($('.sample-preview').dataset.capture!==id||$('#sample-list').value!==id||
         buttons.length!==rows.length||buttons.some((b,i)=>b.dataset.target!==rows[i].target||
           b.querySelector('span').textContent!==rows[i].summary))throw Error('Mismatch for '+id);
       count++;
     }
   }
   return count;
 },all);
 assert.equal(counts,365);
 await $('#sample-list').selectOption('uikit-search-card');
 assert.equal(await field.inputValue(),'twi');
 await opens($('.sample-binder'),'uikit-trade');
 await goto('well-inputs');
 assert.equal(await $('#sample-area option').count(),274);
 assert.equal(await $('.sample-filters button').count(),6);
 await $('[data-filter=horizontal-producing]').click();
 assert.deepEqual(await $('.selected td').allTextContents(),['11,755','11,755','11,755']);
 await $('#sample-display').selectOption('both');
 await shot('wells');
 const data=await download();
 assert.equal(data.length,1644);
 assert.equal(data.filter(r=>!r.visible).length,239);
 const empty=data.find(r=>r.visible===0);
 await $('#sample-area').selectOption(empty.area);
 await $('[data-filter="'+empty.filter+'"]').click();
 assert.deepEqual(await $('.selected td').allTextContents(),['0','0','0']);
 assert.match(await $('.sample-frame p').textContent(),/All areas|Reference/);
 await $('#sample-area').selectOption('OTHER AREAS');
 await $('[data-filter=all]').click();
 assert.deepEqual(await $('.selected td').allTextContents(),['7,231','2,172','311']);
 await $('#sample-display').selectOption('points');
 for(const w of [390,320,581,658]){
   await page.setViewportSize({width:w,height:w>500?380:810});
   await shot('wells-'+w);
 }
 await page.setViewportSize({width:375,height:810});
 await $('#sample-kind').selectOption('search');
 await field.fill('th');
 await shot('search-small');
 await $('#sample-kind').selectOption('wells');
 assert.equal(await $('#sample-area').inputValue(),'OTHER AREAS');
 await opens(preview,'extra-key-bcer');
 await goto('search-inputs');
 assert.equal(await $('#sample-kind').inputValue(),'search');
 if(await $('#sample-kind option[value=picks]').count()){
   await goto('card-inputs');
   assert.equal(await $('#sample-kind').inputValue(),'picks');
   assert.equal(await $('#pick-first option').count(),8);
   assert.equal(await $('#pick-second option').count(),9);
   await $('#pick-first').selectOption('2');
   await $('#pick-second').selectOption('2');
   assert.equal(await preview.getAttribute('data-capture'),'uikit-pick-2-2');
   assert.deepEqual(await $('.pick-rows b').allTextContents(),['North Star']);
   assert.match(await $('#pick-totals').textContent(),/9 unique cards · 14 copies · \$146\.00/);
   await $('#pick-previous').click();
   assert.deepEqual(await $('.pick-rows b').allTextContents(),['North Star','Twilight']);
   await $('#pick-next').click();
   await $('#pick-second').selectOption('0');
   assert.equal(await preview.getAttribute('data-capture'),'uikit-pick-2');
   assert.match(await $('#pick-totals').textContent(),/Choose a second/);
   const cases=await download();
   assert.equal(new Set(cases.map(c=>c.id)).size,72);
   assert.equal(cases.filter(c=>c.dashboard).length,64);
   await $('#pick-first').selectOption('8');
   await $('#pick-second').selectOption('8');
   assert(await $('#pick-next').isDisabled());
   for(const width of [1210,320,375,670]){
     await page.setViewportSize({width,height:width===670?380:850});
     await shot('cards-'+width);
   }
   await opens(preview,'uikit-pick-8-8');
   await goto('search-inputs');
 }else assert(!process.argv.includes('--cards'),'Binder inputs missing');
 await $('[data-section=walk]').click();
 assert(await $('#paths-find').isVisible());
 assert.equal(await $('#sample-kind').count(),0);
 assert.deepEqual(errors,[]);
 console.log(wk?'WebKit':'Chromium',counts,'search inputs,',data.length,'well filters, exports, direct links and layout OK');
}finally{await browser.close()}
