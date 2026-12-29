import test from 'node:test';
import assert from 'node:assert/strict';
import {launchSwift} from './launch-swift.js';

// Drive a first paint well beyond the old 45 s startup budget without
// delaying the test or making any real browser requests.
async function start({readyAt=80000,end,stopAt=Infinity}={}){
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
  const host={device:{width:402,height:874},canvas:{isConnected:true},list:{get ops(){
    return now>=readyAt?[{lines:[{s:'Dashboard'},{s:'Overview'}]}]:[];
  }}};
  try{
    provide('window',{addEventListener(type,fn){if(type==='touchstart')cancel=fn}});
    provide('performance',{now:()=>now});
    provide('requestAnimationFrame',next);
    provide('setTimeout',next);
    return await launchSwift(host,{actions:[],expected:[end||'Dashboard'],absent:[],keyboard:false},()=>{});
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
