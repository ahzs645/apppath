import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import projects from './pgmaps-projects.js';

// Exercise the real launch loop with a simulated clock. Each read can
// arrive late when the page is busy constructing a large vector layer.
const source=readFileSync(new URL('./launch-map.js',import.meta.url),'utf8')
  .replace("import {pgState} from './pg-state.js';",'');
function phone({delay=0,interrupt=false,missing=false}={}){
  let now=0;
  const taps=[],handlers={};
  const el={
    getClientRects:()=>[{}],querySelector:()=>null,closest:()=>null,
    getBoundingClientRect:()=>({top:20,bottom:60}),click(){taps.push(now)}
  };
  const window={};
  runInNewContext(source,{
    window,AbortController,innerHeight:874,CSS:{escape:x=>x},
    performance:{now:()=>now},addEventListener:(type,fn)=>{handlers[type]=fn},
    getComputedStyle:()=>({visibility:'visible'}),
    document:{querySelectorAll:()=>missing?[]:[el]},
    setTimeout(resolve,ms){
      now+=ms+delay;
      if(interrupt)handlers.pointerdown({isTrusted:true});
      resolve();
    }
  });
  const open=n=>window.launchMap({page:'mode-network',marker:'@menu',
    actions:Array.from({length:n},()=>({action:'tap',target:'@network-technology'}))},
    {route:'mode-network'});
  return {open,taps};
}

test('a long map sequence can finish when each control is available',async()=>{
  const mobile=phone({delay:38000});
  assert(await mobile.open(6));
  assert.equal(mobile.taps.length,6);
});
test('a stuck map load stops even with many controls left',async()=>{
  const mobile=phone({delay:38000});
  await assert.rejects(mobile.open(25),/Preview timed out/);
  assert(mobile.taps.length<25);
  await assert.rejects(phone({delay:20000,missing:true}).open(1),/Waiting for @network-technology/);
});
test('a real touch interrupts the sequence before any further input',async()=>{
  const mobile=phone({interrupt:true});
  await assert.rejects(mobile.open(3),/interrupted/);
  assert.deepEqual(mobile.taps,[0]);
});

function parcelPhone({overlay=true,interrupt=false}={}){
  let now=0;
  const events=[],handlers={},window={};
  const canvas={
    matches:()=>true,getBoundingClientRect:()=>({left:20,top:30}),
    dispatchEvent(event){events.push([event.type,now]);}
  };
  const map={
    getCanvas:()=>canvas,isMoving:()=>false,isStyleLoaded:()=>true,areTilesLoaded:()=>true,
    queryRenderedFeatures(point){
      assert.deepEqual([...point],[149,471]);
      return [{source:'openmaptiles'},...(overlay&&now>1450?[{source:'lots'}]:[])];
    }
  };
  runInNewContext(source,{
    window,AbortController,performance:{now:()=>now},document:{elementFromPoint:()=>canvas},
    MouseEvent:class {constructor(type){this.type=type;}},
    addEventListener:(name,fn)=>{handlers[name]=fn;},
    setTimeout(resolve,ms){now+=ms;if(interrupt)handlers.wheel({isTrusted:true});resolve();}
  });
  const open=()=>window.launchMap({page:'mode-parcelmap',actions:[{action:'point',x:169,y:501}]},
    {route:'mode-parcelmap'},[{map,changed:0,idle:true}]);
  return {events,open};
}

test('a parcel tap waits for the overlay at the exact location on the canvas',async()=>{
  const phone=parcelPhone();
  assert(await phone.open());
  assert.deepEqual(phone.events.map(row=>row[0]),['mousedown','mouseup','click']);
  assert(phone.events.every(row=>row[1]>1450));
});
test('an empty layer or real gesture cannot select a parcel by mistake',async()=>{
  const empty=parcelPhone({overlay:false}),interrupted=parcelPhone({interrupt:true});
  await assert.rejects(empty.open(),/Waiting for parcel boundaries/);
  await assert.rejects(interrupted.open(),/interrupted/);
  assert.deepEqual(empty.events,[]);
  assert.deepEqual(interrupted.events,[]);
});

// A sheet and familiar controls can already be mounted underneath a
// loading view. Advance the clock without making a browser request.
function startingPhone({shown={},disabledUntil=0,loaderUntil=0,openingUntil=0,interruptAt=Infinity,
                        movingUntil=0,idleAt=0,tilesAt=0,afterTap=[],modal}={}){
  let now=0;
  const actions=[],handlers={},window={},points=[];
  const canvas={
    isConnected:true,matches:s=>s==='canvas.maplibregl-canvas',
    dispatchEvent:event=>{if(event.type==='click')points.push([event.clientX,event.clientY,now])},
  };
  const map={getCanvas:()=>canvas,isMoving:()=>now<movingUntil,
    isStyleLoaded:()=>true,areTilesLoaded:()=>now>=tilesAt};
  let stall=0,position=50;
  const button={
    getClientRects:()=>[{}],getBoundingClientRect:()=>{
      const top=now<modal?.onscreenAt?900:now<modal?.movingUntil?500-now/100:80;
      return {top,bottom:top+44,left:40,width:140,height:44};
    },
    contains:node=>node===button,
    closest:selector=>{
      if(modal&&selector==='[aria-label="Projection"] button')return button;
      if(modal&&selector==='[aria-modal="true"][role="dialog"]:not(.pg-sheet)')return now>=modal.dialogAt?overlay:null;
      return selector.includes('[disabled]')&&now<disabledUntil?button:null;
    },
    querySelector:()=>null,matches:()=>false,getAttribute:name=>name==='aria-valuenow'?String(position):null,
    click:()=>{actions.push(['tap',now]);stall=afterTap.shift()||0},
    scrollIntoView:()=>actions.push(['center',now]),
    dispatchEvent(event){
      if(event.type==='keydown'){
        actions.push([event.key,now]);
        if(event.key==='End')sheet.dataset.detent='large';
        if(event.key==='ArrowLeft')position-=10;
      }
      return true;
    }
  };
  const sheet={...button,dataset:{detent:'medium'},querySelector:key=>key==='.pg-handle'?button:null};
  const overlay={...button,getBoundingClientRect:()=>({top:0,bottom:874,width:402,height:874})};
  // The opener stays on the sheet while the table header slides above it.
  const areaButton={...button,getBoundingClientRect:()=>({top:480,bottom:524,width:360,height:44})};
  const query=key=>{
    if(key==='[role="progressbar"]')return now<loaderUntil?overlay:null;
    if(key==='[data-detent]'||key==='[data-detent="large"]'&&sheet.dataset.detent==='large')return sheet;
    if(key==='[data-testid="area-table"]'&&now>=shown[key])return areaButton;
    return now>=shown[key]?button:null;
  };
  runInNewContext(source,{
    window,AbortController,innerHeight:874,innerWidth:402,CSS:{escape:x=>x},
    NodeFilter:{SHOW_TEXT:4},
    performance:{now:()=>now},addEventListener:(type,fn)=>{handlers[type]=fn},
    KeyboardEvent:class {constructor(type,{key}){this.type=type;this.key=key}},
    MouseEvent:class {constructor(type,options){this.type=type;Object.assign(this,options)}},
    getComputedStyle:()=>({visibility:'visible'}),
    document:{elementFromPoint:()=>now>=modal?.exposedAt?button:canvas,
      querySelector:query,querySelectorAll:key=>query(key)?[query(key)]:[],
      createTreeWalker(){
        const lines=Object.keys(shown).filter(key=>!key.startsWith('[')&&query(key));
        return {nextNode:()=>lines.length?{data:lines.shift(),parentElement:button}:null};
      },
      body:{get innerText(){return now<openingUntil?'Opening UNBC…':'Floor 1'}}},
    setTimeout(resolve,ms){
      now+=ms+1000+stall;
      stall=0;
      if(now>=interruptAt)handlers.pointerdown({isTrusted:true});
      resolve();
    }
  });
  const open=(page,steps,chapter,marker)=>window.launchMap({page,chapter,marker,
    actions:steps.map(target=>typeof target==='object'?target:
      target==='expand'?{action:'expand'}:{action:'tap',target})},{route:page,chapter},new Set([{map,get idle(){return now>=idleAt}}]));
  return {open,actions,points,elapsed:()=>now};
}

test('scope opens Table only after Results and the visible map extent both settle',async()=>{
  const shown={'[data-testid="result-0"]':85000,Table:5000,'[data-testid="table-source"]':0};
  const steps=['Table','@table-source'];
  for(const delay of [{idleAt:100000},{tilesAt:100000},{movingUntil:100000},{}]){
    const p=startingPhone({shown,...delay});
    assert(await p.open('results',steps));
    assert(p.actions[0][1]>=Math.max(85000,...Object.values(delay)));
  }
  const timeout=startingPhone({shown,idleAt:Infinity});
  await assert.rejects(timeout.open('results',steps),/Waiting for Results and map extent/);
  assert.equal(timeout.actions.length,0);
  const ordinary=startingPhone({shown,idleAt:Infinity});
  assert(await ordinary.open('results',['Table']));
  assert(ordinary.actions[0][1]<85000);
});

const assessment='#[aria-label^="BC Assessment. "]:not([aria-label*="loading" i])';
const drawing='#[aria-label^="Parcel boundaries · "]';
const parcelStart=[assessment,'@result-0','expand','@parcel-zoning','@parcel-dates'];
const parcelControls={
  [assessment.slice(1)]:142000,'[data-testid="result-0"]':0,
  '[data-testid="parcel-zoning"]':0,'[data-testid="parcel-dates"]':0,
  '[data-testid="parcel-run-comparison"]':206000,
};
const center=target=>({action:'center',target});

const vertices=[[125,350],[285,384],[205,542]];
const sketch=['@basemap-area','Custom polygon','@draw-download',...vertices.map(([x,y])=>({action:'point',x,y}))];
const triangle='1.77 km² · Path 3.83 km · 3 points';
const basemapControls={
  '[data-testid="basemap-area"]':84000,'Custom polygon':85000,'[data-testid="draw-download"]':104000,
  'Use area':133000,[triangle]:151000,'[data-testid="preview-download"]':161000,
  '[data-testid="area-counts"]':300000,
};

test('all three basemap paths wait for Explorer, drawing mode and the three recorded map points',async()=>{
  for(const [more,marker] of [
    [[],triangle],
    [['Use area',center('@preview-download')],'@preview-download'],
    [['Use area',center('@preview-download'),'@preview-download'],'@area-counts'],
  ]){
    const phone=startingPhone({shown:basemapControls,movingUntil:146000});
    assert(await phone.open('download',[...sketch,...more],undefined,marker));
    assert(phone.actions[0][1]>=84000);
    assert.deepEqual(phone.points.map(([x,y])=>[x,y]),vertices);
    assert(phone.points.every(([, ,time])=>time>=146000));
    if(marker==='@area-counts'){
      assert(phone.elapsed()>=300000);
      assert.equal(phone.actions.filter(a=>a[0]==='tap').length,5);
    }
  }
});
test('a missing drawing toolbar or interrupted preparation cannot mark the underlying Explorer map',async()=>{
  const absent=startingPhone({shown:{...basemapControls,'Use area':Infinity}});
  await assert.rejects(absent.open('download',sketch),/Waiting for polygon drawing tools/);
  assert.deepEqual(absent.points,[]);
  const stopped=startingPhone({shown:basemapControls,interruptAt:61000});
  await assert.rejects(stopped.open('download',sketch),/interrupted/);
  assert.deepEqual(stopped.actions,[]);
  assert.deepEqual(stopped.points,[]);
  const ordinary=startingPhone({shown:basemapControls});
  await assert.rejects(ordinary.open('maps',['@basemap-area']),/Waiting for @basemap-area/);
  assert.deepEqual(ordinary.actions,[]);
});
test('a busy property crime layer can finish painting only with the requested report menu selected',async()=>{
  const bar='#[aria-label^="Property Crime. "]:not([aria-label*="loading" i])';
  const picker='#button.ap-picker[aria-label="Report year"]';
  const marker='#dialog[open] [role=menu][aria-label="Report year"] [role=menuitemradio][aria-checked=true]';
  const steps=[bar,'@open-crime','expand',center(picker),picker];
  const shown={[bar.slice(1)]:125000,'[data-testid="open-crime"]':127000,[picker.slice(1)]:137000};
  const phone=startingPhone({shown:{...shown,[marker.slice(1)]:235000},afterTap:[0,0,105000]});
  assert(await phone.open('mode-crime',steps,undefined,marker));
  assert(phone.elapsed()>=235000);
  const missing=startingPhone({shown});
  await assert.rejects(missing.open('mode-crime',steps,undefined,marker),/Waiting for .*Report year/);
});

test('a slow food spin opens only the real winner, never the unanimated fallback',async()=>{
  const shown={'[aria-label="Spin wheel"]':0,'[data-testid="wheel-winner"]':66000,
    '[data-testid="open-inspections"]':68000};
  const steps=['!Spin wheel','@wheel-winner'];
  const phone=startingPhone({shown});
  assert(await phone.open('mode-food',steps,undefined,'@open-inspections'));
  assert.equal(phone.actions.length,2);
  assert(phone.actions[1][1]>=66000);
  const unavailable=startingPhone({shown:{'[aria-label="Spin wheel"]':0,'[data-testid="spin-wheel"]':10000}});
  await assert.rejects(unavailable.open('mode-food',steps),/Waiting for @wheel-winner/);
  assert.equal(unavailable.actions.length,1);
  assert(unavailable.elapsed()<89000);
});

test('each parcel picker waits for the date index and opens the corresponding menu',async()=>{
  for(const [field,name] of [['from','Earlier'],['to','Later']]){
    const target='@parcel-'+field;
    const marker='#dialog[open] [role=menu][aria-label="'+name+' source"] [role=menuitemradio][aria-checked=true]';
    const phone=startingPhone({shown:{...parcelControls,['[data-testid="parcel-'+field+'"]']:206000,
      [marker.slice(1)]:212000}});
    assert(await phone.open('mode-assessment',[...parcelStart,center(target),target],undefined,marker));
    assert.deepEqual(phone.actions.slice(-2).map(a=>a[0]),['center','tap']);
    assert(phone.actions.at(-2)[1]>=206000&&phone.elapsed()>=212000);
  }
});
test('both parcel result paths wait for the drawing only after Compare was tapped',async()=>{
  for(const overlap of [false,true]){
    const phone=startingPhone({shown:{...parcelControls,[drawing.slice(1)]:352000,'Parcel overlaps':353000}});
    const steps=[...parcelStart,'@parcel-run-comparison',center(drawing)];
    if(overlap)steps.push(center('Parcel overlaps'));
    assert(await phone.open('mode-assessment',steps,undefined,overlap?'Parcel overlaps':drawing));
    assert(phone.actions[5][1]>=206000&&phone.actions[6][1]>=352000);
    assert.equal(phone.actions.filter(([a])=>a==='center').length,overlap?2:1);
  }
});
test('a missing parcel source, disabled comparison or user gesture never triggers an extra tap',async()=>{
  const steps=[...parcelStart,'@parcel-run-comparison',center(drawing)];
  const missing=startingPhone({shown:parcelControls});
  await assert.rejects(missing.open('mode-assessment',steps),/Waiting for .*Parcel boundaries/);
  assert.equal(missing.actions.length,6);
  assert(missing.elapsed()<366000);
  const disabled=startingPhone({shown:{'[data-testid="parcel-run-comparison"]':0},disabledUntil:Infinity});
  await assert.rejects(disabled.open('mode-assessment',['@parcel-run-comparison']),/manually/);
  assert.deepEqual(disabled.actions,[]);
  const stopped=startingPhone({shown:parcelControls,interruptAt:160000});
  await assert.rejects(stopped.open('mode-assessment',steps),/interrupted/);
  assert.equal(stopped.actions.length,5);
  const ordinary=startingPhone({shown:{'[data-testid="parcel-to"]':57000}});
  await assert.rejects(ordinary.open('mode-assessment',['@parcel-to']),/Waiting for @parcel-to/);
  assert.deepEqual(ordinary.actions,[]);
});

test('a project waits through Explorer and a blocking load before expanding the sheet',async()=>{
  const phone=startingPhone({shown:{'[data-testid="edit-model"]':85000},loaderUntil:125000});
  assert(await phone.open('project-heat-shade-priority',['expand']));
  assert.equal(phone.actions.length,1);
  assert.equal(phone.actions[0][0],'End');
  assert(phone.actions[0][1]>=125000);
  const wrong=startingPhone();
  await assert.rejects(wrong.open('project-heat-shade-priority',['expand']),/Waiting for @edit-model/);
  assert.deepEqual(wrong.actions,[]);
  assert(wrong.elapsed()<252000);
});
test('a slow first project control gets its own budget, a missing second control does not',async()=>{
  const phone=startingPhone({shown:{'[data-testid="edit-model"]':225000}});
  await assert.rejects(phone.open('project-heat-shade-priority',['@edit-model','@coverage-filter']),
    /Waiting for @coverage-filter/);
  assert.equal(phone.actions.length,1);
  assert(phone.actions[0][1]>=225000);
  assert(phone.elapsed()<280000);
});
test('every recorded project that begins by expanding waits for its own walk marker',async()=>{
  const recordings=new Map();
  projects((name,page,group,marker)=>recordings.set(name,{page,marker}));
  for(const name of ['ecolens','model-offline','research-locations','research-facility',
      'research-specialists','research-area-table','research-lidar','research-project']){
    const {page,marker}=recordings.get(name);
    const key=marker.startsWith('@')?'[data-testid="'+marker.slice(1)+'"]':marker;
    const phone=startingPhone({shown:{[key]:72000,'[aria-label="Map view"]':0}});
    const steps=name==='research-lidar'?['expand','!Map view']:['expand'];
    assert(await phone.open(page,steps),name);
    assert(phone.actions[0][1]>=72000,name);
  }
});
test('Flat map waits for the active flight dialog and a visible projection button without scrolling',async()=>{
  const shown={'Flat map':0,'Display settings':0};
  for(const delay of [{dialogAt:73000},{onscreenAt:81000},{exposedAt:94000}]){
    const flight={dialogAt:0,onscreenAt:0,exposedAt:0,...delay};
    const phone=startingPhone({shown,modal:flight});
    assert(await phone.open('project-flight-paths',['Flat map','Display settings']));
    assert.deepEqual(phone.actions.map(([type])=>type),['tap','tap']);
    assert(phone.actions[0][1]>=Math.max(...Object.values(flight)));
  }
  const covered=startingPhone({shown,modal:{dialogAt:0,onscreenAt:0,exposedAt:Infinity}});
  await assert.rejects(covered.open('project-flight-paths',['Flat map']),/Waiting for Flat map/);
  assert.deepEqual(covered.actions,[]);
});
test('BCTS table options wait for a settled modal header without scrolling the underlying project',async()=>{
  const shown={'[data-testid="area-table"]':0,'[aria-label="Table options"]':0};
  const page='project-bcts-operating-areas-lidar';
  const steps=['expand','@area-table','!Table options'];
  for(const delay of [{dialogAt:12000},{onscreenAt:12000},{exposedAt:12000},{movingUntil:12000}]){
    const phone=startingPhone({shown,modal:{dialogAt:0,onscreenAt:0,exposedAt:0,...delay}});
    assert(await phone.open(page,steps));
    assert.deepEqual(phone.actions.map(([type])=>type),['End','tap','tap']);
    assert(phone.actions[2][1]>12000);
  }
  for(const blocked of [{exposedAt:Infinity},{movingUntil:Infinity}]){
    const phone=startingPhone({shown,modal:{dialogAt:0,onscreenAt:0,exposedAt:0,...blocked}});
    await assert.rejects(phone.open(page,steps),/Waiting for !Table options/);
    assert.deepEqual(phone.actions.map(([type])=>type),['End','tap']);
  }
  const standard=startingPhone({shown});
  assert(await standard.open('table',['!Table options']));
  assert.deepEqual(standard.actions,[['tap',0]]);
});
test('a chapter jump waits for the fourth chapter selection before opening Full map',async()=>{
  const phone=startingPhone({shown:{'[data-testid="story-mode"]':0,
    '[data-testid="story-tab-3"]:is([aria-selected=true],[aria-pressed=true])':72000}});
  assert(await phone.open('project-example-prague',['@story-mode'],'4'));
  assert.equal(phone.actions.length,1);
  assert(phone.actions[0][1]>=72000);
});
test('Prague waits for Story and both maps before using the comparison divider',async()=>{
  const shown={'[data-testid="story-mode"]':0,
    '[data-testid="story-tab-3"]:is([aria-selected=true],[aria-pressed=true])':72000,
    '[aria-label="Story"]':105000,'[data-testid="comparison-divider"]':183000};
  const steps=['@story-mode',{action:'press',target:'@comparison-divider',value:'ArrowLeft'}];
  const phone=startingPhone({shown});
  assert(await phone.open('project-example-prague',steps,'4','@comparison-divider'));
  assert.deepEqual(phone.actions.map(([type])=>type),['tap','ArrowLeft']);
  assert(phone.actions[1][1]>=183000);
  for(const [absent,reason] of [
    ['[aria-label="Story"]',/Waiting for !Story/],
    ['[data-testid="comparison-divider"]',/Waiting for @comparison-divider/],
  ]){
    const blocked=startingPhone({shown:{...shown,[absent]:Infinity}});
    await assert.rejects(blocked.open('project-example-prague',steps,'4'),reason);
    assert.deepEqual(blocked.actions.map(([type])=>type),['tap']);
    assert(blocked.elapsed()<205000);
  }
});
function comparisonPhone({repeat=false,unrelated=false,covered=false,disabled=false,interrupt=false,stuck=false,
                          credits=true,slow=false}={}){
  const window={},actions=[],handlers={};
  const failure='Couldn’t load both maps.';
  const sourceMarker='dialog[open].ap-choice-host .ap-popover[role=group][aria-label="Map information"]';
  const sourceButton='[aria-haspopup=dialog][aria-label="Map information"]';
  const page='project-example-prague',chapter='4';
  let now=0,retried=false,expanded=false,opened=false,position=50;
  const node={
    getClientRects:()=>[{}],closest:()=>null,querySelector:()=>null,matches:()=>false,
    getBoundingClientRect:()=>({top:100,bottom:144,left:40,width:42,height:44}),
  };
  const retry={...node,contains:el=>el===retry,closest:s=>disabled&&s.includes('[disabled]')?retry:null,
    click(){actions.push('Retry');retried=true}};
  const error={...node,tagName:'SPAN',getClientRects:()=>retried?[]:[{}],parentElement:{nextElementSibling:{
    querySelector:key=>!unrelated&&key.includes('[aria-label="Retry"]')?retry:null,
  }}};
  const divider={...node,getAttribute:name=>name==='aria-valuenow'?String(position):null,dispatchEvent(event){
    if(event.type==='keydown'){
      actions.push(event.key);
      if(!stuck)position+=event.key==='ArrowLeft'?-10:10;
    }
    return true;
  }};
  const query=key=>{
    if(key.includes('story-tab-3'))return node;
    if(key==='[data-testid="story-mode"]')return {...node,click(){actions.push('Full map');expanded=true}};
    if(key==='[aria-label="Story"]'&&expanded)return node;
    if(key==='[data-testid="comparison-divider"]'&&retried&&!repeat&&!slow)return divider;
    if(key===sourceButton)return {...node,click(){actions.push('Map information');opened=true}};
    if(key===sourceMarker&&opened)return {...node,querySelectorAll:()=>credits?
      ['© OpenStreetMap contributors','© OpenMapTiles','OpenFreeMap'].map(innerText=>({...node,innerText})):[]};
  };
  runInNewContext(source,{
    window,AbortController,innerHeight:874,innerWidth:402,CSS:{escape:x=>x},NodeFilter:{SHOW_TEXT:4},
    performance:{now:()=>now},addEventListener:(name,fn)=>{handlers[name]=fn},
    KeyboardEvent:class {constructor(type,{key}){this.type=type;this.key=key}},
    getComputedStyle:()=>({visibility:'visible'}),
    document:{body:{},elementFromPoint:()=>covered?node:retry,
      querySelector:key=>key==='[aria-label="Retry"]'&&(!retried||repeat)?retry:null,
      querySelectorAll:key=>query(key)?[query(key)]:[],
      createTreeWalker(){
        const entries=[{data:failure,parentElement:retried?{...node,parentElement:error.parentElement}:error}];
        return {nextNode:()=>entries.shift()};
      }},
    setTimeout(resolve,ms){
      now+=slow&&retried?406000:1000+ms;
      if(interrupt)handlers.pointerdown({isTrusted:true});
      resolve();
    }
  });
  const open=()=>window.launchMap({page,chapter,marker:'#'+sourceMarker,actions:[
    {action:'tap',target:'@story-mode'},
    {action:'press',target:'@comparison-divider',value:'ArrowLeft'},
    {action:'press',target:'@comparison-divider',value:'ArrowRight'},
    {action:'tap',target:'#'+sourceButton},
  ]},{route:page,chapter});
  return {actions,open};
}
test('the Prague comparison retries only its own failed pair before opening real source credits',async()=>{
  const phone=comparisonPhone();
  assert(await phone.open());
  assert.deepEqual(phone.actions,['Full map','Retry','ArrowLeft','ArrowRight','Map information']);
  const empty=comparisonPhone({credits:false});
  await assert.rejects(empty.open(),/missing source credits/);
  const stuck=comparisonPhone({stuck:true});
  await assert.rejects(stuck.open(),/divider to move/);
  assert.deepEqual(stuck.actions,['Full map','Retry','ArrowLeft']);
});
test('a repeated comparison failure, covered action or real intervention cannot trigger further retries',async()=>{
  for(const [options,message,retried] of [
    [{repeat:true},/both maps after Retry/,true],
    [{slow:true},/timed out/,true],
    [{unrelated:true},/Retry is unavailable/],
    [{disabled:true},/Retry is unavailable/],
    [{covered:true},/Retry is obscured/],
    [{interrupt:true},/interrupted/],
  ]){
    const phone=comparisonPhone(options);
    await assert.rejects(phone.open(),message);
    assert.deepEqual(phone.actions,retried?['Full map','Retry']:['Full map']);
  }
});
test('campus waits for the embedded drawing, legend, completed load and enabled control',async()=>{
  const shown={'[data-testid="indoor-floor"]':0,'[data-testid="indoor-angle"]':0,
    '[data-testid="indoor-legend"]':0,'iframe[data-widget="IndoorDOM"]':0};
  for(const conditions of [{shown:{...shown,'iframe[data-widget="IndoorDOM"]':102000}},
    {shown:{...shown,'[data-testid="indoor-legend"]':102000}},{openingUntil:102000},{disabledUntil:102000}]){
    const phone=startingPhone({shown,...conditions});
    assert(await phone.open('open-unbc',['@indoor-floor']));
    assert.equal(phone.actions.length,1);
    assert(phone.actions[0][1]>=102000);
  }
  const disabled=startingPhone({shown,disabledUntil:Infinity});
  await assert.rejects(disabled.open('open-unbc',['@indoor-angle']),/Waiting for/);
  assert.deepEqual(disabled.actions,[]);
  const stopped=startingPhone({shown,openingUntil:92000,interruptAt:30000});
  await assert.rejects(stopped.open('open-unbc',['@indoor-floor']),/interrupted/);
  assert.deepEqual(stopped.actions,[]);
});
