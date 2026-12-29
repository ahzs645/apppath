// CollectionValueChart.swift uses GestureState to show Exploring only
// while a drag is active. A screenshot after pointerup misses this state.
// This is an independent check, never a permanent destination in a route.
import assert from 'node:assert/strict';

export function chartSample(state){
  const [width,height]=state.device;
  const visible=state.texts.filter(([,x,y,w,i])=>
    i>=state.front&&x>=0&&x+w<=width&&y>0&&y<height-state.keyboard);
  const title=visible.find(([t])=>t==='Collection Value');
  assert(title,'No Collection Value chart');
  const status=visible.find(([t,x,y])=>['Latest','Exploring'].includes(t)&&
    x>width/2&&y>title[2]&&y<title[2]+100);
  assert(status,'No chart status');
  const [label,,y]=status;
  const detail=visible.filter(([,x,py])=>x<width/2&&Math.abs(py-y)<26);
  const value=detail.find(([t])=>/^(?:US)?\$[\d,.]+$/.test(t))?.[0];
  const date=detail.find(([t])=>/^[A-Za-z]{3} \d{1,2}, \d{4}$/.test(t))?.[0];
  assert(value&&date,'Expected a dated value next to '+label);
  const symbol=state.icons.find(([src,x,py,i])=>i>=state.front&&src.startsWith('symbol:')&&
    x>width/2&&x<status[1]&&Math.abs(py-y)<14)?.[0];
  return {label,value,date,y,symbol,missing:[...state.missing]};
}

export async function scrubChart({sample,pointer}){
  const home=await sample('initial','Latest');
  const y=home.y+108;
  assert(y>400&&y<550,'Unexpected chart placement');
  let first,second;
  await pointer.move(323,y);
  await pointer.down();
  try{
    await pointer.move(134,y,{steps:2});
    first=await sample('earlier','Exploring');
    await pointer.move(265,y,{steps:2});
    second=await sample('later','Exploring');
  }finally{
    await pointer.up();
  }
  const after=await sample('released','Latest');
  assert.equal(home.label,'Latest');
  assert.equal(first.label,'Exploring');
  assert.equal(second.label,'Exploring');
  assert.equal(after.label,'Latest');
  for(const reading of [home,first,second,after]){
    const name=reading.label==='Latest'?'clock':'hand.draw';
    assert.equal(reading.symbol,'symbol:'+name);
    assert(!reading.missing.includes(name),'The chart used a missing glyph for '+name);
  }
  assert.deepEqual([home.date,home.value],[after.date,after.value],'The latest reading did not return');
  assert(Date.parse(first.date)<Date.parse(second.date)&&Date.parse(second.date)<Date.parse(home.date),
    'The chart did not select earlier and later dates');
  assert.notEqual(first.value,second.value,'The selected sample values did not move');
}
