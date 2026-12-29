// Open PGMaps destinations in the real Screen Browser. Every selection must
// start a new app, reach its requested content and finish drawing the maps.
// Use test-launch.js for the extra multi-action paths and live.js for tabs.
import {chromium,webkit} from 'playwright-core';
import {writeFileSync,existsSync,readFileSync,mkdirSync,renameSync} from 'node:fs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {chromePath} from '../../../../src/runtimes/web.js';
import {marker} from '../../pgmaps/markers.js';
import {observeMaps} from '../../pgmaps/map-ready.js';

const params=process.argv.slice(2),wk=params.includes('--webkit');
const keys=params.filter(p=>!p.startsWith('--'));
const origin=new URL(process.env.PREVIEW_URL||'http://127.0.0.1:4832/');
assert(['localhost','127.0.0.1','[::1]'].includes(origin.hostname),'Use the private preview on loopback');
const url=new URL('AppPath-Views.html',origin);
const dir=resolve(process.env.SWEEP_OUT||'dist/new/walk/'+(wk?'webkit-':'')+'sweep');
mkdirSync(dir,{recursive:true,mode:0o700});
const file=dir+'/results.json';
const engine=wk?'WebKit':'Chromium';
const result=params.includes('--resume')&&existsSync(file)?
 JSON.parse(readFileSync(file,'utf8')):{engine,visits:{}};
assert.equal(engine,result.engine);
const save=()=>{
 writeFileSync(file+'.tmp',JSON.stringify(result,null,2)+'\n',{mode:0o600});
 renameSync(file+'.tmp',file);
};
const browser=await (wk?webkit:chromium).launch({
 ...(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader','--mute-audio']}),
 ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})
});
const groups={
 routes:r=>!r.parent,
 chapters:r=>r.kind==='Chapter',
 'full-maps':r=>r.parent&&r.kind==='Map',
 projects:r=>r.kind==='Project',
 shortcuts:r=>!!r.via,
};
let page,seen=0,errors=[],remote=new Set();
async function open(id='explore'){
 if(page)await page.close().catch(()=>{});
 page=await browser.newPage({viewport:{width:1300,height:1070},hasTouch:true,permissions:[],locale:'en-CA'});
 page.setDefaultTimeout(180000);
 seen=0;
 await observeMaps(page,true);
 page.on('pageerror',e=>errors.push(e.message.slice(0,180)));
 page.on('dialog',d=>d.dismiss());
 page.on('response',r=>{
   if(r.status()<400)return;
   const u=new URL(r.url());
   if(u.origin===origin.origin)errors.push(r.status()+' '+u.pathname);
   else remote.add(r.status()+' '+u.hostname);
 });
 await page.route('**/*',r=>{
   const req=r.request(),href=req.url();
   if(!['GET','HEAD','OPTIONS'].includes(req.method())||req.resourceType()==='media')return r.abort();
   if(href.startsWith(origin.href)||/^(data:|blob:)/.test(href))return r.continue();
   if(href.startsWith('https:')&&!href.includes('.mzstatic.com/')&&
      (!req.isNavigationRequest()||new URL(href).hostname==='pgmaps.ahmadjalil.com'))return r.continue();
   return r.abort();
 });
 await page.goto(url.href+'#'+id,{waitUntil:'domcontentloaded',timeout:85000});
 await page.waitForFunction(()=>document.querySelector('#screen')?.naturalHeight>550);
}
async function verify(row,item){
 const {id,via,parent,chapter,title,subtitle,kind,contents}=row;
 const el=page.locator('.entry[data-id="'+id+'"]');
 if(!await el.getAttribute('aria-current'))await el.click({timeout:110000});
 if(await page.locator('#live').getAttribute('aria-pressed')!=='true')await page.locator('#live').click();
 await page.waitForFunction(id=>location.hash.slice(1).replace(/^live=/,'')===id&&
   document.querySelector('#mount iframe')?.dataset.key===id&&
   ['manual','ready'].includes(document.querySelector('#mount').dataset.state),id,
   {timeout:id.startsWith('ski-last-spike')?475000:310000,polling:250});
 const frame=page.frameLocator('#mount iframe').locator('#left .surface iframe');
 assert.equal(await page.frameLocator('#mount iframe').locator('.surface iframe').count(),1);
 const phone=await (await frame.elementHandle()).contentFrame();
 assert(phone,'App not mounted');
 item.status=await page.locator('#mount').getAttribute('data-state');
 const online=id.startsWith('online-');
 if(online){
   const workspace=phone.locator('iframe[title="PGMaps online workspace"]');
   const remote=await (await workspace.elementHandle()).contentFrame();
   assert(remote,'Workspace frame missing');
   await remote.waitForFunction(()=>document.body.innerText.trim().length>50,null,{timeout:35000});
   const source=new URL(remote.url());
   assert.equal(source.origin,'https://pgmaps.ahmadjalil.com');
   item.workspace=source.pathname;
   assert.doesNotMatch(await remote.locator('body').innerText(),/Page not found|Application error/i);
 }
 const screen=async()=>phone.evaluate(({id,via,parent,chapter,title,subtitle,kind,marker,contents})=>{
   const byId=id=>document.querySelector('[data-testid="'+id+'"]');
   const label=key=>byId('story-'+key);
   const rect=el=>el?.getBoundingClientRect();
   const body=document.body.innerText;
   const top=body.slice(0,420);
   const data=document.documentElement.dataset;
   const maps=window.readPreviewMaps?.(true)||[];
   const sheet=document.querySelector('.pg-sheet');
   const nav=sheet?.querySelector('[data-ios-navigation]');
   const glyphs=Array.from(document.querySelectorAll('img[data-icon]'));
   const output={
     font:data.appFont,route:window.previewRoute,shortcut:data.shortcut,waitingFor:data.previewWaiting,
     width:innerWidth,height:innerHeight,engine:window.appPathUIKit?.name,
     glass:document.querySelectorAll('[data-ios-sampled=true],.ap-frost:not([hidden])').length,
     labels:document.querySelectorAll('canvas[data-uikit=UILabel]').length,
     overflow:nav?nav.scrollWidth-nav.clientWidth:0,
     offscreen:nav?Array.from(nav.querySelectorAll('button[data-bar-item]')).some(el=>{
       const r=rect(el);return r.width>0&&(r.left<-.5||r.right>innerWidth+.5);
     }):false,
     fallback:[...new Set(glyphs.filter(n=>n.dataset.fallback).map(n=>n.dataset.icon))],
     maxIcon:Math.max(0,...glyphs.map(n=>Math.round(rect(n).height))),
     busy:window.previewBusy?.()||/Loading…|Loading\.\.\./i.test(top),
     failure:/PGMaps couldn’t display|Table unavailable|could not start|is not a function|Project unavailable|Couldn.t load (this |the )?(guide|project|story)|Unsupported project source|Unknown publication source|Unknown IEA source|Retry map/i.test(body),
     maps,canvas:document.querySelectorAll('.maplibregl-canvas').length,landmark:false,
   };

   if(contents){
     const active=[...document.querySelectorAll('dialog[open] [role=menu] button')].filter(el=>
       el.querySelector('[data-icon="checkmark"],[data-symbol="checkmark"]'));
     output.book=active.length===1?active[0].textContent.trim():'';
     output.menu=Number(data.contents);
     output.landmark=output.menu===contents&&output.book.startsWith(contents+' · ')&&!!label('chapters');
   }else if(chapter){
     const article=rect(label('narrative')),block=rect(label('chapter-'+(chapter-1)));
     output.chapterTop=article&&block?Math.round(block.top-article.top):null;
     output.landmark=!!(article&&block&&article.height>75&&article.height<innerHeight&&
       block.height>15&&Math.abs(output.chapterTop)<6&&body.includes(subtitle));
   }else if(parent){
     output.landmark=id.endsWith('--flat')?body.includes('Drag to pan.')&&!body.includes('Auto-rotate'):
       label('mode')?.ariaLabel==='Story'&&!byId('result-0');
   }else if(kind==='Project'){
     output.landmark=!byId('result-0')&&body.includes(title)&&!!(label('mode')||
       (document.querySelector('[data-ios-navigation] [aria-label="Close"]')||body.includes('Done'))&&body.length>210);
     if(id==='project-iea-data-centres')
       output.landmark=output.landmark&&body.includes('413 hub records')&&maps.some(m=>m.overlays);
   }else if(via)output.landmark=data.shortcut==='ready';
   else if(id.startsWith('online-'))output.landmark=!!document.querySelector('iframe[title="PGMaps online workspace"]');
   else if(marker)output.landmark=marker[0]==='@'?!!rect(byId(marker.slice(1)))?.width:body.includes(marker);
   else output.landmark=Array.from(document.querySelectorAll('[aria-label]')).some(e=>
     e.ariaLabel?.startsWith(title+'. ')&&!/loading/i.test(e.ariaLabel));
   output.failure||=/The source took too long|The campus map took too long|Could not load terrain|Couldn[’']t load both maps\./.test(body);
   if(id.startsWith('ski-last-spike')){
     const widget=document.querySelector('iframe[data-widget=SkiRide]');
     const canvas=widget?.contentDocument?.querySelector('canvas.ride-canvas');
     output.widget=widget?.dataset.widget;
     output.widgetVisible=!!(widget?.sandbox.contains('allow-scripts')&&canvas?.width&&canvas.height&&
       canvas.clientWidth&&canvas.clientHeight);
     const panel=document.querySelector('.pg-sheet[aria-label="Ride options"]');
     output.landmark&&=output.widgetVisible&&(id==='ski-last-spike'?
       !!document.querySelector('[aria-label="Pause ride"]'):id.endsWith('-paused')?
       !!byId('ride-resume'):panel?.dataset.detent===(id.endsWith('-expanded')?'large':'medium'));
   }
   if(id==='open-cloudburst'||(via||id)==='open-unbc'){
     const cloud=id==='open-cloudburst';
     const widget=document.querySelector('iframe[data-widget='+(cloud?'TerrainDOM':'IndoorDOM')+']');
     const owner=widget?.contentDocument;
     output.widget=widget?.dataset.widget;
     output.canvases=owner?[...owner.querySelectorAll('canvas')].filter(c=>c.width&&c.height&&c.clientHeight>100).length:0;
     output.widgetVisible=!!(widget?.sandbox.contains('allow-scripts')&&rect(widget).width&&rect(widget).height);
     output.landmark&&=output.widgetVisible&&(cloud?
       !!(output.canvases&&/[\d,.]+\s+m\s+–\s+[\d,.]+\s+m\b/.test(body)):
       (id==='unbc-follow'?
         !!byId('indoor-maneuver')&&!!byId('indoor-next')&&/Step 1 of \d+/.test(body):
         !!byId('indoor-legend'))&&!/Opening (UNBC|floor)/.test(body));
   }
   if(!output.landmark||output.busy||output.failure)output.text=top.slice(0,220);
   return output;
 },{id,via,parent,chapter,title,subtitle,kind,marker:marker[id],contents});
 const needsMap=kind==='Project'||parent||id.startsWith('mode-')||['explore','forecast'].includes(id);
 const good=s=>s.landmark&&!s.busy&&(!needsMap||s.canvas)&&
   (!s.maps.length||s.maps.every(m=>m.ready&&m.quiet>400)&&s.maps.some(m=>m.features));
 const start=Date.now();
 let state=await screen();
 // The outer watchdog can fire during the last expensive map paint. Only
 // accept a later ready signal for the same live screen and frame.
 if(item.status==='manual'&&good(state)){
   item.status=await page.evaluate(id=>{
     const mount=document.querySelector('#mount');
     const key=location.hash.slice(1).replace(/^live=/,'');
     return key===id&&mount.querySelector('iframe')?.dataset.key===id?mount.dataset.state:'changed';
   },id);
 }
 while(item.status==='ready'&&!good(state)&&Date.now()-start<31000){
   await page.waitForTimeout(500);
   state=await screen();
 }
 Object.assign(item,state);
 assert.equal(item.status,'ready',item.waitingFor?'App stopped at '+item.waitingFor:'App did not report ready');
 assert.equal(item.route,via||parent||id);
 assert.equal(item.font,'sf-pro');
 assert.equal(item.engine,'UIKitWeb');
 assert.deepEqual([item.width,item.height],[402,874]);
 assert(!item.failure,'Error shown');
 assert(item.landmark,'The requested destination is not visible');
 assert(good(item),'Map or project data did not settle');
 if(!wk)assert.equal(item.maps.length,item.canvas,'Map observer missing');
 assert(!item.overflow&&!item.offscreen,'Navigation is clipped');
 assert.deepEqual(item.fallback,[]);
 assert(item.maxIcon<80,'Stretched icon');
 if(contents){
   assert.equal(item.book,row.heading);
   const ring=()=>phone.evaluate(()=>{
     const el=document.activeElement;
     const focus=el.closest('dialog[open] [role=menu] button');
     if(!focus)return null;
     const style=getComputedStyle(focus);
     return {label:focus.textContent.trim(),visible:style.outlineStyle!=='none'&&parseFloat(style.outlineWidth)>0};
   });
   const initial=await ring();
   assert.equal(initial?.visible,false,'Unexpected focus ring on automatic launch');
   await page.screenshot({path:dir+'/'+id+'.png',scale:'css',timeout:50000});
   await page.keyboard.press('ArrowDown');
   const next=await ring();
   assert.equal(next?.visible,true,'Keyboard focus ring missing');
   assert.notEqual(initial.label,next.label);
   item.focusMoved=true;
   await page.keyboard.press('Escape');
   await phone.waitForFunction(n=>{
     const el=k=>document.querySelector('[data-testid="story-'+k+'"]');
     const panel=el('narrative')?.getBoundingClientRect(),text=el('chapter-'+(n-1))?.getBoundingClientRect();
     return !document.querySelector('dialog[open]')&&panel&&text&&Math.abs(panel.top-text.top)<6;
   },contents,{timeout:46000});
   item.closed=true;
 }
 assert.deepEqual(errors,[]);
}
try{
 await open();
 const data=await page.evaluate(()=>JSON.parse(document.querySelector('#manifest').textContent));
 const menus=params.includes('--contents');
 const pg=data.rows.filter(r=>r.app==='PGMaps'&&r.build==='current'&&r.direct&&
   (menus?r.contents:r.kind!=='Interaction'));
 if(menus)assert(pg.length,'Build with WALK_VERIFY_ALL=1 and record chapter taps first');
 else assert.equal(pg.filter(groups.routes).length,data.stats.pgRoutes);
 for(const key of keys)assert(Object.hasOwn(groups,key)||pg.some(r=>r.id===key),'Unknown key '+key);
 const rows=pg.filter(row=>!keys.length||keys.some(key=>key===row.id||Object.hasOwn(groups,key)&&groups[key](row)));
 const starts=Date.now();
 let failed=0,reused=0;
 for(const row of rows){
   if(!browser.isConnected())throw Error('Browser closed. Continue with --resume.');
   const {id,url}=row;
   const old=result.visits[id];
   const widget=id==='open-cloudburst'||(row.via||id)==='open-unbc';
   if(old?.url===url&&old.passed&&(!widget||old.widgetVisible)&&(!menus||old.focusMoved)&&params.includes('--resume')){reused++;continue}
   const item={id,url,kind:row.kind,passed:false};
   const begin=Date.now();
   errors=[];remote.clear();
   console.log('Opening',id);
   try{
     if(!page||seen>=14)await open(id);
     await verify(row,item);
     item.passed=true;
     seen++;
   }catch(error){
     if(!browser.isConnected())throw error;
     item.error=error.message.replace(/\x1b\[[0-9;]*m/g,'').slice(0,400);
     if(errors.length)item.errors=errors.slice(0,6);
     failed++;
   }
   item.ms=Date.now()-begin;
   if(remote.size)item.network=Array.from(remote).slice(0,8);
   if(!item.passed||params.includes('--capture')&&!row.contents)
      await page?.screenshot({path:dir+'/'+id+'.png',scale:'css',timeout:24000}).catch(()=>{});
   if(!item.passed){await page?.close().catch(()=>{});page=null}
   result.visits[id]=item;
   save();
   console.log(item.passed?'Verified':'Review',id,item.ms+'ms',item.error||'');
 }
 console.log({paths:rows.length,passed:rows.length-failed,reused,failed,seconds:Math.round((Date.now()-starts)/1000)});
 if(failed)process.exitCode=1;
}finally{await browser.close()}
