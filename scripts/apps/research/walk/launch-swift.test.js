import test from 'node:test';
import assert from 'node:assert/strict';
import {launchSwift,swiftLabels} from './launch-swift.js';

// Drive a first paint well beyond the old 45 s startup budget without
// delaying the test or making any real browser requests.
const line=(s,x=30,y=50)=>({op:'text',x:x-10,y:y+5,lines:[{s,x:0,y:0,w:20}]});
async function start({readyAt=80000,end,stopAt=Infinity,id='',actions=[],expected=[end||'Dashboard'],
    absent=[],screen=()=>[],taps=[],stall=0,keyboard=()=>0}={}){
  const previous=new Map();
  const provide=(key,value)=>{
    previous.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
    Object.defineProperty(globalThis,key,{configurable:true,value});
  };
  let now=0;
  const next=callback=>{
    now+=5000;
    if(now>=stopAt)cancel?.({isTrusted:true});
    callback();
  };
  let cancel;
  const device=id.startsWith('release-')?{width:440,height:956}:{width:402,height:874};
  const canvas={isConnected:true,getBoundingClientRect:()=>({...device,left:0,top:0}),dispatchEvent(event){
    if(event.type!=='pointerup')return;
    taps.push([event.clientX,event.clientY]);
    if(taps.length===actions.length-1)now+=stall;
  }};
  const host={device,canvas,keyboard:{shownHeight:()=>keyboard(taps.length)},list:{get ops(){
    if(now<readyAt)return [];
    return taps.length?screen(taps.length):[line('Dashboard'),line('Overview')];
  }}};
  try{
    provide('window',{location:{hash:'#apppath='+id},addEventListener(type,fn){if(type==='touchstart')cancel=fn}});
    provide('document',{querySelectorAll:()=>[]});
    provide('PointerEvent',class {constructor(type,init){this.type=type;Object.assign(this,init)}});
    provide('performance',{now:()=>now});
    provide('requestAnimationFrame',next);
    provide('setTimeout',next);
    return await launchSwift(host,{actions,expected,absent,keyboard:false},()=>{});
  }finally{
    for(const [key,old] of previous){
      if(old)Object.defineProperty(globalThis,key,old);
      else delete globalThis[key];
    }
  }
}
test('a late Dashboard can paint and settle before starting the walk',async()=>{
  assert.equal(await start(),true);
});
test('a missing Dashboard and wrong destination still fail',async()=>{
  await assert.rejects(start({readyAt:Infinity}),/Expected view/);
  await assert.rejects(start({end:'Another page'}),/Expected view/);
});
test('a touch during a cold launch hands control back to the user',async()=>{
  await assert.rejects(start({stopAt:35000}),/Continuing manually/);
});

function binder(id,rows=[line('River',78,517)],count='0 cards'){
  const expected=['No cards in this binder yet','Add Your First Card'];
  return {id,readyAt:0,taps:[],expected,
    actions:[{kind:'tap',x:5,y:5},{kind:'tap',label:'Create',x:379,y:105},
      {kind:'tap',label:'River',x:78,y:705,titles:['Binders']}],
    screen:n=>n===1?[line('Create',379,105)]:n===2?
      [line('Binders'),line('Search binders'),line(count),...rows]:expected.map(t=>line(t))};
}
test('both new-binder routes follow the visible River label when Last Opened reorders it',async()=>{
  for(const id of ['release-binder-empty','release-binder-first-card']){
    const route=binder(id);
    assert.equal(await start(route),true);
    assert.deepEqual(route.taps.at(-1),[78,517]);
  }
});
test('a moved binder is never tapped outside its list, with ambiguous labels or in an unrelated walk',async()=>{
  const id='release-binder-empty';
  for(const route of [binder('release-binder-created'),binder(id,[line('River',78,517),line('River',78,705)]),
    binder(id,[line('River',125,517)]),binder(id,[line('River',78,215)]),binder(id,undefined,'7 cards'),
    binder(id,[line('Create'),line('River',78,517)])]){
    await assert.rejects(start(route),/Expected view/);
    assert.equal(route.taps.length,2);
  }
});

function favorites({id='release-binder-middle',x=123,y=517,extra=[],tab=144,trade=true,keyboard}={}){
  const controls=[line('Binders'),line('Search binders'),line('Last Opened'),line('Unsorted Library')];
  if(trade)controls.push(line('Trade Binder',109,y===517?705:517));
  return {id,readyAt:0,taps:[],expected:['Done','Select','Edit'],keyboard,
    actions:[{kind:'tap',x:tab,y:904,titles:['Dashboard']},
      {kind:'tap',label:'Favorites Binder',x:123,y:705,titles:['Binders']}],
    screen:n=>n===1?[...controls,line('Favorites Binder',x,y),...extra]:
      [line('Done'),line('Select'),line('Edit')]};
}

test('release copy routes follow Favorites in either observed Last Opened position',async()=>{
  for(const id of ['release-binder-middle','release-binder-copies'])for(const y of [517,705]){
    const route=favorites({id,y});
    assert.equal(await start(route),true);
    assert.deepEqual(route.taps,[[144,904],[123,y]]);
  }
});

test('a filtered, ambiguous or unrelated binder list cannot redirect a tap',async()=>{
  for(const options of [
    {trade:false},{tab:221},{x:222},{y:399},{extra:[line('Cancel')]},
    {keyboard:n=>n===1?300:0},{extra:[line('Favorites Binder',123,705)]},
    {id:'release-card-print-row'},{id:'project-binder-copies'},
  ]){
    const route=favorites(options);
    await assert.rejects(start(route),/Expected view/);
    assert.equal(route.taps.length,1);
  }
});

test('only the recovery list accepts an empty state or a genuine Latest row',async()=>{
  const id='project-recovery',expected=['Recovery Points','No Recovery Points'];
  const check=(text,key=id)=>swiftLabels(key,text,expected,[]);
  for(const row of ['Latest','No Recovery Points']){
    const text=['Recovery Points',row];
    assert.deepEqual(check(text),{missing:[],unexpected:[],recovery:row});
    assert.equal(await start({id,readyAt:0,expected,actions:[{kind:'tap',x:5,y:5}],
      screen:()=>text.map(t=>line(t))}),true);
  }
  assert.deepEqual(expected,['Recovery Points','No Recovery Points']);
  assert.deepEqual(check(['Recovery Points','Latest'],'project-recovery-detail').missing,['No Recovery Points']);
  for(const text of [['Recovery Points'],['Latest'],[...expected,'Latest'],
      ['Recovery Points','Latest','Recovery Point','TCGer JSON snapshot']]){
    const {missing,unexpected}=check(text);
    assert(missing.length||unexpected.length);
  }
});

function picker(id,stall=120000){
  const sale=id==='release-card-sale';
  const last=sale?{kind:'tap',label:'Sold',x:403,y:540}:{kind:'tap',label:'Printing',x:96,y:324};
  const expected=sale?['Mark as Sold','Platform','Remove card from binder','Cancel']:['Quick Scan','Exact Printing'];
  const actions=[...Array(sale?3:5).fill({kind:'tap',x:10,y:10}),last];
  return {id,readyAt:0,taps:[],expected,absent:sale?[]:['Card Recognition'],actions,stall,
    screen:n=>n===actions.length?expected.map(t=>line(t)):[line(last.label,last.x,last.y)]};
}
test('a slow preceding transition reserves time only for the final sale or printing control',async()=>{
  for(const id of ['release-card-sale','project-scanner-printing']){
    const route=picker(id);
    assert.equal(await start(route),true);
    assert.equal(route.taps.length,route.actions.length);
    await assert.rejects(start({...picker(id),id:'project-card-printings'}),/Timed out on step/);
    await assert.rejects(start(picker(id,380000)),/Timed out on step/);
    await assert.rejects(start({...picker(id),stopAt:130000}),/Continuing manually/);
  }
});
test('opening the scanner defaults alone never verifies the printing picker',async()=>{
  const route=picker('project-scanner-printing');
  route.screen=()=>[line('Printing',96,324),line('Quick Scan'),line('Card Recognition')];
  await assert.rejects(start(route),/Expected view/);
});
