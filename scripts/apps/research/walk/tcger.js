// Walk the two offline TCGer Swift builds from the private HTML review.
// Run: nice -n 10 node scripts/apps/research/walk/tcger.js [release|project] [--only=...]
// --visit-metrics tries each recognized Dashboard total and checks its
// return to Home. Reuse an exact match with the canonical Collections
// screen. Otherwise capture the first occurrence of each new destination.
// Use --report to inspect the session inventory without starting Chromium.
// Add --controls to sample the SwiftAnywhere accessibility list alongside
// painted controls. This is local evidence only. See tcger-control-report.js.
// --check-scanner-return tests Scan → Home → Scan without changing
// any captured routes. Keep the offline camera notice visible on both visits.
// --check-chart checks the Project Analytics chart before, during and
// after a drag. The transient images are private test evidence only.
// --check-search tests the rendered search and add-to-binder drawers
// including Clear. The disposable instance never adds a card.
// --check-toolbar checks the Project binder sort picker and compact
// binder title. Use it with --check-chart to test both on a fresh build.
// --retry revisits incomplete groups and missing icons. --warm allows a checked return to the
// Dashboard after read-only groups. The default reloads every group.
// On Linux send SIGUSR2 to finish the active group and stop at a checkpoint.
// Set PREVIEW_URL to the local URL printed by preview.py. Only the app frame
// is mounted. No simulator images, reference listing, account, or API calls.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { tracker, graph, reveal, signature } from './tcger-graph.js';
import {sheetFrame} from './tcger-sheet.js';
import {dragTouch} from './tcger-gestures.js';
import {readyState} from './tcger-ready.js';
import {inventory,needsRun} from './tcger-inventory.js';
import {readControls,visibleControls,beginNames,readLayout,readUIKitNames,visitMetrics,
  dashboardTypography} from './tcger-controls.js';

const out = resolve(process.env.TCGER_OUT || resolve(process.env.WALK_OUT || 'dist/new/walk','tcger'));
const health = resolve(out,'checks.json');
const diagnostics=process.env.TCGER_DEBUG_DIR&&resolve(process.env.TCGER_DEBUG_DIR);
if(diagnostics)mkdirSync(diagnostics,{recursive:true,mode:0o700});
const file = resolve(out,'screens.json');
const origin = new URL(process.env.PREVIEW_URL || 'http://127.0.0.1:4834/');
assert(['localhost','127.0.0.1','[::1]'].includes(origin.hostname),'Use preview.py on loopback.');
const args=process.argv.slice(2);
const controls=args.includes('--controls')&&resolve(diagnostics||resolve(out,'review'),'controls');
if(controls)mkdirSync(controls,{recursive:true,mode:0o700});
const builds = args.filter(b=>b==='release'||b==='project');
if(!builds.length)builds.push('release','project');
const explore = args.includes('--inspect');
const pieces = args.find(a=>a.startsWith('--only='))?.slice(7).split(',');
const retry=args.includes('--retry');
const warm=args.includes('--warm');
const load=(path,fallback)=>existsSync(path)?JSON.parse(readFileSync(path,'utf8')):fallback;
const writeSnapshot=(path,bytes)=>{
  writeFileSync(path+'.next',bytes,{mode:0o600});
  renameSync(path+'.next',path);
};
const save=(path,value)=>writeSnapshot(path,JSON.stringify(value,null,2)+'\n');
mkdirSync(out,{recursive:true});
let rows=load(file,[]);
const checks=load(health,{});
const orders={};
for(const mode of ['release','project'])orders[mode]=(await import('./tcger-'+mode+'.js')).order;
const report=()=>Object.fromEntries(Object.entries(orders).map(([mode,order])=>
  [mode,inventory(checks[mode]?.sessions,order)]));
if(args.includes('--report')){
  for(const [mode,stats] of Object.entries(report())){
    if(!builds.includes(mode))continue;
    console.log(mode,stats.completed+'/'+stats.total,'groups,',stats.screens,'captures,',
      stats.actions,'actions,',stats.links,'verified Settings links,',stats.metrics,'verified Dashboard totals');
    for(const [id,g] of Object.entries(stats.groups))
      console.log(' ',id,g.status,g.stops,g.error||g.missing?.join(', ')||'',g.menus?.length?'Review titles in '+g.menus.join(', '):'');
  }
  process.exit(0);
}
const [{chromium},{chromePath}]=await Promise.all([
  import('playwright-core'),import('../../../../src/runtimes/web.js'),
]);
const browser=await chromium.launch({
  executablePath:chromePath(),
  args:['--disable-dev-shm-usage',...(args.includes('--gpu')?[]:['--disable-webgl'])],
});
const page=await browser.newPage({viewport:{width:440,height:956},deviceScaleFactor:1,locale:'en-CA',hasTouch:true});
page.setDefaultTimeout(60000);
let build, size, url, frame, trace, anchor, surfaced=[], blocked=[];
const wait=ms=>page.waitForTimeout(ms);
const stats=async()=>{
  const data=await frame.evaluate(()=>{
    const host=window.__scHost;
    const ops=host?.renderer?._backdropList?.ops||host?.list?.ops||[];
    const fields=[];
    const front=ops.findLastIndex(op=>{
      const r=op.path?.rect;
      return op.op==='clip'&&r&&op.path.r&&(r[0]===0||r[0]===8)&&r[1]>34&&
        r[2]===host.device.width-2*r[0]&&Math.abs(r[1]+r[3]+r[0]-host.device.height)<1;
    });
    // A loaded font face is necessary, but the renderer may request a
    // different family. Inspect the text operations on the current layer.
    const paint={text:0,sf:0,glass:0,backdrops:0,otherFonts:[]};
    const decorations=ops.slice(Math.max(0,front)).flatMap(op=>{
      if(op.op==='glass')paint.glass++;
      if(op.op==='backdrop')paint.backdrops++;
      if(op.op==='text'){
        paint.text++;
        if(/["']SF Pro["']/.test(op.font))paint.sf++;
        else if(op.font&&!paint.otherFonts.includes(op.font))paint.otherFonts.push(op.font);
      }
      if(op.op==='fill'&&op.path?.capsule)return [[op.path.capsule,op.paint]];
      if(op.op==='text'&&op.paint&&op.y<host.device.height)return [op.paint];
      return [];
    });
    const texts=ops.flatMap((op,i)=>{
      if(op.op==='text')return op.lines.map(line=>[line.s,Math.round(op.x+line.x),Math.round(op.y+line.y),Math.round(line.w),i]);
      if(op.op==='input')fields.push([op.x,op.y,op.w,op.h,op.text]);
      return [];
    });
    return {
      phase:window.__scBoot?.phase,
      errors:window.__scBoot?.errors||[],
      missing:[...(window.__scMissingIcons||[])],
      device:[host?.device?.width,host?.device?.height],
      canvas:[host?.canvas?.width,host?.canvas?.height],
      font:document.documentElement.dataset.appFont,
      sf:[...document.fonts].some(f=>f.family.replaceAll('"','')==='SF Pro'&&f.status==='loaded'),
      busy:!!host?._raf||!!host?.renderer?.movingGlass||!!host?.renderer?.pendingImages,
      keyboard:Math.round(host?.keyboard?.shownHeight()||0),
      active:document.activeElement?.value,
      fields,texts,front:Math.max(0,front),sheetY:ops[front]?.path?.rect?.[1]||0,decorations,paint,
      glass:ops.slice(Math.max(0,front)).filter(op=>op.op==='glass').map(op=>op.rect),
      icons:ops.flatMap((op,i)=>op.op==='image' ? [[op.src?.split('@')[0]||'',Math.round(op.x+op.w/2),Math.round(op.y+op.h/2),i]]:[]),
    };
  });
  return {...data,labels:data.texts.map(t=>t[0])};
};
const start=async(mode)=>{
  build=mode;
  size=mode==='release'?[440,956]:[402,874];
  const name=mode==='release'?'TCGer-Store.html':'TCGer-SF.html';
  const src=new URL(name,origin);
  // The companion protocol exposes the phone alone at a fixed render density.
  src.hash=new URLSearchParams({apppath:mode==='release'?'tcger-dashboard':'',density:'1'});
  url=src.origin+src.pathname;
  await page.setViewportSize({width:size[0],height:size[1]});
  await page.goto('about:blank');
  surfaced=[]; blocked=[];
  // Identical opaque iframe and display options to companion.js. Keep the
  // phone at its 1:1 dimensions, without a second app consuming GPU memory.
  const wrapper=new URL('/walk-tcger',origin).href;
  await page.route(wrapper,r=>r.fulfill({contentType:'text/html',body:
    '<style>body{margin:0}iframe{border:0;display:block;width:100vw;height:100vh}</style>'+
    '<iframe sandbox="allow-scripts" referrerpolicy="no-referrer" src="'+src+'"></iframe>'}),{times:1});
  await page.goto(wrapper,{waitUntil:'domcontentloaded',timeout:120000});
  await page.locator('iframe').waitFor({state:'attached'});
  frame=await (await page.locator('iframe').elementHandle()).contentFrame();
  // A fresh standalone bundle recompiles WASM in the sandboxed iframe.
  // A shared CPU can take several minutes. Stop early on a boot error.
  await frame.waitForFunction(()=>window.__scBoot?.errors?.length||
    document.querySelector('#loading')?.hidden&&
      window.__scHost?.list?.ops.some(op=>op.lines?.some(l=>l.s==='Dashboard')),null,{timeout:360000});
  await wait(600);
  const s=await stats();
  assert.deepEqual(s.errors,[],'SwiftAnywhere failed to boot '+s.errors.join(' '));
  assert.equal(s.phase,'running');
  assert.equal(s.font,'sf-pro');
  assert(await frame.evaluate(()=>window.__appPathEmbedded===true),'App did not enter embedded mode');
  assert(s.sf,'Expected loaded SF Pro font');
  assert.deepEqual(s.device,size);
  anchor=signature(s);
  if(controls)console.log("Swift view names",await frame.evaluate(beginNames).catch(()=>false));
  console.log('Ready',build,s.device,s.canvas);
};
const tap=async(x,y,ms=580,source)=>{
  assert(x>=0&&y>=0&&x<size[0]&&y<size[1],'Point outside phone '+[x,y]);
  await trace?.begin({kind:'tap',x,y,ms,...source});
  await page.touchscreen.tap(x,y);
  await wait(ms);
};
// SwiftAnywhere's context menu gesture needs 500 ms in the same spot.
// Record a bounded 750 ms press for exact replay in the private companion.
const hold=async(x,y)=>{
  assert(x>=0&&y>=0&&x<size[0]&&y<size[1],'Point outside phone '+[x,y]);
  await trace?.begin({kind:'tap',x,y,hold:750,ms:950});
  await page.mouse.move(x,y);
  await page.mouse.down();
  try{
    await wait(750);
    const held=await frame.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
      const host=window.__scHost;
      const ops=host.renderer?._backdropList?.ops||host.list?.ops||[];
      const labels=ops.flatMap(op=>op.lines?.map(l=>l.s)||[]);
      resolve(labels.filter(t=>['Card Details','Add Card','Add to Wishlist','Close','Quantity: 1'].includes(t)));
    })));
    if(diagnostics)console.log('Long press before release',held.join(', '));
  }finally{
    await page.mouse.up();
  }
  await wait(950);
};
const find=async(label,n=-1)=>{
  const s=await stats();
  const a=s.texts.filter(([t,x,y,w,i])=>i>=s.front&&x<size[0]&&x+w>0&&y>s.sheetY&&y<size[1]&&
    (label instanceof RegExp?label.test(t):t===label)).at(n);
  assert(a,'Could not find visible label '+label);
  return a;
};
const textTap=async(label,n=-1,offsetX=0,offsetY=-5)=>{
  const [text,x,y,w]=await find(label,n);
  await tap(Math.round(x+w/2+offsetX),y+offsetY,580,{label:text,n,offsetX,offsetY});
};
const iconTap=async(name,n=-1)=>{
  const s=await stats();
  const icon=s.icons.filter(([src,x,y,i])=>i>=s.front&&x>=0&&x<size[0]&&y>s.sheetY&&y<size[1]&&src===('symbol:'+name)).at(n);
  assert(icon,'Could not find visible icon '+name);
  await tap(icon[1],icon[2],580,{icon:name,n});
};
const key=async(name,ms=400)=>{await trace?.begin({kind:'key',name});await page.keyboard.press(name);await wait(ms)};
const input=async(value,submit='Escape',replace=false)=>{
  // SwiftAnywhere creates a real editor only after the canvas tap reaches
  // the next display list. A fixed pause can leave insertText on the body.
  await frame.waitForFunction(()=>{
    const el=document.activeElement;
    return el?.matches('input.sc-input,textarea.sc-input')&&!el.disabled&&!el.readOnly&&el.type!=='password';
  },null,{timeout:30000});
  if(replace)await key('Control+a',60);
  await trace?.begin({kind:'input',value});
  await page.keyboard.insertText(value);
  await frame.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
  await wait(220);
  if(submit){
    await key(submit);
    await frame.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
  }
};
const field=async(x,y,value,submit,replace)=>{await tap(x,y);await input(value,submit,replace)};
const scroll=async(dy,x=205,y=468)=>{
  await page.mouse.move(x,y);
  await trace?.begin({kind:'scroll',dy,x,y});
  await page.mouse.wheel(0,dy);
  // The browser acknowledges a wheel event before SwiftAnywhere has
  // committed its next display list. Never use that stale list for a tap.
  await wait(650);
  await frame.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
};
const drag=async(x,y,x2,y2)=>{
  const action={kind:'drag',x,y,x2,y2};
  await trace?.begin(action);
  await frame.evaluate(dragTouch,action);
  await wait(1000);
  // The action buttons appear while the swipe is still settling. Wait for
  // a painted frame before targeting the second button in a moving row.
  await frame.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
};
const closeSheet=async()=>drag(Math.round(size[0]/2),90,Math.round(size[0]/2),size[1]-70);
const shot=async()=>page.screenshot({scale:'css',animations:'allow'});
const saveScene=async name=>{
  if(!diagnostics)return;
  const scene=await frame.evaluate(()=>{
    const host=window.__scHost;
    return {width:host.device.width,height:host.device.height,
      ops:host.renderer?._backdropList?.ops||host.list?.ops||[]};
  });
  save(resolve(diagnostics,name+'.json'),scene);
};
const preview=async()=>{
  const s=await stats();
  save(resolve(out,'inspect.json'),s);
  console.log(s.texts.map(([t,x,y])=>t+'@'+x+','+y).join('|'));
  console.log(s.icons.filter(t=>t[0].startsWith('symbol:')).map(([t,x,y])=>t.slice(7)+'@'+x+','+y).join('|'));
  console.log(JSON.stringify({fields:s.fields,active:s.active,missing:s.missing,errors:s.errors,kb:s.keyboard,blocked,surfaced}));
  writeSnapshot(resolve(out,'inspect.png'),await shot());
};
page.on('pageerror',e=>{
  surfaced.push(e.message.slice(0,180));
  if(diagnostics){
    // Preserve function indices for the matching unstripped WASI build,
    // without embedding script contents, blob URLs or the app's data.
    const stack=String(e.stack).split('\n').map(line=>line.match(/wasm-function\[\d+\]:(?:0x)?[a-f\d]+/i)?.[0]).filter(Boolean);
    if(stack.length)console.error('Swift frames',stack.slice(0,36).join(' '));
  }
});
page.on('dialog',async dialog=>{surfaced.push('Dialog '+dialog.type());await dialog.dismiss()});
await page.route('**/*',route=>{
  const target=route.request().url();
  if(target.split('#')[0]===url||/^(data:|blob:)/.test(target))return route.continue();
  blocked.push(new URL(target).origin);
  return route.abort();
});


const debug=async()=>{
  await start(builds[0]);
  const io=createInterface({input:process.stdin,terminal:false});
  for await(const line of io){
    if(line==='exit'){io.close();process.stdin.pause();break;}
    try{
      for(const part of line.split(';')){
        const [verb,...words]=part.trim().split(/\s+/);
        const rest=words.join(' ');
        if(verb==='t')await tap(...words.map(Number));
        else if(verb==='h')await hold(...words.map(Number));
        else if(verb==='w')await wait(+rest);
        else if(verb==='l')await textTap(rest);
        else if(verb==='i')await iconTap(rest);
        else if(verb==='k')await key(rest);
        else if(verb==='e')await input(rest,'Enter');
        else if(verb==='v')await input(rest,'');
        else if(verb==='r')await input(rest,'Escape',true);
        else if(verb==='s')await scroll(...words.map(Number));
        else if(verb==='d')await drag(...words.map(Number));
        else if(verb==='close')await closeSheet();
        else if(verb==='reset')await start(rest||build);
        else if(verb==='play'){
          // Debug taps and scrolls aren't part of the replay. A caller
          // must return to the original Dashboard or request a fresh frame.
          if(signature(await stats())!==anchor)await start(build);
          await walk(build,words);
        }
      }
    }catch(e){console.log('Action error',e.message.slice(0,200))}
    await preview();
    console.log('Next');
  }
};
const cameraSource=s=>s.icons.find(([src])=>src.startsWith('surface:sc-camera-'))?.[0];
async function checkScannerReturn(mode){
  await start(mode);
  const release=mode==='release';
  const titles=['Card',release?'Center one card · Tap shutter':'No games',/^Card scanning requires a device with a camera/];
  for(const visit of [1,2]){
    if(release){
      await tap(372,905,1200);
      const more=await ready([/^(Scan|Card)$/]);
      if(!more.labels.includes('Card'))await textTap('Scan');
    }else await tap(270,823,1350);
    let s=await ready(titles);
    const until=Date.now()+8000;
    while(!cameraSource(s)&&Date.now()<until){
      await wait(330);
      s=await stats();
    }
    if(diagnostics){
      const tag=mode+'-scanner-visit-'+visit;
      await saveScene(tag);
      writeSnapshot(resolve(diagnostics,tag+'.png'),await shot());
    }
    assert(cameraSource(s),'No camera backdrop on visit '+visit);
    assert.deepEqual([...s.errors,...surfaced,...blocked],[]);
    console.log('Scanner visit',visit,cameraSource(s));
    if(visit===1){
      await tap(release?70:56,size[1]-52,1010);
      const home=await ready(['Dashboard','Overview','Favorites Binder','Trade Binder'],[titles[1]]);
      assert.equal(signature(home),anchor,'The scanner did not restore the original Dashboard');
    }
  }
}

async function checkSearch(mode){
  const {exerciseDrawer}=await import('./tcger-drawer.js');
  const folder=resolve(diagnostics||resolve(out,'review'),'drawer');
  mkdirSync(folder,{recursive:true,mode:0o700});
  const forms=args.filter(a=>a==='catalog'||a==='binder');
  for(const form of forms.length?forms:['catalog','binder']){
    const key=mode+'-'+form;
    await start(mode);
    const sample=async stage=>{
      await frame.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
      const view=await stats();
      writeSnapshot(resolve(folder,key+'-'+stage+'.png'),await shot());
      save(resolve(folder,key+'-'+stage+'.json'),view);
      assert.deepEqual([...view.errors,...surfaced,...blocked],[]);
      return view;
    };
    try{
      const report=await exerciseDrawer({mode,form,sample,tap,ready,textTap,iconTap,input});
      console.log('Search',key,JSON.stringify(report));
    }catch(error){
      await sample('failed').catch(()=>{});
      throw error;
    }
  }
}

async function checkToolbar(){
  const {pickerReading,toolbarReading}=await import('./tcger-toolbar.js');
  const folder=resolve(diagnostics||resolve(out,'review'),'toolbar');
  mkdirSync(folder,{recursive:true,mode:0o700});
  const report={};
  const sample=async(name,read)=>{
    await frame.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
    const s=await stats();
    assert.deepEqual([...s.errors,...surfaced,...blocked],[]);
    const image=await shot();
    writeSnapshot(resolve(folder,name+'.png'),image);
    report[name]={...read(s),hash:createHash('sha256').update(image).digest('hex')};
    console.log('Toolbar',name,JSON.stringify(report[name]));
  };
  await start('project');
  await tap(130,824);
  await ready(['Search binders','Trade Binder']);
  await tap(360,84,1100);
  await sample('picker',pickerReading);
  await tap(45,421);
  await ready(['Search binders','Trade Binder'],['Card Count']);
  await tap(56,822);
  await ready(['Dashboard','Overview','Favorites Binder']);
  await tap(122,481,980);
  await ready(['Collector','Black Lotus','Favorites Binder']);
  await scroll(385);
  await ready(['Black Lotus']);
  await sample('compact',toolbarReading);
  await tap(190,84,950);
  await ready(['0 Selected','Cancel']);
  await sample('selection',toolbarReading);
  await textTap('Cancel');
  await ready(['Black Lotus'],['0 Selected']);
  await tap(37,84,1000);
  await ready(['Dashboard','Overview','Favorites Binder'],['Collector']);
  report.ok=report.picker.complete&&report.compact.occupied.length>=4&&!report.compact.overlap.length&&
    report.selection.title==='0 Selected'&&!report.selection.overlap.length;
  save(resolve(folder,'toolbar.json'),report);
  if(!report.ok)process.exitCode=1;
}

async function checkChart(){
  const {openAnalytics}=await import('./tcger-project-tabs.js');
  const {chartSample,scrubChart}=await import('./tcger-chart.js');
  const folder=resolve(diagnostics||resolve(out,'review'),'chart');
  mkdirSync(folder,{recursive:true,mode:0o700});
  const result={ok:false,stages:[]};
  try{
    if(build!=='project')await start('project');
    await openAnalytics({tap,textTap,ready});
    await scrubChart({pointer:page.mouse,sample:async(stage,label)=>{
      try{
        await ready(['Collection Value','Value by Game',label],[label==='Latest'?'Exploring':'Latest']);
        await frame.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
        const state=await stats();
        assert.deepEqual([...state.errors,...surfaced,...blocked],[]);
        const reading=chartSample(state);
        const png=await shot();
        writeSnapshot(resolve(folder,stage+'.png'),png);
        result.stages.push({stage,...reading,hash:createHash('sha256').update(png).digest('hex')});
        console.log('Chart',stage,reading.label,reading.date,reading.value,reading.symbol,reading.missing.join(' '));
        return reading;
      }catch(e){
        writeSnapshot(resolve(folder,'failed-'+stage+'.png'),await shot());
        await saveScene('project-chart-'+stage);
        throw e;
      }
    }});
    result.ok=true;
  }catch(e){
    result.error=e.message.slice(0,460);
    throw e;
  }finally{
    save(resolve(folder,'chart.json'),result);
  }
}

let stopping=false;
if(process.platform==='linux')process.once('SIGUSR2',()=>{
  stopping=true;
  console.log('Stopping after the current group');
});
try{
 if(args.includes('--check-scanner-return'))await checkScannerReturn(builds.length===1?builds[0]:'project');
 else if(args.includes('--check-search')){
   for(const mode of builds)await checkSearch(mode);
 }
 else if(args.includes('--check-toolbar')||args.includes('--check-chart')){
   if(args.includes('--check-toolbar'))await checkToolbar();
   if(args.includes('--check-chart'))await checkChart();
 }
 else if(explore)await debug();
 else for(const mode of builds){
   if(stopping)break;
   await walk(mode,pieces);
 }
}finally{
 await browser.close();
}


// Only committed, stable frames count. Swift keeps the covered scene in
// its display list; consequently the walkthrough checks labels from the
// visible destination, and explicitly checks labels removed by navigation.
async function ready(yes,no,timeout){
  return readyState({stats,wait,errors:surfaced},yes,no,timeout);
}

async function walk(mode,subset){
  const mod=await import('./tcger-'+mode+'.js'+(explore?'?local='+Date.now():''));
  const {flows,gates}=mod;
  if(subset)for(const key of subset)assert(flows[key],'Unknown section '+key);
  const order=mod.order||Object.keys(flows);
  assert.deepEqual([...order].sort(),Object.keys(flows).sort(),'Invalid flow order');
  const prior=checks[mode];
  const sessions=prior?.sessions||{};
  // Targeted checks run in the requested priority order. The saved screen
  // inventory below keeps the app's canonical traversal order.
  const select=[...new Set(subset||order)].filter(id=>!retry||needsRun(sessions[id]));
  if(!select.length){
    console.log('No remaining groups for',mode);
    return;
  }
  if(mode!==build)await start(mode);
  checks[mode]={size,font:'sf-pro',gates,sessions};
  const ids=new Map();
  const flush=()=>{
    const allRows=rows.filter(r=>r.build!==mode);
    rows=[...allRows,...order.flatMap(name=>sessions[name]?.rows||[])];
    rows.sort((a,b)=>(a.build==='release'?0:1)-(b.build==='release'?0:1));
    save(file,rows);
    save(health,checks);
    save(resolve(out,'graph.json'),graph(checks));
  };
  const context={stats,wait,tap,hold,textTap,iconTap,input,field,key,scroll,drag,closeSheet,ready,
    reveal:(label,options)=>reveal({stats,scroll,wait},label,options)};
  let reset=false;
  for(const [number,name] of select.entries()){
    const camera=name==='scanner'||name==='setScanner'||
      mode==='project'&&['scanOptions','scanModes','sharedSession','binderRescan'].includes(name);
    // A cold frame is the default. During development only reuse a frame
    // after a read-only route with a checked return and the exact same
    // Dashboard. Anything else, including a sample edit, gets a cold start.
    if(number>0){
      let home=false;
      if(warm&&!reset&&mod.reusable?.includes(select[number-1])){
        try{
          await mod.prepareHome?.(context,select[number-1]);
          await tap(mode==='release'?70:56,size[1]-52,950);
          const fresh=await ready(['Dashboard','Overview','Favorites Binder','Trade Binder'],[],4500);
          home=!blocked.length&&!surfaced.length&&signature(fresh)===anchor;
          if(!home)console.log('Cold start after',select[number-1],'because Dashboard state changed');
        }catch(e){
          console.log('Cold start after',select[number-1],e.message.slice(0,128));
        }
      }
      if(!home)await start(mode);
    }
    console.log('Group',name);
    const record=sessions[name]={rows:[],captures:[],missing:[],warnings:[],errors:[]};
    trace=tracker(record,stats);
    ids.clear();
    for(const [id,flow] of Object.entries(sessions))if(id!==name)
      for(const check of flow.captures||[])ids.set(check.hash,check.id);
    const capture=async(id,title,group,steps,expected,absent=[],note='')=>{
      id=mode+'-'+id;
      assert(/^(release|project)-[a-z0-9]+(-[a-z0-9]+)*$/.test(id));
      assert(!Array.from(ids.values()).includes(id),'Repeated id '+id);
      assert(steps.every(t=>typeof t==='string'&&t.trim()),'Invalid directions');
      const yes=Array.isArray(expected)?expected:[expected];
      assert(yes.length,'Specify visible markers for '+id);
      await ready(yes,absent);
      // A push or nested sheet can publish its destination labels one
      // display frame before it is fully composited. Recheck after paint.
      await frame.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
      await wait(220);
      let state=await ready(yes,absent);
      let sheet,visibleText=[];
      if(state.front){
        const until=Date.now()+12000;
        let paints=0;
        do{
          paints++;
          sheet=await frame.evaluate(sheetFrame);
          if(!sheet||sheet.settled)break;
          await wait(300);
          state=await ready(yes,absent);
        }while(paints<3||Date.now()<until);
        assert(!sheet||sheet.settled,'Offscreen or unsettled sheet '+id+' '+JSON.stringify(sheet));
        if(sheet){
          // The previous view (and every offscreen row) can still satisfy
          // a label query. At least one marker must be drawn on this sheet.
          visibleText=sheet.text;
          sheet.markers=visibleText.filter(t=>yes.some(v=>v instanceof RegExp?v.test(t):t===v));
          delete sheet.text;
          assert(sheet.markers.length,'No visible foreground marker for '+id);
        }
      }
      assert.equal(state.phase,'running');
      assert.equal(state.font,'sf-pro');
      assert(state.sf,'SF Pro unavailable');
      assert(state.paint.sf>0,'No SF Pro text operation on '+id);
      assert.deepEqual(state.device,size);
      assert.deepEqual(state.errors,[]);
      assert.deepEqual(surfaced,[]);
      assert.deepEqual(blocked,[]);
      if(camera)assert(cameraSource(state),'Missing SwiftAnywhere sample camera surface on '+id);
      for(const icon of state.missing)if(!record.missing.includes(icon))record.missing.push(icon);
      const bytes=await shot();
      assert.equal(bytes.readUInt32BE(16),size[0]);
      assert.equal(bytes.readUInt32BE(20),size[1]);
      assert(bytes.length>4500,'Suspiciously small frame '+id);
      const hash=createHash('sha256').update(bytes).digest('hex');
      if(ids.has(hash)){
        record.warnings.push({id,duplicateOf:ids.get(hash)});
        console.log('DUPLICATE',id,ids.get(hash));
        return;
      }
      const stateKey=await trace.observe(state,id);
      if(controls){
        const [rows,layout,uikit]=await Promise.all([readControls,readLayout,readUIKitNames]
          .map(read=>frame.evaluate(read).catch(()=>null)));
        const snapshot=visibleControls(rows,state,layout);
        if(snapshot){
          const {mounted,front,overlays}=layout||{};
          const typography=name==='dashboard'?await frame.evaluate(dashboardTypography).catch(()=>null):undefined;
          save(resolve(controls,id+'.json'),{id,hash,state:stateKey,mounted,front,overlays,uikit,typography,...snapshot});
          console.log('Controls',id,snapshot.controls.length,'from',snapshot.rows,'AX rows');
        }else console.warn('No SwiftAnywhere accessibility list for',id);
      }
      ids.set(hash,id);
      const image=id+'.png';
      writeSnapshot(resolve(out,image),bytes);
      // Store the witnessed literal. The companion uses exact comparisons
      // and should never have to load or evaluate a regular expression.
      const observed=yes.map(v=>v instanceof RegExp?
        (visibleText.find(t=>v.test(t))??state.labels.find(t=>v.test(t))):v);
      assert(absent.every(v=>typeof v==='string'),'Negative markers must be literals');
      record.captures.push({id,expected:observed,absent,hash,...(sheet?{sheet}:{}),...(camera?{camera}:{}),
        bytes:bytes.length,keyboard:state.keyboard,canvas:state.canvas,paint:state.paint});
      if(steps.includes('Reset to Default')&&steps.includes('Reset')&&!note.includes('temporary sample')){
        note=[note,'This route restores the default tab order in a temporary sample. Reloading restores the original five tabs.'].filter(Boolean).join(' ');
      }
      record.rows.push({id,title,group,app:'TCGer',build:mode,steps,image,
        url:'?tcger='+mode+'&focus=1',...(note?{note}:{})});
      flush();
      console.log('OK',id,bytes.length);
    };
    try{
      await flows[name]({...context,capture,record});
      if(name==='dashboard'&&args.includes('--visit-metrics')){
        record.metrics=await visitMetrics({...context,anchor,signature,
          snapshot:async()=>{
            const state=await stats();
            const rows=await frame.evaluate(readControls);
            return {state,controls:visibleControls(rows,state)};
          },
          captureTarget:async({label},target,visited)=>{
            const canonical=sessions.collections;
            const match=canonical?.ok&&canonical.stops?.find(t=>t.state===target&&t.id===mode+'-collections');
            if(match){
              console.log('Dashboard target matches',match.id,target);
              return;
            }
            const id='dashboard-'+label.toLowerCase().replaceAll('.','').replaceAll(' ','-');
            const steps=['Home',...visited.flatMap(t=>[t.label,'Home']),label];
            await capture(id,'Binders from Overview','Home',steps,
              ['Binders','Search binders','Favorites Binder','Trade Binder'],['Dashboard']);
            if(!record.stops.some(t=>t.id===mode+'-'+id&&t.state===target))
              throw Error('The Overview destination changed before it could be captured');
          },
        });
        console.log('Dashboard metrics',mode,record.metrics.map(m=>m.label).join(', '));
      }
      record.ok=true;
      const failure=resolve(out,mode+'-failed-'+name+'.png');
      if(existsSync(failure))unlinkSync(failure);
      reset=false;
    } catch(e){
      record.errors.push(e.message.slice(0,500));
      record.ok=false;
      reset=true;
      console.error('FAILED',name,e.stack?.slice(0,580));
      const scene=await stats().catch(()=>null);
      if(scene){
        const {texts,icons,front}=scene;
        console.error('Last labels',texts.filter(([t,x,y,w,i])=>i>=front&&x<size[0]&&x+w>0&&y>0&&y<size[1])
          .map(([t,x,y])=>t+'@'+x+','+y).join('|').slice(-2400));
        console.error('Last icons',icons.filter(([t,x,y,i])=>i>=front&&t.startsWith('symbol:')&&y>0&&y<size[1])
          .map(([t,x,y])=>t.slice(7)+'@'+x+','+y).join('|').slice(-900));
      }
      writeSnapshot(resolve(out,mode+'-failed-'+name+'.png'),await shot().catch(()=>Buffer.alloc(0)));
      await saveScene(mode+'-failed-'+name).catch(()=>{});
      if(!explore)process.exitCode=1;
    }finally{
      await trace.observe().catch(()=>{});
      trace=null;
      record.blocked=[...new Set(blocked)];
      record.pageErrors=[...surfaced];
      flush();
      const progress=report();
      save(resolve(out,'inventory.json'),progress);
      const item=progress[mode];
      console.log('Inventory',mode,item.completed+'/'+item.total,'groups,',item.screens,'captures');
    }
    if(stopping||reset&&(explore||args.includes('--stop')))break;
  }
  if(!subset&&!stopping){
    const g=graph(checks)[mode];
    const seen=rows.filter(r=>r.build===mode).map(r=>r.id);
    assert.deepEqual(Object.keys(g.routes).sort(),seen.sort(),'Every capture must have an observed action prefix');
    assert.deepEqual(Object.keys(g.groups).sort(),[...order].sort(),'Every group must have a transition trace');
    console.log('Graph',mode,JSON.stringify(g.summary));
  }
  console.log('Captured',mode,rows.filter(r=>r.build===mode).length);
}
