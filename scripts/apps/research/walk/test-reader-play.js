// Watch the outer UI and the actual chapter in PGMaps at each stop.
// Compare timeOrigin on the inner document to catch hidden app restarts.
import {chromium,webkit} from 'playwright-core';
import {resolve} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync,existsSync,renameSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromePath} from '../../../../src/runtimes/web.js';

const params=process.argv.slice(2),wk=params.includes('--webkit');
const origin=new URL(process.env.PREVIEW_URL||'http://127.0.0.1:4832/');
assert(['127.0.0.1','localhost','[::1]'].includes(origin.hostname));
const dir=resolve(process.env.PLAY_OUT||'dist/new/walk/'+(wk?'wk-':'')+'reader-play');
const index=JSON.parse(readFileSync('dist/new/walk/index.json'));
const books=new Map();
for(const row of index.rows.filter(r=>r.chapter)){
 if(!books.has(row.parent))books.set(row.parent,[]);
 books.get(row.parent).push(row);
}
const selected=params.filter(s=>!s.startsWith('--'));
const ids=selected.length?selected:params.includes('--all')?[...books.keys()]:
 ['project-example-prague','project-example-scrolly','project-air-quality-bylaws-bc','project-vital-connections-ferry'];
for(const key of ids)assert(books.get(key)?.length,'Unknown book '+key);
const file=dir+'/report.json',engine=wk?'WebKit':'Chromium';
mkdirSync(dir,{recursive:true});
const report=params.includes('--resume')&&existsSync(file)?JSON.parse(readFileSync(file)):{engine,results:{}};
assert.equal(report.engine,engine);
function save(){
 writeFileSync(file+'.tmp',JSON.stringify(report,null,2)+'\n',{mode:0o600});
 renameSync(file+'.tmp',file);
}
const browser=await (wk?webkit:chromium).launch({
 ...(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--mute-audio','--enable-unsafe-swiftshader']}),
 ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})
});
async function verify(page,rows,item){
 page.setDefaultTimeout(85000);
 page.on('pageerror',e=>item.errors.push(e.message.slice(0,120)));
 await page.route('**/*',r=>{
   const q=r.request(),url=q.url();
   if(['GET','HEAD','OPTIONS'].includes(q.method())&&q.resourceType()!=='media'&&
      (url.startsWith(origin.href)||/^(blob:|data:)/.test(url)||
      !q.isNavigationRequest()&&url.startsWith('https:')&&!url.includes('.mzstatic.com/')))return r.continue();
   return r.abort();
 });
 await page.goto(new URL('AppPath-Views.html#'+rows[0].id,origin).href,{waitUntil:'domcontentloaded'});
 await page.locator('#book').click();
 await page.locator('#kind').selectOption('Chapter');
 assert.equal(await page.locator('#book').textContent(),'Show all stories');
 await page.locator('#speed').selectOption('1500');
 // Record each stop even if the test host misses a frame.
 await page.evaluate(()=>{
   window.trace=[];
   const slot=document.querySelector('#mount');
   new MutationObserver(()=>{
     const ready=slot.dataset.state;
     if(!['ready','manual'].includes(ready))return;
     const shell=slot.querySelector('iframe')?.contentDocument;
     const phone=shell?.querySelector('#left iframe')?.contentDocument;
     const id=location.hash.slice(1).replace(/^live=/,'');
     if(window.trace.at(-1)?.id===id)return;
     const el=key=>phone?.querySelector('[data-testid="story-'+key+'"]');
     const index=Number(phone?.documentElement.dataset.chapter);
     const article=el('narrative')?.getBoundingClientRect(),chapter=el('chapter-'+(index-1))?.getBoundingClientRect();
     window.trace.push({id,ready,index,time:performance.now(),origin:phone?.defaultView.performance.timeOrigin,
       delta:article&&chapter?Math.round(chapter.top-article.top):null,
       narrative:article&&Math.round(article.height),height:chapter&&Math.round(chapter.height),
       title:el('chapter-'+(index-1))?.innerText.trim().split('\n')[0].slice(0,70),
       font:phone?.documentElement.dataset.appFont,guides:phone?.documentElement.dataset.guides,
       project:phone?.defaultView.previewRoute,
       reader:el('tab-0')?'tabs':el('step-0')?'pages':el('expand')?'panel':'article'});
   }).observe(slot,{attributes:true,attributeFilter:['data-state']});
 });
 await page.locator('#live').click();
 if(rows.length>1)await page.locator('#play').click();
 for(const [i,row] of rows.entries()){
   await page.waitForFunction(i=>window.trace.length>i,i,{timeout:236000});
   const step=await page.evaluate(i=>window.trace[i],i);
   item.stops.push(step);
   console.log(item.id,i+1,step.reader,step.ready,step.delta,Math.round(step.time/100)/10+'s');
   assert.equal(step.id,row.id);
   assert.equal(step.ready,'ready');
   assert.equal(step.index,row.chapter);
   assert.equal(step.project,row.parent);
   assert.equal(step.font,'sf-pro');
   assert(step.narrative>75&&step.height>15&&Number.isFinite(step.delta)&&Math.abs(step.delta)<6);
   assert.equal(step.origin,item.stops[0].origin,'PGMaps restarted while reading');
 }
 assert.equal(await page.locator('#play').getAttribute('aria-pressed'),'false');
 assert.deepEqual(item.errors,[]);
}
try{
 for(const id of ids){
   if(report.results[id]?.passed&&report.results[id]?.stops.length===books.get(id).length)continue;
   const item={id,passed:false,errors:[],stops:[]};
   console.log('Opening',id);
   const page=await browser.newPage({viewport:{width:1240,height:1010},hasTouch:true,permissions:[],locale:'en-CA'});
   try{await verify(page,books.get(id),item);item.passed=true}
   catch(e){
     item.error=e.message.slice(0,250);
     console.log('Review',id,item.error);
   }
   if(!item.passed||params.includes('--capture'))
     await page.screenshot({path:dir+'/'+id+'.png',scale:'css',timeout:26000}).catch(()=>{});
   await page.close();
   report.results[id]=item;save();
 }
 const passed=ids.filter(id=>report.results[id].passed);
 console.log(passed.length,'of',ids.length,'stories,',passed.reduce((n,id)=>n+books.get(id).length,0),'chapters');
 if(passed.length!==ids.length)process.exitCode=1;
}finally{await browser.close()}
