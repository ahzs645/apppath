// Run from the repository root after staging the private PGMaps phone.
// APPPATH_PRIVATE_REFERENCE=1 LAB_PROXY="$HTTPS_PROXY" PAGES_URL=http://127.0.0.1:4683/ node scripts/apps/research/walk/pgmaps.js
// Pass flow keys to revisit, --retry to append outstanding paths, --list to list
// paths, --next [flow] for review candidates, --model to explore the router, or --report
// to validate this walk and update the navigation audit.
// Use --merge <dir> <dir> ... with a new WALK_PG_OUT for independent runs.
// The only input into the app is normal UI interaction. Each flow starts
// in a fresh browser context, with no accounts, device files or permissions.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync, readdirSync, statSync, existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { observeMaps, settleMaps } from '../../pgmaps/map-ready.js';
import { installTerrain } from '../../pgmaps/test-terrain.js';
import {pgState} from './pg-state.js';
import {visibleChoices,nextChoices} from './pgmaps-source.js';
import {inspectTextPaint,inspectCanvas,paintedScene} from './pgmaps-paint.js';
import {visibleHits,stableHits} from './pgmaps-hits.js';
import fieldData from '../../pgmaps/field-data.cjs';
import catalogue from './pgmaps-catalogue.js';
import field from './pgmaps-field.js';
import projects from './pgmaps-projects.js';
import places from './pgmaps-places.js';
import outdoors from './pgmaps-outdoors.js';
import more from './pgmaps-more.js';
import {names,report} from './pgmaps-inventory.js';
import {playbackFor,selectorFor} from './pgmaps-playback.js';

const base = new URL('lab/pgmaps-uikit/', process.env.PAGES_URL || 'http://127.0.0.1:4683/');
let out = process.env.WALK_PG_OUT || 'dist/new/walk/pgmaps';
assert(['localhost','127.0.0.1'].includes(base.hostname), 'Use a loopback test server');
const flowList = new Map();
function flow(name, page, group, marker, run) {
  assert.match(name,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert(!flowList.has(name), 'Duplicate flow ' + name);
  flowList.set(name, {name, page, group, marker, run});
}
for(const setup of [catalogue,field,projects,places,outdoors,more]) setup(flow);
if (process.argv.includes('--list')) {
  for (const row of flowList.values()) console.log(row.name,row.group,row.page);
  process.exit(0);
}
const snapshot = fieldData.snapshot();
const selected = process.argv.slice(2);
if(selected[0]!=='--merge')mkdirSync(out,{recursive:true});
const load = name => existsSync(join(out,name+'.json')) ? JSON.parse(readFileSync(join(out,name+'.json'),'utf8')) : {};
function save(name, data) {
  const file = join(out, name+'.json');
  writeFileSync(file+'.tmp', JSON.stringify(data,null,2)+'\n');
  renameSync(file+'.tmp',file);
}
const walks = load('walk');
const audit=()=>report({out,walks,flowList,save});
if(selected[0]==='--merge'){
  const {mergeWalks}=await import('./pg-merge.js');
  console.log(mergeWalks(out,selected.slice(1),flowList,(scratch,records)=>{
    out=scratch;
    Object.assign(walks,records);
    flush();
    audit();
  }));
  process.exit(0);
}
if(selected[0]==='--next'){
  const filter=selected[1];
  if(filter)assert(flowList.has(filter),'Unknown flow '+filter);
  const {targets,scope}=nextChoices(walks);
  const choices=targets.filter(t=>!filter||t.flow===filter);
  const batch=filter?choices:choices.slice(0,20);
  console.log(scope);
  console.log('Showing '+batch.length+' of '+choices.length+' review candidates.');
  for(const {flow,example,kind,label,id,caption,option,matchedTaps} of batch){
    console.log([flow,example,kind,label||id||caption||'Unlabelled',option?.label,
      matchedTaps&&'Tap recorded'].filter(Boolean).join(' · '));
  }
  process.exit(0);
}
if(selected.includes('--model')){
  const {mapRoutes}=await import('./pgmaps-routes.js');
  const model=await mapRoutes(process.env.PGMAPS_SOURCE||'.sources/mobile/pgmaps/apps/mobile/src',names);
  save('route-model',model);
  console.log(model.summary);
  process.exit(0);
}
if(selected.includes('--playback')){
  const candidates=playbackFor(walks,flowList);
  save('playback',candidates);
  console.log(Object.values(candidates).filter(s=>!s.manual).length,'playback candidates');
  process.exit(0);
}
if(selected.includes('--report')){
  flush();
  audit();
  console.log(load('navigation').extra);
  process.exit(0);
}
if (selected.includes('--retry')) {
  selected.splice(selected.indexOf('--retry'),1);
  for(const key of flowList.keys()) if((!walks[key] || walks[key].error)&&!selected.includes(key))selected.push(key);
  if(!selected.length)process.exit(0);
}
for(const key of selected)assert(flowList.has(key),'Unknown flow '+key);

function flush(){
  const all = Array.from(flowList.keys(),key=>[key,walks[key]]).filter(([,record])=>record);
  const seen = new Set();
  const screens=all.flatMap(([,record])=>record.captures.map(capture=>{
    const screen = capture.screen;
    assert(!seen.has(screen.id),'Duplicate capture '+screen.id);
    assert(existsSync(join(out,screen.image)),screen.image);
    seen.add(screen.id);
    return screen;
  }));
  save('walk',walks);
  save('screens',screens);
  save('playback',playbackFor(walks,flowList));
  save('issues',all.filter(([,record])=>record.error).map(([flow,record])=>({flow,...record.error})));
  save('unvisited',Array.from(flowList.keys()).filter(key=>!walks[key]));
  return screens.length;
}
const compact = s=>String(s).replace(/\u001b\[[0-9;]*m/g,'').replace(/https?:\/\/\S+|data:\S+/g,'[resource]').split('\n').slice(0,3).join(' ').trim().slice(0,230);
const failText = /The source took too long|PGMaps couldn’t display|Table unavailable|could not start|is not a function|Project unavailable|Couldn.t load (this |the )?(guide|project|story)|Unsupported project source|Unknown publication source|Unknown IEA source|Retry map/i;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
// Limit disk use explicitly when desired. A complete traversal of the
// catalogue and its menus can exceed the original 70 MiB sample size.
const budget=Number(process.env.PGMAPS_CAPTURE_MIB||192)*1024*1024;
assert(Number.isSafeInteger(budget)&&budget>0,'Invalid PGMAPS_CAPTURE_MIB value');
let bytesUsed=readdirSync(out).filter(n=>n.endsWith('.png')).reduce((n,file)=>n+statSync(join(out,file)).size,0);

async function visit(context,entry,record) {
  const started=Date.now();
  const {page,group,marker,run}=entry;
  const p=await context.newPage();
  // Keep a revisit isolated until the branch has finished. A timeout halfway
  // through should never replace the previous verified images with a mix of
  // new PNGs and old metadata. Each branch holds only a few phone-sized PNGs.
  const pending=new Map();
  // Building the network legend synchronously filters over 50,000 sites.
  // Under software rendering, opening a result also changes the map camera.
  // A sheet can appear before its click event finishes. Give the original
  // click time to return, since another tap could close the new sheet.
  const heavy=page==='mode-network'||page==='mode-food'||page==='open-unbc'||page==='mode-bcer'||
    page==='mode-canue'||page==='mode-wars'||page==='open-ski-hills'||
    page==='open-cloudburst'||page==='project-heat-shade-priority'||entry.name.startsWith('research-');
  p.setDefaultTimeout(heavy?130000:65000);
  await observeMaps(p);
  if(page==='open-cloudburst'){
    // Run the still-image sheet checks with the same Reduce Motion option
    // available to users. The rain/Drain walk keeps the normal animation.
    if(['cloud-gallery','cloud-settings'].includes(entry.name))
      await p.emulateMedia({reducedMotion:'reduce'});
    await installTerrain(p);
  }
  const errors=[];
  if(entry.name==='tool-air'){
    // Diagnose unavailable archives without keeping arbitrary URLs or headers.
    const providers=new Map([['www.env.gov.bc.ca','BC ENV'],['aqmap.ca','AQmap']]);
    record.archives=[];
    function archive(request,outcome){
      const url=new URL(request.url());
      const source=providers.get(url.hostname);
      if(source&&url.pathname.endsWith('.csv'))record.archives.push({source,outcome});
    }
    p.on('response',response=>archive(response.request(),response.status()));
    p.on('requestfailed',request=>archive(request,compact(request.failure()?.errorText||'Request failed')));
    p.on('console',message=>{
      if(/CORS policy|Access-Control-Allow-Origin/.test(message.text())){
        for(const [host,source] of providers)if(message.text().includes(host))
          record.archives.push({source,outcome:'Browser cross-origin restriction'});
      }
    });
  }
  p.on('pageerror',e=>errors.push(compact(e.message)));
  p.on('crash',()=>errors.push('Renderer crashed'));
  p.on('dialog',async d=>{errors.push(compact(d.message()));await d.dismiss()});
  const pause=(ms=380)=>p.waitForTimeout(ms);
  const body=()=>p.locator('body').innerText();
  const dialog=p.locator('[role="dialog"]:visible').last();
  // Always target controls by their published identifier or visible label.
  function loc(selector, root=p) {
    if (typeof selector==='string'){
      const key=selector.slice(1);
      if(selector[0]==='@')return root.getByTestId(key).last();
      if(selector[0]==='!')return root.getByLabel(key,{exact:true}).last();
      if(selector[0]==='?')return root.getByPlaceholder(key,{exact:true}).last();
      if(selector[0]==='#')return root.locator(key).last();
      return root.getByText(selector,{exact:true}).last();
    }
    if(selector instanceof RegExp)return root.getByText(selector).last();
    return selector;
  }
  const see=(target,timeout)=>loc(target).waitFor({state:'visible',timeout});
  const gone=(target,timeout)=>loc(target).waitFor({state:'hidden',timeout});
  const step=s=>{if(s)record.steps.push(s)};
  let link=page;
  let offset=0;
  let actions=[];
  let manual;
  function handoff(reason){manual=reason}
  async function command(action,target,extra={}){
    const key=target?await selectorFor(target,loc(target)):undefined;
    if(target&&!key)handoff('This control requires manual selection.');
    actions.push({action,...(key?{target:key}:{}),...extra});
    return key;
  }
  function startFrom(key){
    // The outer guide has replayable shortcuts for some intermediate states.
    // Keep the complete path in walk.json but only show the remaining steps.
    link=key;
    offset=record.steps.length;
    actions=[];
    manual=undefined;
  }
  // A dismissed menu leaves the same controls in place. Save the entire
  // observed event sequence, but keep subsequent directions independent of
  // unrelated menus the tester opened and dismissed on that screen.
  function checkpoint() {
    const stepIndex=record.steps.length;
    const actionIndex=actions.length;
    const previous=manual;
    return ()=>{
      record.steps.length=stepIndex;
      actions.length=actionIndex;
      manual=previous;
    };
  }
  async function eventTarget(node,action){
    const target=await node.evaluate((el,action)=>{
      if(action==='tap'){
        // Listen without altering delivery. A selector alone cannot say
        // where a real press landed after the browser scrolled it into view.
        window.__pgWalkPress=null;
        el.addEventListener('pointerdown',event=>{
          if(event.isTrusted)window.__pgWalkPress={x:Math.floor(event.clientX),y:Math.floor(event.clientY)};
        },{capture:true,passive:true,once:true});
      }
      const control=el.closest('[data-testid],[role="button"],[role="switch"],[role=menuitem],[role=menuitemradio]')||el;
      const menu=control.closest('dialog[open].ap-choice-host [role=menu]');
      return {id:control.dataset.testid,role:control.getAttribute('role')||control.tagName,
        label:control.getAttribute('aria-label')?.slice(0,64),
        ...(menu?{menu:menu.ariaLabel,option:control.innerText.trim().slice(0,180)}:{})};
    },action);
    return {action,...target};
  }
  async function center(target,recordScroll=true){
    const node=loc(target);
    await see(node);
    if(recordScroll)await command('center',target);
    await node.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
    await pause(300);
  }
  async function tap(target,how){
    const node=loc(target);
    await see(node);
    if(!await node.evaluate(el=>{
       const b=el.getBoundingClientRect(),owner=el.closest('.pg-sheet')?.getBoundingClientRect();
       return b.top>=(owner?.top??0)+12 && b.bottom<=(owner?.bottom??innerHeight)-12;
    }))await center(node,false);
    const token=await command('tap',target);
    const event=await eventTarget(node,'tap');
    // The terrain can occupy the software compositor for several frames.
    // Send one touch and let it settle. A second press could resume the ride.
    if(entry.name==='ski-ride')await node.tap({timeout:325000});
    else await node.click({timeout:130000});
    const point=await p.evaluate(()=>window.__pgWalkPress);
    if(entry.name==='ski-ride')assert(point,'The ride control did not receive the touch');
    record.events.push({...event,target:token,...point});
    step(how);
    await pause();
  }
  async function fill(target,value,how){
    await command('fill',target,{value});
    const event=await eventTarget(loc(target),'fill');
    await loc(target).fill(value);
    record.events.push(event);
    step(how);
    await pause(540);
  }
  async function backTo(top,label,destination){
    await tap(label,'Return to '+label+'.');
    await see(destination);
    const marker=await selectorFor(destination,loc(destination));
    (record.returns??=[]).push({top,label,marker});
  }
  async function blur(target){
    await command('blur',target);
    await loc(target).blur();
  }
  async function press(target,value){
    await command('press',target,{value});
    const event=await eventTarget(loc(target),'press');
    await loc(target).press(value);
    record.events.push({...event,key:value});
  }
  // Menu traversal and dismissals are probes, independent of the route
  // to a captured screen. Count their input events without adding a
  // replay command which would change focus on another phone.
  async function key(value){
    await p.keyboard.press(value);
    record.events.push({action:'press',key:value});
  }
  async function point(x,y){
    await command('point',null,{x,y});
    await p.touchscreen.tap(x,y);
    record.events.push({action:'point',x,y});
  }
  async function pan(x,y,toX,toY){
    await command('pan',null,{x,y,toX,toY});
    await p.mouse.move(x,y);
    await p.mouse.down();
    await p.mouse.move(toX,toY,{steps:9});
    await pause(210);
    await p.mouse.up();
    record.events.push({action:'pan',x,y,toX,toY});
  }
  async function expand(){
    const box=p.locator('[data-detent]:visible').last();
    if(await box.getAttribute('data-detent')!=='large'){
      await command('expand');
      await box.locator('.pg-handle').press('End');
      record.events.push({action:'expand',key:'End'});
      await see('#[data-detent="large"]');
      await pause();
      step('Pull the sheet up to full height.');
    }
  }
  async function capture(id,title,marker,options={}){
    assert.match(id,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    if(marker)await see(marker);
    if(options.at)await center(options.at);
    if(options.wait)await pause(options.wait);
    let state=await settleMaps(p,options.ready||'walk');
    if(state.loading||state.maps.some(m=>!m.ready))state=await settleMaps(p,options.ready||'walk');
    if(marker)await see(marker);
    if(options.check) await options.check(state);
    const text=await body();
    assert.doesNotMatch(text,failText);
    assert.deepEqual(errors,[]);
    const detail=await p.evaluate(pgState);
    detail.choices=await p.evaluate(visibleChoices);
    const isMenu=!!(options.choice||options.overlay);
    const paint=await inspectTextPaint(p,isMenu);
    detail[isMenu?'menuPaint':'textPaint']=paint;
    console.log('FONT',id,paint.fonts?.map(f=>f.familyName).join(', ')||paint.unavailable||'unmeasured');
    for(const [label,expected] of Object.entries(options.values||{})){
      assert.equal(detail.values?.[label],expected,'Unexpected '+label+' in '+id);
    }
    assert.equal(detail.font,'sf-pro');
    assert.deepEqual(detail.viewport,[402,874]);
    assert(!state.loading,'Still loading');
    if(state.maps.some(m=>!m.ready))throw Error('Map still loading for '+id);
    const image='extra-'+id+'.png';
    const file=join(out,image);
    const before=await p.evaluate(visibleHits);
    const bytes=await p.screenshot({timeout:95000});
    const hits=stableHits(before,await p.evaluate(visibleHits));
    if(options.wheel){
      detail.wheelPaint=await inspectCanvas(p,bytes,p.locator('iframe[data-widget=WheelDOM]'));
      const {fraction,hueBins}=detail.wheelPaint;
      console.log('WHEEL',id,(fraction*100).toFixed(1)+'%',hueBins,'colour bins');
      assert(fraction>=.12&&hueBins>=4,'Wheel did not paint its coloured wedges in the saved phone image');
    }
    if(options.scene){
      detail.scenePaint=await inspectCanvas(p,bytes,options.scene);
      const {colours,dominant}=detail.scenePaint;
      console.log('SCENE',id,colours,'colours, largest share',(dominant*100).toFixed(1)+'%');
      assert(paintedScene(detail.scenePaint),'Scene did not paint terrain in the saved phone image');
    }
    const signature=hash(bytes);
    assert(!record.captures.some(c=>c.signature===signature),'Unchanged image in '+id);
    const used=bytesUsed+[...pending.values()].reduce((n,image)=>n+image.delta,0);
    const delta=bytes.length-(existsSync(file)?statSync(file).size:0);
    assert(used+delta<=budget,'Capture budget reached. Increase PGMAPS_CAPTURE_MIB to continue.');
    assert(!pending.has(file),'Duplicate image name '+file);
    const screen={
      id:'extra-'+id,title,group:options.group||group,app:'PGMaps',build:'current',
      steps:[...(options.steps||record.steps).slice(offset)], image, url:'?page='+link+'&focus=1',
      ...(options.note ? {note:options.note}:{})
    };
    assert(screen.steps.length>0,'Provide navigation steps for '+id);
    const expected=marker?await selectorFor(marker,loc(marker)):undefined;
    const playback={actions:[...actions],marker:expected,manual};
    pending.set(file,{bytes,delta});
    record.captures.push({screen,signature,playback,hits,eventCount:record.events.length,...detail,...state,
      ...(options.choice?{choice:options.choice}:{}),
      ...(options.overlay?{overlay:options.overlay}:{})});
    console.log('OK',screen.id,Math.round(bytes.length/1024)+' KiB');
  }
  try{
    await p.goto(new URL('?page='+page,base).href,{waitUntil:'domcontentloaded',timeout:145000});
    // Terrain and campus widgets can share a software GPU with UIKitWeb.
    await p.waitForFunction(()=>window.appPathUIKit?.name==='UIKitWeb',null,{timeout:heavy?260000:145000});
    // A large network, parcel or collision dataset can arrive well after
    // the shared map control. Table shortcuts also wait for real rows.
    const recoveries=page.startsWith('project-')?[
      {name:'project read',message:'The source took too long. Retry or choose another record.',button:'Retry'},
      {name:'project map',message:/^The map took too long to load\./,button:'Retry map'}
    ]:page==='open-unbc'?
      [{name:'campus map',message:'The campus map took too long to open.',button:'Try again'}]:[];
    if(recoveries.length&&marker){
      // A heading can mount before a project's content or a campus floor.
      // Only retry each app's explicit timeout. A slow load can still be
      // valid, and a generic retry elsewhere could have side effects.
      const readyOrTimeout=recoveries.reduce((target,{message})=>target.or(loc(message)),loc(marker)).last();
      for(let attempt=0;attempt<=2;attempt++){
        await see(readyOrTimeout,entry.name.startsWith('research-')||page==='mode-wars'?300000:heavy?185000:125000);
        const visible=await Promise.all(recoveries.map(r=>loc(r.message).isVisible()));
        const recovery=recoveries[visible.indexOf(true)];
        if(!recovery)break;
        if(attempt===2)throw Error(recovery.name+' timed out after two retries');
        const restore=checkpoint();
        console.log('RETRY',entry.name,recovery.name,attempt+1);
        record.sourceRetries=attempt+1;
        await tap(recovery.button,'Retry the timed-out '+recovery.name+'.');
        await gone(recovery.message);
        restore();
      }
    }
    // Building the searchable well index and the WARS wildlife layer
    // can take longer than downloading their ~40,000 records.
    if(marker)await see(marker,['mode-bcer','mode-wars'].includes(page)?325000:heavy?185000:145000);
    record.readyMs=Date.now()-started;
    console.log('READY',entry.name,record.readyMs);
    await pause(760);
    await run({p,dialog,body,loc,see,gone,pause,step,steps:record.steps,center,tap,fill,blur,press,key,point,pan,expand,capture,startFrom,handoff,checkpoint,backTo});
    assert(record.captures.length>0,'No captures for '+entry.name);
  }catch(e){
    // A software-rendered 3D viewer can stop responding to diagnostic
    // queries. Bound this final read before closing its disposable context.
    const timeout=AbortSignal.timeout(12000);
    const stalled=new Promise(resolve=>timeout.addEventListener('abort',()=>
      resolve({diagnostic:'Renderer did not respond after the failure.'}),{once:true}));
    const inspect=p.evaluate(()=>({
      heading:document.body.innerText.slice(0,185),
      text:document.body.innerText.slice(-550),
      controls:[...document.querySelectorAll('[data-testid],[aria-label]')].map(e=>e.dataset.testid||e.ariaLabel)
        .filter(Boolean).slice(-33).map(s=>s.slice(0,65))
    })).catch(()=>({}));
    const ui=await Promise.race([inspect,stalled]);
    record.error={reason:compact(e.message),...ui,errors};
    if(!ui.diagnostic&&process.env.PGMAPS_REVIEW_IMAGES==='1'){
      mkdirSync(join(out,'review'),{recursive:true});
      await p.screenshot({path:join(out,'review','failed-'+entry.name+'.jpg'),quality:85,timeout:15000}).catch(()=>{});
    }
    console.log('REVIEW',entry.name,record.error.reason);
  }
  const previous=walks[entry.name];
  record.elapsedMs=Date.now()-started;
  console.log('TIME',entry.name,record.readyMs??'-',record.elapsedMs);
  if(record.error && previous?.captures?.length>=record.captures.length){
    // Retain the last complete evidence and surface the failed revisit in
    // issues.json. A subsequent --retry still includes this branch.
    return {...previous,error:record.error};
  }
  for(const [file,{bytes,delta}] of pending){
    writeFileSync(file+'.tmp',bytes);
    renameSync(file+'.tmp',file);
    bytesUsed+=delta;
  }
  return record;
}
const {chromium}=await import('playwright-core');
const {chromePath}=await import('../../../../src/runtimes/web.js');
const browser=await chromium.launch({executablePath:chromePath(),args:['--enable-unsafe-swiftshader','--mute-audio'],
  ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'localhost,127.0.0.1'}}:{})});
try{
  for(const entry of selected.length ? selected.map(key=>flowList.get(key)) : flowList.values()){

    const context=await browser.newContext({viewport:{width:402,height:874},hasTouch:true,acceptDownloads:false,permissions:[],serviceWorkers:'block'});
    try{
      const record={steps:[],captures:[],events:[]};
      await context.route('**/*',r=>{
        const req=r.request();
        if(req.isNavigationRequest() && new URL(req.url()).origin!==base.origin)return r.abort();
        if(!['GET','HEAD','OPTIONS'].includes(req.method())||req.resourceType()==='media')return r.abort();
        if(snapshot&&req.url()===fieldData.url)return r.fulfill({json:snapshot,headers:{'Access-Control-Allow-Origin':'*'}});
        return r.continue();
      });
      console.log('FLOW',entry.name);
      walks[entry.name]=await visit(context,entry,record);
      flush();
      if(bytesUsed>=budget){
        console.warn('Capture budget reached. Use PGMAPS_CAPTURE_MIB and --retry to continue.');
        process.exitCode=1;
        break;
      }
    } finally {await context.close();}
  }
} finally {await browser.close();}
const count=flush();
audit();
console.log(count+' views, '+(bytesUsed/1024/1024).toFixed(2)+' MiB of captures.');
if([...flowList.keys()].some(key=>(!selected.length||selected.includes(key)) && walks[key]?.error))process.exitCode=1;
