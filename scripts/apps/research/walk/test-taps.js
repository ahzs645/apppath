// Validate every saved edge without launching or editing the Swift apps.
// Walk the browser links, Back, a fresh deep link and narrow layouts.
import {chromium,webkit} from 'playwright-core';
import {writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromePath} from '../../../../src/runtimes/web.js';
import planner from './tap-plan.cjs';
const wk=process.argv.includes('--webkit');
const origin=process.env.PREVIEW_URL||'http://127.0.0.1:4832/';
const out=process.env.WALK_TEST_OUT||'dist/new/walk/'+(wk?'tap-wk':'tap-ch');
mkdirSync(out,{recursive:true});
const browser=await (wk?webkit:chromium).launch(
 wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath()});
const page=await browser.newPage({viewport:{width:1320,height:938},hasTouch:true});
page.setDefaultTimeout(75000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',r=>{
 const url=r.request().url();
 if(url.startsWith(origin+'AppPath-Views.html')||url.startsWith('blob:')||url.startsWith('data:'))return r.continue();
 errors.push('Unexpected request');return r.abort();
});
const $=s=>page.locator(s);
const ready=async id=>{
 await page.waitForFunction(id=>location.hash==='#taps='+id&&document.querySelector('#screen')?.naturalHeight>600,id);
 assert.equal(await $('#taps').getAttribute('aria-pressed'),'true');
 assert.equal(await $('#mount iframe').count(),0);
};
const capture=async key=>page.screenshot({path:out+'/'+key+'.png',fullPage:true,timeout:36000});
try{
 await page.goto(origin+'AppPath-Views.html#taps=uikit-home',{waitUntil:'domcontentloaded'});
 await ready('uikit-home');
 const {rows,taps}=await page.evaluate(()=>{const {rows,taps}=JSON.parse(document.querySelector('#manifest').textContent);return {rows,taps}});
 const index=new Map(rows.map(r=>[r.id,r]));
 assert.equal(await $('#apps [aria-pressed=true]').innerText(),'TCGer');
 assert.equal(await $('#build').inputValue(),'uikit');
 assert.equal(await $('.entry').count(),rows.filter(r=>r.build==='uikit').length);
 const builds={};
 for(const [id,list] of Object.entries(taps)){
   assert(list.length);
   const from=index.get(id);
   assert(from);
   for(const {x,y,to,listOnly,steps} of list){
     const target=index.get(to);assert(target);
     assert.notEqual(id,to);
     assert.equal(from.app,target.app);
     assert.equal(from.build,target.build);
     if(listOnly)assert(x===undefined&&y===undefined&&['key','input'].includes(steps?.[0]?.kind));
     else assert(Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<from.width&&y>=0&&y<from.height);
     builds[from.build]=(builds[from.build]||0)+1;
   }
 }
 assert(builds.uikit>=10&&builds.release>0&&builds.project>0);
 await capture('dashboard');
 for(const id of ['uikit-collections','uikit-create','uikit-create-name']){
   await $('#tap-points [data-to="'+id+'"]').first().tap();
   await page.waitForTimeout(400);
   console.log('Following',id,await page.evaluate(()=>[location.hash,document.querySelector('#title').textContent,
       document.querySelector('#screen').naturalWidth,document.querySelector('#taps').ariaPressed]));
   await ready(id);
 }
 assert.equal(await $('#tap-points button').count(),taps['uikit-create-name']?.length||0);
 if(taps['uikit-create-name']?.some(t=>t.to==='uikit-create-duplicate'&&t.steps)){
   await $('#tap-links summary').first().click();
   assert.equal(await $('#tap-links details[open] li').count(),2);
   await capture('binder-sequence');
   await $('#tap-links button[data-to="uikit-create-duplicate"]').click();
   await ready('uikit-create-duplicate');
   await $('#tap-retrace').click();
   await ready('uikit-create-name');
 }
 await $('#tap-retrace').click();
 await ready('uikit-create');
 await $('#tap-links button[data-to=uikit-collections]').click();
 await ready('uikit-collections');
 await $('#capture').click();
 assert.equal(await $('#tap-points').isVisible(),false);
 assert.equal(await $('#capture').getAttribute('aria-pressed'),'true');
 await $('#apps [data-app=""]').click();
 await $('#access').selectOption('taps');
 assert.equal(await $('.entry').count(),Object.keys(taps).length);
 await $('#clear').click();
 const focused='uikit-search-typing';
 const queries=taps[focused].filter(t=>t.input);
 assert.equal(queries.length,33);
 if(taps[focused].some(t=>t.to==='uikit-keyboard-accents')&&taps['uikit-create-name']?.length){
   const plan=planner.tapPlan(taps,'uikit-home');
   assert.deepEqual(new Set(plan.ids),new Set(rows.filter(r=>r.build==='uikit').map(r=>r.id)));
   console.log('Every UIKitWeb entry is reachable from Home',plan.ids.length);
 }
 await page.goto(origin+'AppPath-Views.html#taps='+focused);
 await ready(focused);
 for(const [selector,value] of [['#tap-links',' '],['#tap-points','twi']]){
   const select=$(selector+' select');
   assert.equal(await select.count(),1);
   assert.equal(await select.locator('option').count(),queries.length+1);
   const target=queries.find(q=>q.input===value).to;
   if(value===' '){
     assert.equal(await select.locator('option[value="'+target+'"]').textContent(),'Enter one space');
     await capture('text-entry');
   }
   await select.selectOption(target);
   await ready(target);
   await $('#tap-retrace').click();
   await ready(focused);
   assert.equal(await $(selector+' select').inputValue(),'');
 }
 await page.goto(origin+'AppPath-Views.html#taps=project-dashboard');
 await ready('project-dashboard');
 await capture('swift');
 for(const width of [1101,1070,819,685,411,390,361,320]){
   await page.setViewportSize({width,height:width>=800?780:760});
   await page.waitForTimeout(430);
   const layout=await page.evaluate(()=>{
     const rect=s=>document.querySelector(s)?.getBoundingClientRect();
     const left=rect('#browse')?.width?rect('#browse'):rect('#app-name');
     const center=rect('#presentation');
     return {fit:document.documentElement.scrollWidth<=innerWidth+1&&center.height<=43,
       sep:center.left>=left.right-1&&center.right<=rect('#zoom').left+1&&center.bottom<rect('#frame').top-6};
   });
   await capture('tap-'+width);
   assert(layout.fit&&layout.sep,'Controls overlap at '+width);
 }
 await $('#tap-points button:visible').first().tap();
 await page.waitForFunction(()=>location.hash!=='#taps=project-dashboard');
 await $('#tap-retrace').click();
 await ready('project-dashboard');
 // The mobile drawer is closed on selection. Playing a route must keep
 // going after the first step, even if the layout changes mid-tour.
 await page.setViewportSize({width:390,height:844});
 await $('#tap-all').check();
 await $('#speed').selectOption('1500');
 await $('#play').tap();
 await page.waitForFunction(()=>Number(document.querySelector('#progress').value)>=3);
 assert.equal(await $('#play').getAttribute('aria-pressed'),'true');
 assert(await $('#index').isHidden());
 await page.setViewportSize({width:1080,height:840});
 await page.waitForFunction(()=>Number(document.querySelector('#progress').value)>=4);
 await $('#play').click();
 assert.equal(await $('#play').getAttribute('aria-pressed'),'false');
 await $('#tap-all').uncheck();
 await page.setViewportSize({width:320,height:680});
 await page.goto(origin+'AppPath-Views.html#taps='+focused);
 await ready(focused);
 await capture('text-entry-small');
 assert(await page.evaluate(()=>{
   const menu=document.querySelector('#tap-points select');
   const r=menu.getBoundingClientRect();
   return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===menu&&
     document.documentElement.scrollWidth<=innerWidth+1;
 }));
 if(process.argv.includes('--play')){
   await page.setViewportSize({width:1300,height:944});
   const home='uikit-home';
   const plan=planner.tapPlan(taps,home);
   assert(plan.ids.length>=9);
   await page.goto(origin+'AppPath-Views.html#taps='+home);
   await ready(home);
   await $('#speed').selectOption('1500');
   await page.evaluate(()=>{
     window.stops=[];
     const title=document.querySelector('#title');
     new MutationObserver(()=>window.stops.push(location.hash)).observe(title,{childList:true});
   });
   await $('#play').click();
   await page.waitForFunction(()=>window.stops.length>0);
   await $('#play').click();
   assert.equal(await $('#play').getAttribute('aria-pressed'),'false');
   const current=await page.evaluate(()=>window.stops.length);
   await page.waitForTimeout(2000);
   assert.equal(await page.evaluate(()=>window.stops.length),current);
   await $('#play').click();
   await page.waitForFunction(()=>document.querySelector('#tap-route').innerText.startsWith('Finished all '),
     null,{timeout:Math.max(180000,plan.steps.length*25000)});
   await ready(home);
   const stops=await page.evaluate(()=>window.stops);
   assert.deepEqual(stops,plan.steps.map(s=>'#taps='+s.to));
   assert.equal(await $('#play').getAttribute('aria-pressed'),'false');
   assert.equal(await $('#tap-retrace').isVisible(),false);
   assert.equal(await page.locator('#mount iframe').count(),0);
   await capture('finished');
   console.log('Visited',plan.ids.length,'linked views and retraced the paths in',stops.length,'steps');
 }
 assert.deepEqual(errors,[]);
 console.log({screens:Object.keys(taps).length,builds});
 writeFileSync(out+'/report.json',JSON.stringify({builds,screens:Object.keys(taps).length,errors})+'\n');
}catch(e){
 console.log(await page.evaluate(()=>[location.hash,document.querySelector('#title')?.textContent]));
 await capture('failed').catch(()=>{});
 throw e;
}finally{
 if(errors.length)console.log(errors);
 await browser.close();
}
