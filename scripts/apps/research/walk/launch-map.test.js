import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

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
