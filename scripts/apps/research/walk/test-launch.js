// Replay compiled paths from the same origin and through the same mechanism
// as Live. A fresh sandboxed app is created for each case. The parent only
// retains compressed immutable resources. No browser storage is carried over.
// For the two Swift walkthroughs --require-png also captures each successful
// launch, checks its dimensions and pixels, and records its digest. Use the
// same flag with verify-swift.js to validate a folder again offline.
import {chromium,webkit} from 'playwright-core';
import {mkdirSync,writeFileSync,renameSync,existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {chromePath} from '../../../../src/runtimes/web.js';
import {observeMaps,settleMaps} from '../../pgmaps/map-ready.js';
import {tapSwift} from '../../test-binder.js';
import source from './launches.cjs';
import {pgState} from './pg-state.js';
import {sheetFrame} from './tcger-sheet.js';
import {swiftLabels} from './launch-swift.js';
import {checkSwiftEvidence,swiftCameraSize,swiftCaptures,swiftPNG} from './swift-evidence.js';
import scanMatch from './scan-match.cjs';
import money from './tcger-prices.cjs';
import {checkControls,checkPosition,counterpart} from './uikit-state.js';

const origin=new URL(process.env.PREVIEW_URL||'http://127.0.0.1:4834/');
assert(['localhost','127.0.0.1','[::1]'].includes(origin.hostname));
const args=process.argv.slice(2);
const wk=args.includes('--webkit'),all=args.includes('--probe');
const requirePNG=args.includes('--require-png');
const root=resolve(process.env.LAUNCH_OUT||'dist/new/walk/launch-'+(wk?'wk':'chrome'));
mkdirSync(root,{recursive:true});
const {known}=source.launches({probe:all});
const ui=new Map((source.read('uikit/checks').visits||[]).map(v=>[v.id,v]));
const navigation=source.read('uikit-navigation/verified');
for(const {id} of navigation.screens||[])ui.set(id,navigation.evidence[id]);
const queries=source.read('uikit-search/verified');
for(const {id} of queries.screens||[])ui.set(id,queries.evidence[id]);
const picks=source.read('uikit-picks/verified');
for(const {id} of picks.screens||[])ui.set(id,picks.evidence[id]);
const pg=new Map(Object.values(source.read('pgmaps/walk')).flatMap(v=>v.captures.map(c=>[c.screen.id,c])));
const swift=swiftCaptures(source.read('tcger/checks'));
const names=args.filter(a=>!a.startsWith('--'));
const rows=known.filter(r=>r.active&&(!names.length||names.some(key=>r.id===key||r.build===key)));
const report={engine:wk?'WebKit':'Chromium',items:[]};
const previous=new Map();
const requested=new Set(rows.map(row=>row.id));
const retained=[];
if(args.includes('--resume')&&existsSync(root+'/results.json')){
  const old=JSON.parse(readFileSync(root+'/results.json','utf8'));
  assert.equal(report.engine,old.engine,'Use a separate result folder for each browser');
  for(const entry of old.items){
    // Old label-only passes cannot be carried forward by a targeted retry.
    if(entry.passed&&!scanMatch.currentMatchCapture(entry,root))continue;
    if(!requested.has(entry.id)){
      // A targeted retry must not discard successful cases in the same
      // folder. A changed recipe still invalidates its own evidence.
      if(known.some(row=>row.id===entry.id&&row.token===entry.token))retained.push(entry);
      continue;
    }
    const needsShell=args.includes('--shared')&&['project','release'].includes(entry.build);
    if(entry.passed&&!entry.icons?.length&&(!needsShell||entry.shared===true)&&
       rows.some(row=>row.id===entry.id&&row.build===entry.build&&row.token===entry.token)){
      if(swift.has(entry.id)){
        try{
          if(entry.id!==entry.build+'-dashboard'&&entry.state!=='ready')continue;
          checkSwiftEvidence(entry,swift.get(entry.id));
          if(requirePNG){
            // A legacy PNG may pass an offline review, but only a fresh
            // launch can associate its digest with this exact browser run.
            if(!entry.picture)continue;
            swiftPNG(entry,readFileSync(resolve(root,entry.id+'.png')));
          }
        }catch{continue} // Revisit passes missing foreground, camera or requested PNG evidence.
      }
      previous.set(entry.id,entry);
      report.items.push(entry);
    }
  }
}
const store=()=>{
  writeFileSync(root+'/results.next',JSON.stringify({...report,items:[...retained,...report.items]},null,2)+'\n',{mode:0o600});
  renameSync(root+'/results.next',root+'/results.json');
};
assert(rows.length,'No matching destinations');
const browser=await (wk?webkit:chromium).launch({
 ...(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader','--mute-audio']}),
 ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})
});
const wrapper=new URL('jump-test',origin).href;
let page,shell,errors=[],warnings=[],blocked=[];
let companionRequests=0,previousSharedBuild;
const allowOnline=rows.some(r=>r.build==='current');
async function reset(w,h){
 if(page)await page.close();
 previousSharedBuild=null;
 page=await browser.newPage({viewport:{width:w,height:h},colorScheme:'light',hasTouch:true,permissions:[],locale:'en-CA'});
 page.on('request',req=>{
   if(/\/TCGer-(Store|SF)\.html\?asset=[0-9a-f]{64}$/.test(req.url()))companionRequests++;
 });
 page.setDefaultTimeout(92000);
 page.on('pageerror',e=>errors.push(e.message.slice(0,185)));
 page.on('console',m=>{
   if(m.type()==='warning'&&m.text().includes('Use the listed steps'))warnings.push(m.text().slice(0,180));
 });
 await observeMaps(page,true);
 await page.route('**/*',r=>{
   const req=r.request(),url=req.url();
   if(url===wrapper)return r.fulfill({contentType:'text/html',body:
     '<style>body{margin:0}iframe{display:block;border:0;width:100vw;height:100vh}</style><iframe title="Phone"></iframe>'});
   if((/^(blob:|data:)/.test(url)||url.startsWith(origin.href))&&['GET','HEAD'].includes(req.method()))return r.continue();
   if(allowOnline&&url.startsWith('https:')&&!url.includes('.mzstatic.com/')&&!req.isNavigationRequest()&&
       ['GET','HEAD','OPTIONS'].includes(req.method())&&req.resourceType()!=='media')return r.continue();
   blocked.push([req.method(),new URL(url).origin]);
   return r.abort();
 });
 await page.goto(wrapper);
 shell=await (await page.locator('iframe').elementHandle()).contentFrame();
}
async function checkUIKit(frame,id,item){
 const desired=ui.get(id);
 assert(desired,id);
 const state=await frame.evaluate(()=>{
   const app=document.getElementById('app');
   const visible=el=>el&&!el.hidden&&el.getBoundingClientRect().height>0;
   const kb=document.querySelector('.ap-keyboard'),bar=document.querySelector('.ap-tabs');
   const create=app.querySelector('button[aria-label="Create"]');
   return {selected:visible(bar)?bar.querySelector('[aria-selected=true]')?.ariaLabel:null,
     query:app.querySelector('input[aria-label="Search cards or binders"]')?.value,
     pricing:app.querySelector('[aria-label="Show pricing"]')?.ariaChecked,
     disabled:create?.matches(':disabled,[aria-disabled=true]'),
     fields:Object.fromEntries(Array.from(app.querySelectorAll('input[aria-label],textarea[aria-label]'))
       .filter(el=>['Binder Name','Description (optional)'].includes(el.ariaLabel))
       .map(el=>[el.ariaLabel,el.value])),
     labels:[...app.querySelectorAll('[aria-label]')].map(el=>el.ariaLabel).filter(Boolean),
     keyboard:visible(kb)?kb.dataset.mode:null,errors:window.__swiftuiwebGL?.errors||[]};
 });
 const expected=desired.labels;
 item.labelCount=state.labels.length;
 item.tab=state.selected;
 item.keyboard=state.keyboard;
 item.missing=expected.filter(text=>!state.labels.includes(text));
 item.extra=state.labels.filter(text=>!expected.includes(text));
 assert.deepEqual(state.errors,[]);
 assert.deepEqual(item.missing,[]);
 assert.deepEqual(item.extra,[]);
 assert.equal(state.labels.length,expected.length);
 assert.equal(state.selected,desired.selected);
 assert.equal(state.keyboard,desired.keyboard);
 checkControls(state,desired);
 if(desired.picks){
   const names=picks.cards.map(c=>c.name);
   assert.deepEqual(state.labels.filter(t=>names.includes(t)),desired.rows.map(r=>r.name),'Sample card order');
   assert.deepEqual(state.labels.filter(t=>/^[12]$/.test(t)),desired.rows.map(r=>String(r.copies)),'Copy counts');
   item.picks=desired.picks;
 }
 if(counterpart.has(id))
   item.position=checkPosition(await page.screenshot({scale:'css',timeout:50000}),id,ui,source.directory);
}
async function returnUIKit(frame,id,item){
 const destination=ui.get(id)?.back;
 if(!destination)return;
 const control=item.tab?'‹ Back':'Cancel';
 const node=frame.locator('#app button[aria-label="'+control+'"]');
 assert.equal(await node.count(),1);
 if(args.includes('--capture'))
   await page.screenshot({path:root+'/'+id+'.png',scale:'css',timeout:30000});
 await tapSwift(page,frame,control);
 const expected=ui.get(destination);
 assert(expected,'Missing return state '+destination);
 await frame.waitForFunction(({labels,tab})=>{
   const current=[...document.querySelectorAll('#app [aria-label]')].map(el=>el.ariaLabel).filter(Boolean);
   const bar=document.querySelector('.ap-tabs');
   return !bar?.hidden&&bar?.querySelector('[aria-selected=true]')?.ariaLabel===tab&&
     current.length===labels.length&&current.every((s,i)=>s===labels[i]);
 },{labels:expected.labels,tab:expected.selected},{timeout:30000});
 item.returned=destination;
}
async function checkMap(frame,id,item){
 const desired=pg.get(id);
 assert(desired,id);
 let settled=await settleMaps(frame,'walk');
 if(settled.review)settled=await settleMaps(frame,'walk');
 const state=await frame.evaluate(pgState);
 item.active=state.active;
 item.visibleWidgets=state.visibleWidgets;
 item.values=state.values;
 item.sheet=state.sheet;
 item.widgets=state.widgets;
 item.labels=state.labels;
 item.missing=(desired.controls||[]).filter(id=>!state.controls.includes(id));
 item.maps=settled.maps.length;
 assert.equal(!!settled.loading,false);
 assert(settled.maps.every(m=>m.ready),'Map not ready');
 assert.equal(item.maps,desired.maps.length);
 assert.equal(state.sheet?.[0],desired.sheet?.[0]);
 if(desired.sheet)assert(state.sheet.slice(1).every((v,i)=>Math.abs(v-desired.sheet[i+1])<=3),'Sheet moved');
 if(desired.active)assert.deepEqual(state.active,desired.active,'Selection changed');
 if(desired.values)assert.deepEqual(state.values,desired.values,'Order or measure changed');
 if(desired.visibleWidgets)assert.deepEqual(state.visibleWidgets,desired.visibleWidgets,'Visible widgets changed');
 else assert.deepEqual(state.widgets,desired.widgets);
 if(desired.controls)assert(item.missing.length<=Math.floor(desired.controls.length*.1),'Missing controls '+item.missing.join(', '));
 if(desired.labels)assert(state.labels>0,'No app labels');
 if(id==='extra-campus-renderer'){
   const drawing=frame.frameLocator('iframe[data-widget="IndoorDOM"]').locator('canvas.floor-canvas + div canvas').first();
   assert(await drawing.isVisible(),'Separate floor drawing is missing');
   item.drawing=await drawing.evaluate(canvas=>[canvas.width,canvas.height]);
   assert(item.drawing[0]>=300&&item.drawing[1]>=580,'Drawing canvas is too small');
 }
}
async function checkSwift(frame,id,item){
 const desired=swift.get(id);
 assert(desired,id);
 // The sample backdrop may paint after the scanner controls. Wait for
 // the real image operation and store dimensions only.
 if(desired.camera){
   const size=await frame.waitForFunction(swiftCameraSize,null,{polling:300,timeout:requirePNG?45000:15000});
   try{item.camera=await size.jsonValue()}finally{await size.dispose()}
 }
 const state=await frame.evaluate(()=>{
   const host=window.__scHost;
   const ops=host.renderer?._backdropList?.ops||host.list.ops;
   return {text:ops.flatMap(o=>o.lines?.map(l=>l.s)||[]),keyboard:Math.round(host.keyboard?.shownHeight()||0),
     errors:window.__scBoot?.errors||[],missing:[...(window.__scMissingIcons||[])]};
 });
 item.labels=state.text.length;
 item.keyboard=state.keyboard;
 const aliases=money.prices(id,[...desired.expected,...desired.absent]);
 if(aliases)item.prices=state.text.filter(t=>Object.hasOwn(aliases,t)||Object.values(aliases).includes(t));
 Object.assign(item,swiftLabels(id,state.text,desired.expected,desired.absent,aliases));
 item.icons=state.missing;
 const sheet=await frame.evaluate(sheetFrame);
 if(sheet)item.sheet=sheet;
 assert.deepEqual(state.errors,[]);
 checkSwiftEvidence(item,desired);
}

async function checkExample(frame,example,item){
 const landmarks=example.captureOnly?example.markers:{
   'collection-guide-row':['The Clay Collection'],
   'add-card-to-binder-sheet':['Add Card','Dark Magician'],
   'card-preview-strip':[],
   'collection-card-view':['Binder Alpha','Empty Collection'],
   'collection-stats-card':['CARDS','TOTAL VALUE'],
   'color-picker-grid':['Color','Selected'],
   'empty-collections-view':[item.build==='release'?'No Collections Yet':'No Binders Yet'],
   'pokemon-rarity-badge':['Common','Promo'],
   'profile-view':['Profile'],
   'tab-bar-customization-view':['Tab Bar'],
 }[example.id];
 assert(landmarks,'Register the landmarks for '+example.id);
 const inspect=()=>frame.evaluate(()=>{
   const host=window.__scHost;
   const ops=host.renderer?._backdropList?.ops||host.list.ops;
   return {id:document.documentElement.dataset.example,
     labels:ops.flatMap(o=>o.lines?.map(l=>l.s)||[]),
     images:ops.filter(o=>o.op==='image').map(o=>o.src?.split('@')[0]).filter(s=>s?.startsWith('symbol:')),
     errors:window.__scBoot?.errors||[],missing:[...(window.__scMissingIcons||[])]};
 });
 let state=await inspect();
 if(example.captureOnly){
   const deadline=Date.now()+32000;
   let stable=false;
   do{
     const previous=state.labels.join(' ');
     await frame.waitForTimeout(350);
     state=await inspect();
     const text=state.labels.join(' ');
     stable=previous===text&&landmarks.every(label=>text.includes(label));
     if(state.errors.length||/Sample unavailable|Not authenticated/.test(text))break;
   }while(!stable&&Date.now()<deadline);
   item.stable=stable;
 }
 assert.equal(state.id,example.id);
 item.example=example.id;
 item.icons=state.missing;
 item.images=state.images.slice(0,24);
 item.labels=state.labels.slice(0,45);
 item.missing=landmarks.filter(s=>!state.labels.join(' ').includes(s));
 assert.deepEqual(state.errors,[]);
 assert.deepEqual(item.icons,[],'Unresolved symbols in '+example.id);
 assert.deepEqual(item.missing,[]);
 if(example.captureOnly){
   assert(item.stable,'The isolated Swift view did not settle');
   assert.doesNotMatch(state.labels.join(' '),/Sample unavailable|Not authenticated/);
 }
 // The asymmetric Close and Save history buttons used to hide the inline
 // title. Verify the drawn text in the bar, not just its presence in Swift.
 if(example.id==='isolated-pack-review'){
   const labels=['Close','Save simulation','Save history'];
   const bar=await frame.evaluate(names=>{
     const host=window.__scHost;
     const ops=host.renderer?._backdropList?.ops||host.list.ops;
     const lines=ops.flatMap(op=>op.op==='text'?op.lines.map(line=>({
       label:line.s,x:op.x+line.x,y:op.y+line.y,width:line.w,
     })):[]);
     return names.map(name=>lines.find(line=>line.label===name));
   },labels);
   assert(bar.every(line=>line&&line.width>0),'Missing toolbar label on the simulated opening');
   const [close,title,save]=bar;
   item.titleGaps=[title.x-close.x-close.width,save.x-title.x-title.width];
   assert(item.titleGaps.every(gap=>gap>=8),'The simulated opening title overlaps a button');
   assert(bar.every(line=>Math.abs(line.y-title.y)<5),'Expected an inline title');
 }
 if(example.id==='card-preview-strip')assert(state.images.includes('symbol:plus'),'Missing card slot');
 assert(!state.labels.includes('Dashboard'),'The app opened its normal dashboard');
 if(example.id==='isolated-scan-match'){
   const png=await page.screenshot({scale:'css',timeout:16000});
   item.matchCards=scanMatch.checkMatchCards(png,item.build,state.labels);
   const path=root+'/'+item.id+'.png';
   writeFileSync(path+'.next',png,{mode:0o600});
   renameSync(path+'.next',path);
 }
}

try{
 for(const {id,build,url,token,example} of rows){
   if(!browser.isConnected())throw Error('Browser closed. Resume this run with --resume.');
   if(previous.has(id))continue;
   const w=build==='release'?440:402,h=build==='release'?956:874;
   const item={id,token,build};
   const start=performance.now();
   console.log('Opening',id);
   errors=[];warnings=[];blocked=[];companionRequests=0;
   try{
     if(!page||page.viewportSize().width!==w||report.items.length%12===0)await reset(w,h);
     const map=build==='current';
     const companion=build==='release'||build==='project';
     const jump=new URLSearchParams(url).has('jump');
     if(shell.url()==='about:blank'){
       await page.locator('iframe').evaluate((el,url)=>el.src=url,origin.href+'AppPath-Glass.html'+url+'&embed=1');
       await shell.waitForURL(/AppPath-Glass\.html/, {waitUntil:'domcontentloaded'});
     }else assert(await page.locator('iframe').evaluate((el,url)=>el.openScreen(url),url));
     const node=shell.locator((map?'#left':'#right')+' .surface iframe');
     await node.waitFor({state:'attached'});
     const frame=await (await node.elementHandle()).contentFrame();
     assert(frame);
     assert.equal(await shell.locator('.surface iframe').count(),1);
     if(companion){
       // The standalone walker allows 360 s for a cold Swift module on a
       // shared CPU. Here the same overlay can also cover a multi-input
       // route. Fail immediately on a startup error, separately from a
       // missing control or a cold compile that reached the time limit.
       try{
         await frame.waitForFunction(()=>{
           const loading=document.querySelector('#loading');
           return loading?.hidden||loading&&!loading.querySelector('progress');
         },null,{timeout:420000});
       }finally{
         item.loading=await frame.evaluate(()=>{
           const loading=document.querySelector('#loading');
           return loading&&!loading.hidden?loading.innerText.slice(0,220):undefined;
         }).catch(()=>undefined);
       }
       if(item.loading)throw Error(item.loading);
       // The child hides its loading message, then notifies the parent
       // across the sandbox boundary with an asynchronous postMessage.
       await shell.locator('#right iframe[data-build="running"]').waitFor({state:'attached',timeout:40000});
       assert.equal(await node.getAttribute('data-build'),'running');
       item.shared=new URL(frame.url()).searchParams.get('shell')==='1';
       item.requests=companionRequests;
       if(args.includes('--shared')){
         assert(item.shared,'Expected the local companion shell');
         if(previousSharedBuild===build)assert.equal(item.requests,0,'Re-fetched shared files');
         else assert(item.requests>0,'Expected a new set of local files');
       }
       previousSharedBuild=build;
     }else{
       await frame.waitForFunction(()=>!document.querySelector('#status')&&document.documentElement.dataset.appFont==='sf-pro');
       if(jump)await frame.waitForFunction(()=>['manual','ready'].includes(document.documentElement.dataset.jump),null,
         {timeout:map?560000:280000});
     }
     await page.waitForTimeout(510);
     if(jump){
       item.state=await node.getAttribute('data-jump');
       assert.equal(item.state,'ready',warnings.join(' ')||'A manual step is needed');
     }
     assert.deepEqual(await frame.evaluate(()=>[innerWidth,innerHeight,document.documentElement.dataset.appFont]),[w,h,'sf-pro']);
     if(example)await checkExample(frame,example,item);
     else if(companion){
       await checkSwift(frame,id,item);
       if(requirePNG){
         const file=resolve(root,id+'.png');
         const bytes=await page.screenshot({scale:'css'});
         item.picture=swiftPNG(item,bytes);
         writeFileSync(file+'.next',bytes,{mode:0o600});
         renameSync(file+'.next',file);
       }
     }
     else if(map)await checkMap(frame,id,item);
     else {
       await checkUIKit(frame,id,item);
       await returnUIKit(frame,id,item);
     }
     assert.deepEqual(errors,[]);
     if(!map)assert.deepEqual(blocked,[]);
     assert.deepEqual(warnings,[]);
     item.passed=true;
   }catch(error){
     item.error=error.message.replace(/\x1b\[[0-9;]*m/g,'').slice(0,420);
     if(warnings.length)item.warnings=warnings;
     if(errors.length)item.errors=errors;
     if(blocked.length)item.blocked=blocked.slice(0,4);
   }
   if(!browser.isConnected())throw Error('Browser closed. Resume this run with --resume.');
   item.ms=Math.round(performance.now()-start);
   const capture=example || args.includes('--capture')&&!item.returned;
   if(!item.passed || (capture&&!item.matchCards&&!item.picture))
     await page?.screenshot({path:root+'/'+id+'.png',scale:'css',timeout:16000}).catch(()=>{});
   if(!item.passed){
     await page?.close().catch(()=>{});
     page=null;
   }
   report.items.push(item);
   store();
   console.log(item.passed?'Verified':'Review',id,item.ms+'ms',item.error||'');
 }
 const failed=report.items.filter(r=>!r.passed);
 console.log('Verified',rows.length-failed.length,'of',rows.length,'fresh launches');
 if(failed.length)process.exitCode=1;
}finally{await browser.close()}
