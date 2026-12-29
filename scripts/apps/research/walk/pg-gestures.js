// Exercise real browser touches separately from the keyboard-driven paths.
// Only named controls and in-memory preview screens are visited. No Download,
// Share or external navigation actions belong in these checks.
import {chromium} from 'playwright-core';
import {mkdirSync,readFileSync,existsSync,renameSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {chromePath} from '../../../../src/runtimes/web.js';
import {observeMaps,settleMaps} from '../../pgmaps/map-ready.js';
import {observeTrailMap} from './pg-trail-map.js';
import {inspectTextPaint} from './pgmaps-paint.js';

const root=new URL('lab/pgmaps-uikit/',process.env.PAGES_URL||'http://127.0.0.1:4683/');
assert(['localhost','127.0.0.1','[::1]'].includes(root.hostname));
// A short rerun of the selection and Undo checks can also be collected
// separately, without replacing a successful full trail walk.
const trailEdit=process.argv.length===3&&process.argv[2]==='trail-edit';
const dir=process.env.PG_TOUCH_OUT||join(process.env.WALK_OUT||'dist/new/walk',trailEdit?'trail-edit':'gestures');
mkdirSync(dir,{recursive:true,mode:0o700});
const file=join(dir,'checks.json');
const digest=data=>createHash('sha256').update(data).digest('hex');
const report=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{};
const routes={flight:'project-flight-paths',scale:'explore',cards:'maps',frame:'data',trails:'store-loop'};
const routines={flight,scale,cards,frame,trails};
const names=trailEdit?['trails']:process.argv.slice(2);
for(const k of names)assert(Object.hasOwn(routes,k),'Invalid gesture group '+k);
const browser=await chromium.launch({
  executablePath:chromePath(),args:['--enable-unsafe-swiftshader','--mute-audio'],
  ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})
});
let page,session,row,section,pending;
const wait=ms=>page.waitForTimeout(ms);
const tid=id=>page.getByTestId(id).filter({visible:true}).last();
const text=name=>page.getByText(name,{exact:true}).filter({visible:true}).last();
const send=(type,touchPoints,timestamp)=>session.send('Input.dispatchTouchEvent',{type,touchPoints,timestamp});
const point=(x,y,id=1)=>({x,y,id});
const hash=(value)=>digest(Buffer.from(value)).slice(0,16);
const box=async control=>{
  await control.scrollIntoViewIfNeeded();
  await wait(340);
  const b=await control.boundingBox();
  assert(b?.width>6&&b.height>6,'Gesture needs a visible control');
  return {x:b.x+b.width/2,y:b.y+b.height/2};
};
async function hold(control,overlay){
  const {x,y}=await box(control);
  const hit=await control.evaluate((button,{x,y})=>button.contains(document.elementFromPoint(x,y)),{x,y});
  assert(hit,'Press target is covered or clipped');
  const at=Date.now();
  await page.evaluate(()=>{
    window.holdEvents=[];
    const guard=new AbortController();
    window.finishHold=()=>{guard.abort();return window.holdEvents};
    for(const type of ['pointerdown','touchstart','pointerup','touchend','click','cancel','close'])
      document.addEventListener(type,e=>{
        window.holdEvents.push({type,inside:!!e.target.closest?.('.ap-choice-host'),detail:e.detail,
          pointer:e.pointerType,touch:e.sourceCapabilities?.firesTouchEvents});
      },{capture:true,signal:guard.signal});
  });
  await send('touchStart',[point(x,y)]);
  try{
    // A normal click on release is insufficient evidence of a long press.
    await overlay.waitFor({state:'visible',timeout:45000});
    const ms=Date.now()-at;
    row.holds.push({testID:await control.getAttribute('data-testid'),x,y,ms,openBeforeRelease:true});
  }finally{await send('touchEnd',[])}
  await wait(420);
  const events=await page.evaluate(()=>window.finishHold());
  assert(await overlay.isVisible(),'Long press closed the panel on release '+JSON.stringify(events));
  row.holds.at(-1).events=events;
}
async function swipe(start,end){
  const interpolate=t=>start.map(({x,y,id},n)=>point(x+(end[n].x-x)*t,y+(end[n].y-y)*t,id));
  await send('touchStart',start);
  try{
    for(let i=1;i<=6;i++)await send('touchMove',interpolate(i/6));
  }finally{await send('touchEnd',[])}
  await wait(520);
}
async function save(id,title,steps,note=''){
  assert.deepEqual(row.errors,[]);
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.appFont),'sf-pro');
  const data=await page.screenshot({timeout:section==='trails'?135000:55000});
  const {width,height}=section==='trails'?{width:440,height:956}:{width:402,height:874};
  assert.equal(data.readUInt32BE(16),width);
  assert.equal(data.readUInt32BE(20),height);
  const sha=digest(data),image='gesture-'+id+'-'+sha.slice(0,12)+'.png';
  assert(!row.captures.some(s=>s.sha===sha),'Expected a distinct screen');
  pending.set(image,data);
  row.captures.push({id:'gesture-'+id,image,title,steps,note,sha});
  console.log('Captured',id,sha.slice(0,12));
}
try{
 for(section of (names.length?names:Object.keys(routes))){
  console.log('Opening',section);
  const viewport=section==='trails'?{width:440,height:956}:{width:402,height:874};
  const context=await browser.newContext({viewport,hasTouch:true,acceptDownloads:false,
    permissions:[],serviceWorkers:'block',locale:'en-CA',colorScheme:'light'});
  page=await context.newPage();
  page.setDefaultTimeout(245000);
  row={page:routes[section],holds:[],errors:[],captures:[]};
  pending=new Map();
  session=await context.newCDPSession(page);
  if(section==='trails')await observeTrailMap(page);
  else await observeMaps(page);
  page.on('pageerror',e=>row.errors.push(e.message.slice(0,140)));
  page.on('dialog',async d=>{row.errors.push('Unexpected browser dialog');await d.dismiss()});
  page.on('download',d=>{row.errors.push('Unexpected file transfer');d.cancel()});
  await page.route('**/*',r=>{
    const q=r.request(),url=q.url();
    if(!['GET','HEAD','OPTIONS'].includes(q.method())||q.resourceType()==='media'||
       q.isNavigationRequest()&&!url.startsWith(root.origin+'/'))return r.abort();
    if(url.startsWith(root.origin+'/')||/^(https:|data:|blob:)/.test(url))return r.continue();
    return r.abort();
  });
  if(section==='trails'){
    const bundle=process.env.STORE_PG_BUNDLE||'dist/new/store/pgmaps-store/bundle.js';
    assert(existsSync(bundle),'Build the release bundle for the fictional trail sample first.');
    await page.route(new URL('../pgmaps-web/bundle.js',root).href,r=>r.fulfill({path:bundle,contentType:'text/javascript'}));
  }
  try{
    await page.goto(new URL('?page='+row.page,root).href,{waitUntil:'domcontentloaded'});
    await routines[section]();
    await page.evaluate(()=>document.fonts.ready);
    const paint=await inspectTextPaint(page,false);
    assert(paint.fonts?.some(f=>/^SF Pro/.test(f.familyName)),JSON.stringify(paint));
    row.fonts=paint.fonts.map(f=>f.familyName);
    assert.deepEqual(row.errors,[]);
    assert(row.captures.length);
    for(const [image,data] of pending)writeFileSync(join(dir,image),data,{mode:0o600});
    report[section]={...row,passed:true};
    writeFileSync(file+'.next',JSON.stringify(report,null,2)+'\n',{mode:0o600});
    renameSync(file+'.next',file);
    console.log('Verified',section,row.captures.length,row.fonts);
  }catch(e){
    console.error(section,e.message.slice(0,650),row.errors);
    await page.screenshot({path:join(dir,section+'-failed.png'),timeout:38000}).catch(()=>{});
    process.exitCode=1;
  }finally{await context.close()}
 }
}finally{await browser.close()}

async function flight(){
  const globe=page.locator('[aria-valuetext^="Zoom "]').first();
  await globe.waitFor();
  const zoom=async()=>Number((await globe.getAttribute('aria-valuetext')).match(/(\d+)%/)[1]);
  const coast=async()=>hash(await globe.locator('svg path').nth(1).getAttribute('d'));
  const start=await zoom();
  const move=async()=>{
    const {x,y}=await box(globe),before=await coast();
    await swipe([point(x-43,y-17)],[point(x+53,y+26)]);
    const after=await coast();
    assert.notEqual(before,after,'Coastline did not move');
    return {before,after};
  };
  assert.equal(await globe.evaluate(node=>getComputedStyle(node).touchAction),'none');
  await settleMaps(page,'walk',3);
  const steps=['Drag the globe to turn it.'];
  row.rotation=await move();
  assert.equal(await zoom(),start);
  await save('flight-turned','Rotated globe',steps.slice());
  const {x,y}=await box(globe);
  await swipe([point(x-45,y),point(x+45,y,2)],[point(x-85,y),point(x+85,y,2)]);
  const pinched=await zoom();
  assert(pinched>start,'Pinch failed to increase Zoom');
  steps.push('Spread two fingers on the globe to zoom in.');
  await save('flight-zoom','Globe at '+pinched+'% zoom',steps.slice());
  await globe.press('ArrowLeft');
  const decrement=await zoom();
  assert(decrement<pinched);
  await globe.press('ArrowRight');
  assert.equal(await zoom(),pinched);
  row.zoom={start,pinched,decrement,increment:await zoom()};
  await text('Flat map').tap();
  await page.getByText(/Drag to pan\./).first().waitFor();
  row.pan=await move();
  steps.push('Select Flat map.','Drag sideways to pan.');
  await save('flight-pan','Panning the flat map',steps);
}

async function scale(){
  const key=tid('map-scale'),panel=page.locator('dialog.ap-choice-host[open] .ap-popover');
  await key.waitFor();
  await settleMaps(page,'explore',4);
  await hold(key,panel);
  const choices=await panel.getByRole('button').evaluateAll(items=>items.map(el=>el.ariaLabel));
  assert.deepEqual(choices,['Metric','Imperial','Nautical','Metric and imperial','Line','Alternating blocks']);
  const steps=['Press and hold the map scale.'];
  await save('scale-options','Scale options on hold',steps.slice());
  await panel.getByRole('button',{name:'Nautical',exact:true}).tap();
  await panel.waitFor({state:'hidden'});
  await page.waitForFunction(()=>/ nmi\b/.test(document.querySelector('[data-testid=map-scale]')?.ariaLabel));
  steps.push('Select Nautical.');
  await save('scale-nautical','Nautical map scale',steps);
}
async function cards(){
  const menu=page.locator('dialog[open].ap-choice-host .ap-action-list[role=menu]');
  await tid('mode-projects').waitFor();
  await settleMaps(page,'maps',4);
  const controls=[
    ['mode-transit','Download data'],['mode-ev','Download data'],
    ['mode-food','Download data'],['mode-projects','Browse projects'],['mode-parcelmap','Download basemap only']
  ];
  for(const [id,action] of controls){
    console.log('Holding',id);
    const card=tid(id);
    await card.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await wait(350);
    const origin=await card.boundingBox();
    const label=await card.getAttribute('aria-label');
    await hold(card,menu);
    assert.equal(await menu.getAttribute('aria-label'),label);
    assert.equal(await card.getAttribute('aria-expanded'),'true');
    const names=(await menu.getByRole('menuitem').allInnerTexts()).map(s=>s.trim());
    assert(names.includes(action),JSON.stringify({id,names}));
    assert.equal(names.filter(s=>s.startsWith('Download')).length,action.startsWith('Download')?1:0);
    row.holds.at(-1).actions=names;
    await save(id,label+' actions',['Find '+label+' in the map catalogue.','Press and hold the map card.'],
      'The menu opened before the finger was lifted. No download was started.');
    await page.keyboard.press('Escape');
    await menu.waitFor({state:'hidden'});
    assert.equal(await card.getAttribute('aria-expanded'),'false');
    const returned=await card.boundingBox();
    assert(returned&&Math.abs(returned.y-origin.y)<2,'Lost the original card position');
    row.holds.at(-1).returned=true;
  }
}

async function trails(){
  const button=name=>page.getByRole('button',{name,exact:true}).filter({visible:true}).last();
  const detail='The app’s sample archive contains eight fictional trails. It stays in memory.';
  const steps=[];
  const capture=async(id,title,step)=>{
    steps.push(step);
    await wait(670);
    await save('trail-'+id,title,steps.slice(),detail);
  };
  const close=async()=>{await button('Close').tap();await wait(650)};
  // The open planner shows a label. It becomes a button after Done.
  const loop=text('2.77 km · 41 min');
  await loop.waitFor();
  await text('Start 0 m from centre').waitFor();
  assert.equal(await page.locator('html').getAttribute('data-store-view'),'store-loop');
  await button('Loop 2').tap();
  await text('2.74 km · 41 min').waitFor();
  if(trailEdit){
    steps.push('Select Loop 2.');
    await editLoop(button,capture);
    return;
  }
  await capture('second','Loop 2','Select Loop 2.');
  await editLoop(button,capture);
  steps.push('Undo the exclusion to restore Loop 2.');
  await button('Loop 1').tap();
  await loop.waitFor();
  await button('3 trails').tap();
  await text('Willow Walk').waitFor();
  await capture('route','Trails on Loop 1','Return to Loop 1 and open 3 trails.');
  await button('Done').tap();
  await button('2.77 km · 41 min').waitFor();
  page.setDefaultTimeout(65000);
  await button('Map table').tap();
  await button('Table fields').waitFor();
  await capture('table','Mini map table','Tap Done and open Map table.');
  await close();
  await button('Mini map information').tap();
  await text('Make default').waitFor();
  await capture('about','About this mini map','Close the table and open Mini map information.');
  await close();
  await button('Search this map').tap();
  await tid('mini-map-result-7').waitFor();
  const results=page.locator('[data-testid^="mini-map-result-"]');
  assert.equal(await results.count(),8);
  await capture('search','Eight sample trails','Close the information sheet and tap Search this map.');
  const trail=results.filter({hasText:'Pine Bend'});
  assert.equal(await trail.count(),1);
  await trail.tap();
  const profile=page.frameLocator('iframe[data-widget="TrailProfileDOM"]');
  const slider=profile.getByRole('slider',{name:'Trail profile by distance'});
  await slider.waitFor();
  await button('Reverse profile').waitFor();
  assert.equal(Number(await slider.getAttribute('aria-valuenow')),0);
  await capture('pine','Pine Bend profile','Select Pine Bend.');
  const marker=page.locator('.maplibregl-marker').filter({has:page.getByLabel('Trail profile position')});
  async function measure(){
    const at=Number(await slider.getAttribute('aria-valuenow'));
    const label=await slider.getAttribute('aria-valuetext');
    assert.match(label,/elevation/);
    const distance=label.split(' · ')[0];
    await marker.getByText(distance,{exact:true}).waitFor({timeout:35000});
    const {x,y}=await marker.boundingBox();
    return {at,label,x,y};
  }
  await slider.scrollIntoViewIfNeeded();
  const b=await slider.boundingBox();
  const at=t=>point(b.x+b.width*t,b.y+b.height*.5);
  await send('touchStart',[at(.25)]);
  try{
    await wait(710);
    row.first=await measure();
    for(const t of [.35,.5,.63,.75])await send('touchMove',[at(t)]);
    await wait(640);
    row.second=await measure();
  }finally{await send('touchEnd',[])}
  const end=Number(await slider.getAttribute('aria-valuemax'));
  assert(row.first.at>0&&row.first.at<end/2&&row.second.at>end/2);
  assert(Math.hypot(row.first.x-row.second.x,row.first.y-row.second.y)>1);
  await capture('cursor','Elevation and distance','Drag across the elevation chart. The map marker follows the trail.');
  await slider.press('ArrowLeft');
  row.key=await measure();
  assert.equal(row.key.at,Math.round(row.second.at)-1);
  await slider.press('End');
  row.end=await measure();
  assert.equal(row.end.at,end);
  await button('Reverse profile').tap();
  await text('Reversed').waitFor();
  await capture('reverse','Reversed profile','Move to the end of the chart with End, then tap Reverse.');
  await close();
  await button('Close mini map').tap();
  await tid('current-maps').waitFor();
  await page.locator('.maplibregl-canvas').nth(1).waitFor({state:'detached'});
  row.returned=true;
}

async function editLoop(button,capture){
  async function observe(phase){
    const handle=await page.waitForFunction(phase=>{
      const state=window.previewTrailMap();
      if(!state?.tap)return;
      if(phase==='picked')return state.selected?.length&&state.tap.highlighted&&!state.excluded?state:null;
      if(phase==='excluded')return state.excluded?.length===1&&!state.selected?state:null;
      return !state.selected&&!state.excluded?state:null;
    },phase,{polling:480,timeout:115000});
    const result=await handle.jsonValue();
    await handle.dispose();
    return result;
  }
  const routeHash=path=>hash(JSON.stringify(path));
  await text('Tap a trail to edit the loop.').waitFor();
  assert.equal(await button('Loop 2').getAttribute('aria-pressed'),'true');
  const start=await observe('start');
  const {x,y}=start.tap;
  console.log('Selecting trail at',x,y);
  await page.touchscreen.tap(x,y);
  await button('Exclude section').waitFor({timeout:65000});
  await button('Include trail').waitFor();
  await button('Cancel').waitFor();
  const label=await page.getByText(/^Aspen Ridge · /).innerText({timeout:45000});
  const picked=await observe('picked');
  assert.deepEqual(picked.route,start.route,'Picking a segment changed the route');
  assert.deepEqual([picked.tap.x,picked.tap.y],[x,y]);
  await capture('picked','Edit Aspen Ridge','Tap the upper right stretch of the purple trail to select Aspen Ridge.');
  await button('Exclude section').tap();
  await text('1 excluded').waitFor({timeout:90000});
  await text('2.77 km · 41 min').waitFor();
  const changed=await observe('excluded');
  assert.deepEqual(changed.excluded[0],picked.selected,'Wrong section excluded');
  assert.notDeepEqual(changed.route,start.route,'Excluding a trail left the original path');
  await capture('excluded','Loop without Aspen Ridge','Choose Exclude section and wait for the replacement route.');
  await button('Undo').tap();
  await text('2.74 km · 41 min').waitFor();
  await text('Start 0 m from centre').waitFor();
  await text('Tap a trail to edit the loop.').waitFor();
  assert.equal(await button('Loop 2').getAttribute('aria-pressed'),'true');
  assert(!await button('Undo').isVisible());
  const restored=await observe('restored');
  assert.deepEqual(restored.route,start.route,'Undo did not restore the original geometry');
  row.edit={label,x,y,selected:routeHash(picked.selected),excluded:routeHash(changed.excluded[0]),
    start:routeHash(start.route),rerouted:routeHash(changed.route),restored:routeHash(restored.route)};
  console.log('Trail edit verified',row.edit);
}

async function frame(){
  await tid('data-coverage').tap();
  await text('Current view').tap();
  await tid('preview-download').tap();
  await text('Pan and zoom to select the area').waitFor();
  const counts=tid('area-counts');
  await counts.waitFor();
  async function read(){
    const result=await settleMaps(page,'walk',4);
    const zoom=result.maps.at(-1)?.zoom;
    assert(Number.isFinite(zoom),'Missing map');
    assert(result.maps.every(m=>m.ready)&&!result.loading,'Map is still loading');
    const detail=await counts.innerText();
    assert.match(detail,/records/i);
    return {zoom,detail};
  }
  row.before=await read();
  const x=201,y=358;
  assert(await page.evaluate(({x,y})=>!!document.elementFromPoint(x,y)?.closest('.maplibregl-map'),{x,y}));
  // Use one short pair of browser touch presses even when dispatch has
  // to cross a busy rendering process. Do not substitute a map method.
  const at=Date.now()/1000;
  for(const t of [at,at+.135]){
    await send('touchStart',[point(x,y)],t);
    await send('touchEnd',[],t+.048);
  }
  await wait(1050);
  row.closer=await read();
  assert(row.closer.zoom>row.before.zoom+.5,'Double tap did not zoom the frame');
  assert.notEqual(row.closer.detail,row.before.detail,'Zoom did not update the estimate');
  const steps=['Open Data coverage and choose Current view.','Open Adjust area on map.',
    'Double tap the center of the map.'];
  const note='The estimate updates inside the preview. No download was started.';
  await save('frame-zoom','Zoomed download area',steps.slice(),note);
  await swipe([point(137,306)],[point(297,551)]);
  row.after=await read();
  assert.notEqual(row.closer.detail,row.after.detail,'Pan did not update the estimate');
  steps.push('Swipe down and to the right.');
  await save('frame-drag','Panned download area',steps,note);
  await page.setViewportSize({width:874,height:402});
  const button=tid('frame-download');
  await button.waitFor();
  await wait(850);
  const rect=row.landscape=await button.boundingBox();
  assert(rect?.width>0&&rect.height>0&&rect.y>=0&&rect.x>=0&&
    rect.y+rect.height<=403&&rect.x+rect.width<=875,'Landscape actions outside the phone');
  await page.screenshot({path:join(dir,'frame-wide.png'),timeout:54000});
  await page.setViewportSize({width:402,height:874});
  await text('Cancel').tap();
  await tid('data-coverage').waitFor();
  await tid('frame-download').waitFor({state:'hidden'});
}
