import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {chapterTrace} from './chapter-trace.js';

// Geometry of a 402 pt reader. Model the scroll rail and menu animation
// independently from the tap listener, without recording any real links.
function reader({tab=0,left=60,width=224,top=201,blocked=false,covered=false,
                 animated=false,scrollable=true,shift=()=>0}={}){
  let listener,photos=0,pauses=0;
  const report={},moves=[];
  const win={innerWidth:402,innerHeight:874,getComputedStyle:()=>({overflowX:'auto'})};
  const strip={
    scrollWidth:scrollable?1400:402,clientWidth:402,
    getBoundingClientRect:()=>({left:0,right:402}),
    querySelector(selector){
      assert.equal(selector,'[data-testid="story-tab-'+(tab-2)+'"]');
      return {getBoundingClientRect:()=>({right:left-22})};
    },
    scrollBy({left:dx,behavior}){
      assert.equal(behavior,'instant');
      assert.equal(photos,0);
      moves.push(dx);
      left-=dx;
    }
  };
  const menu={getAnimations:()=>animated&&!pauses?[{playState:'running'}]:[]};
  const node={
    dataset:{testid:tab?'story-tab-'+(tab-1):undefined},clientLeft:0,clientTop:0,parentElement:tab?strip:null,
    getBoundingClientRect:()=>({left,top,width,height:44,right:left+width,bottom:top+44}),
    closest:s=>s==='.ap-choice-list'?tab?null:menu:blocked?node:null,
    checkVisibility:()=>true,matches:()=>false,contains:el=>el===node,
    ownerDocument:{defaultView:win,
      elementFromPoint:(x,y)=>!covered&&x>=left&&x<left+width&&y>=top&&y<top+44?node:null,
      addEventListener(type,fn,options){
        assert.equal(type,'pointerdown');
        assert(options.once&&options.capture&&!listener);
        listener=fn;
      }}
  };
  const button={count:async()=>1,evaluate:async(fn,arg)=>fn(node,arg)};
  const page={waitForTimeout:async()=>{pauses++},evaluate:async()=>win.chapterTap};
  const save=async()=>{
    top+=shift(++photos);
    return Buffer.from('photo '+photos);
  };
  const trace=chapterTrace(page,save,report);
  const capture=()=>tab
    ?trace.capture('chapter-'+(tab-1),button,'tab-'+tab,'Chapter '+tab)
    :trace.capture('contents-3',button,'row-1','Chapter 1');
  async function arrive(options,event={}){
    const point=options?.position??{x:width/2,y:22};
    listener?.({clientX:left+point.x,clientY:top+point.y,composedPath:()=>[node],
      isTrusted:true,pointerType:'touch',...event});
    await trace.arrive('chapter-'+(tab||1));
  }
  return {capture,arrive,trace:report.trace,moves,photos:()=>photos};
}

test('partly visible Prague labels use their photographed area without scrolling',async()=>{
  for(const [tab,left,width] of [[3,314,383],[5,304,188],[6,322,221],[7,336,85]]){
    const r=reader({tab,left,width,top:107});
    const options=await r.capture();
    assert.deepEqual(r.moves,[]);
    assert.deepEqual(options,{position:{x:Math.floor((402-left)/2),y:22}});
    await r.arrive(options);
    const [link]=r.trace.links;
    assert.deepEqual(link.box,[left,107,402,151]);
    assert.deepEqual(link.tap,[link.x,link.y]);
    assert.equal(link.to,'chapter-'+tab);
  }
});

test('a long active title can reveal the next tab on the rail before capture',async()=>{
  const r=reader({tab:4,left:423,width:157,top:107});
  const options=await r.capture();
  assert.deepEqual(r.moves,[190]);
  assert.equal(r.photos(),1);
  await r.arrive(options);
  assert.deepEqual(r.trace.links[0].box,[233,107,390,151]);
});

test('an animating contents sheet needs a stable photo and a single touch on the row',async()=>{
  const r=reader({animated:true,shift:n=>n===1?3:0});
  await r.arrive(await r.capture());
  assert.equal(r.photos(),2);
  assert.equal(r.trace.images['contents-3'],createHash('sha256').update('photo 2').digest('hex'));
  assert.deepEqual(r.trace.links[0].tap,[172,226]);
});

test('a clipped, covered, disabled or moving control cannot produce evidence',async()=>{
  for(const state of [{scrollable:false},{covered:true},{blocked:true},{shift:()=>2}]){
    const r=reader({tab:4,top:107,left:state.scrollable===false?423:180,width:157,...state});
    await r.arrive(await r.capture());
    assert.deepEqual(r.trace.links,[]);
    assert.equal(r.trace.skipped.length,1);
    assert(r.photos()>=1&&r.photos()<=4);
  }
});

test('a moved touch, another target, mouse or untrusted event cannot certify a tab',async()=>{
  for(const event of [{clientX:327},{composedPath:()=>[]},{pointerType:'mouse'},{isTrusted:false}]){
    const r=reader({tab:3,left:314,width:383,top:107});
    await r.arrive(await r.capture(),event);
    assert.deepEqual(r.trace.links,[]);
    assert.equal(r.trace.skipped.length,1);
  }
});
