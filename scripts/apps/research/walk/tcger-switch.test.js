import test from 'node:test';
import assert from 'node:assert/strict';
import {visibleSwitch,setSwitch} from './tcger-switch.js';

const frame=(offset=2,width=37)=>({
  texts:[['Show Pricing',32,575,100,4]],front:1,device:[402,874],
  decorations:[['black'],[[309,525,63,28]],[[311,527,37,24]],[[309,562,63,28]],
    [[309+offset,564,width,24]]],
});
const label='Show Pricing';
test('tracks the switch in the right row with no color assumptions',()=>{
  assert.deepEqual(visibleSwitch(frame(),label),{x:341,y:576,on:false});
  assert.equal(visibleSwitch(frame(24),label).on,true);
  for(const s of [frame(14),frame(2,45),{...frame(),front:5}])
    assert.equal(visibleSwitch(s,label),undefined);
});
test('waits for switch movement and never double taps',async()=>{
  const history=[frame(),frame(9),frame(24)];
  const taps=[];
  const io={tap:(...args)=>taps.push(args),wait:async()=>{},stats:async()=>history.shift()||frame(24)};
  await setSwitch(io,label,true);
  await assert.rejects(setSwitch(io,label,true),/Unexpected initial/);
  assert.deepEqual(taps,[[341,576,850]]);
});
