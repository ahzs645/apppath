// Play all recorded actions in each build through the screen browser. The
// test clock shortens only the interval after a successful image decode.
import {chromium,webkit} from 'playwright-core';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromePath} from '../../../../src/runtimes/web.js';
import planner from './tap-plan.cjs';

const wk=process.argv.includes('--webkit');
const origin=new URL(process.env.PREVIEW_URL||'http://127.0.0.1:4832/');
assert(['localhost','127.0.0.1','[::1]'].includes(origin.hostname));
const out=process.env.WALK_TEST_OUT||'dist/new/walk/'+(wk?'tours-wk':'tours');
mkdirSync(out,{recursive:true});
const browser=await (wk?webkit:chromium).launch(
 wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath()});
const page=await browser.newPage({viewport:{width:1300,height:980},hasTouch:true});
page.setDefaultTimeout(105000);
const errors=[],report={};
page.on('pageerror',e=>errors.push(e.message.slice(0,120)));
await page.route('**/*',r=>{
 const url=r.request().url();
 if(url.startsWith(origin+'AppPath-Views.html')||url.startsWith('blob:')||url.startsWith('data:'))return r.continue();
 errors.push('Unexpected request');return r.abort();
});
const $=s=>page.locator(s);
const capture=key=>page.screenshot({path:out+'/'+key+'.png',fullPage:true,timeout:55000});
const url=id=>new URL('AppPath-Views.html#tour='+id,origin).href;
try{
 await page.goto(url('uikit-home'),{waitUntil:'domcontentloaded'});
 const {rows,taps}=await page.evaluate(()=>{
   const {rows,taps}=JSON.parse(document.querySelector('#manifest').textContent);
   return {rows,taps};
 });
 const picked=process.argv.slice(2).filter(v=>!v.startsWith('--'));
 let first=true;
 for(const build of ['uikit','release','project','current']){
   if(picked.length&&!picked.includes(build))continue;
   const keys=rows.filter(r=>r.build===build).map(r=>r.id);
   const start={'uikit':'uikit-home','release':'release-dashboard',project:'project-dashboard'}[build]||keys.find(id=>taps[id]);
   assert(taps[start]?.length,build+' needs a starting capture');
   const plan=planner.tapTour(taps,start,keys);
   assert.equal(plan.total,keys.reduce((n,id)=>n+(taps[id]?.length||0),0));
   if(!first||build!=='uikit')await page.goto(url(start),{waitUntil:'domcontentloaded'});
   await page.waitForFunction(id=>location.hash==='#tour='+id&&document.querySelector('#tap-all')?.checked&&
     document.querySelector('#screen')?.naturalHeight>580,start);
   await $('#tap-all').uncheck();
   assert.equal(new URL(page.url()).hash,'#taps='+start);
   await $('#tap-all').check();
   assert.equal(new URL(page.url()).hash,'#tour='+start);
   assert.equal(await $('#progress').getAttribute('aria-label'),'Tour position');
   assert.equal(Number(await $('#progress').getAttribute('max')),plan.steps.length+1);
   const boundary=plan.steps.findIndex(s=>s.restart);
   if(boundary>0){
     await $('#progress').evaluate((bar,n)=>{
       bar.value=String(n);
       bar.dispatchEvent(new Event('input',{bubbles:true}));
     },boundary+2);
     assert.equal(new URL(page.url()).hash,'#tour='+plan.steps[boundary].to);
     assert(await $('#tap-retrace').isHidden());
     await $('#prev').click();
     assert.equal(new URL(page.url()).hash,'#tour='+plan.steps[boundary].from);
     await $('#next').click();
     assert.equal(new URL(page.url()).hash,'#tour='+plan.steps[boundary].to);
     await $('#screen').evaluate(el=>el.ownerDocument.activeElement.blur());
     await page.keyboard.press('Home');
     assert.equal(new URL(page.url()).hash,'#tour='+start);
     assert(await $('#prev').isDisabled());
   }
   await capture(build+'-start');
   if(!wk){
     const download=page.waitForEvent('download');
     await $('#tap-download').click();
     const item=await download;
     const data=JSON.parse(readFileSync(await item.path(),'utf8'));
     assert.deepEqual(data.playback,plan.steps);
     assert.deepEqual(data.views.map(v=>v.id),plan.ids);
   }
   await page.evaluate(()=>{
     window.visited=[];
     window.observer=new MutationObserver(()=>{
       window.visited.push([location.hash,document.querySelector('#tap-retrace').hidden]);
     });
     window.observer.observe(document.querySelector('#title'),{childList:true});
   });
   console.log('Start',build,plan.total,'actions',plan.ids.length,'views');
   if(first){
     await $('#speed').selectOption('1500');
     await $('#play').tap();
     await page.waitForFunction(()=>window.visited.length>0);
     await $('#play').click();
     await page.waitForFunction(()=>document.querySelector('#play').ariaPressed==='false');
     const before=await page.evaluate(()=>window.visited.length);
     await page.waitForTimeout(1740);
     assert.equal(await page.evaluate(()=>window.visited.length),before);
     await capture('paused');
     first=false;
   }
   await $('#speed').evaluate(e=>{
     if(!e.querySelector('option[value="45"]'))e.append(new Option('Test','45'));
     e.value='45';
   });
   await $('#play').click();
   for(let n=0;n<plan.steps.length;n+=40){
     const pending=Math.min(plan.steps.length,n+40);
     await page.waitForFunction(count=>window.visited.length>=count,pending,{timeout:300000});
     console.log(build,'visited',pending,'of',plan.steps.length);
   }
   await page.waitForFunction(()=>document.querySelector('#tap-route').textContent.startsWith('Finished · ')&&
     document.querySelector('#screen').naturalHeight>580);
   const visits=await page.evaluate(()=>{window.observer.disconnect();return window.visited});
   assert.deepEqual(visits.map(([hash])=>hash),plan.steps.map(s=>'#tour='+s.to));
   for(const [i,step] of plan.steps.entries())if(step.restart)assert(visits[i][1],'History crossed a path boundary');
   assert.equal(await $('#mount iframe').count(),0);
   assert.equal(await $('#lost').isVisible(),false);
   assert.equal(await $('#play').getAttribute('aria-pressed'),'false');
   assert(await $('#next').isDisabled());
   assert.equal(await $('#progress').inputValue(),String(plan.steps.length+1));
   assert.deepEqual(errors,[]);
   report[build]={start,actions:plan.total,views:plan.ids.length,restarts:plan.steps.filter(s=>s.restart).length};
   await capture(build+'-end');
   console.log('Verified',build,report[build]);
   writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
 }
 assert(Object.keys(report).length);
 await page.setViewportSize({width:320,height:780});
 await page.goto(url('uikit-home'));
 await page.waitForFunction(()=>location.hash==='#tour=uikit-home'&&document.querySelector('#tap-all').checked);
 await $('#tap-scope').scrollIntoViewIfNeeded();
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await capture('narrow');
 assert.deepEqual(errors,[]);
} catch(error){
 console.error(errors,await page.evaluate(()=>[location.hash,document.querySelector('#tap-route')?.innerText]).catch(()=>null));
 await capture('failure').catch(()=>{});
 throw error;
}finally{await browser.close()}
