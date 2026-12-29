// Test-only instrumentation. A click that scrolls an offscreen tab into
// view can work in the app without being a valid link on the original PNG.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

function measure(node,{tab,reveal,before}){
  const doc=node.ownerDocument,win=doc.defaultView,r=node.getBoundingClientRect();
  if(node.closest('[aria-hidden=true],[hidden],[disabled],[aria-disabled=true],[inert],a[href]')||
     r.width<7||r.height<7||node.matches(':disabled')||
     !node.checkVisibility({opacityProperty:true,visibilityProperty:true}))return null;
  // A freshly opened contents menu can still be scaling into position.
  if(node.closest('.ap-choice-list')?.getAnimations().some(a=>a.playState==='running'||a.pending))return null;
  let {left,right}=r;
  if(tab){
    if(node.dataset.testid!=='story-tab-'+(tab-1))return null;
    // StoryStage centers the selected chapter. Measure the visible part of
    // its neighbour, which can extend well past the edge of the tab strip.
    let strip=node.parentElement;
    while(strip&&!['scroll','auto'].includes(win.getComputedStyle(strip).overflowX))strip=strip.parentElement;
    const bounds=strip?.getBoundingClientRect();
    const start=Math.max(0,bounds?.left??0),end=Math.min(win.innerWidth,bounds?.right??win.innerWidth);
    left=Math.max(left,start);
    right=Math.min(right,end);
    if(right-left<Math.min(44,r.width)){
      // A long title can hide the whole next tab. Scroll only the horizontal
      // chapter rail before the photograph, keeping the current tab in view.
      if(reveal&&strip&&strip.scrollWidth>strip.clientWidth&&r.left>=end-44){
        const current=strip.querySelector('[data-testid="story-tab-'+(tab-2)+'"]')?.getBoundingClientRect();
        const move=r.left-end+Math.min((end-start)/2,r.width+12);
        if(current&&move>0&&current.right-move>start+15)strip.scrollBy({left:move,behavior:'instant'});
      }
      return null;
    }
  }
  const x=Math.floor((left+right)/2),y=Math.floor(r.top+r.height/2);
  if(x<0||y<0||x>=win.innerWidth||y>=win.innerHeight||!node.contains(doc.elementFromPoint(x,y)))return null;
  const box=[Math.floor(left),Math.floor(r.top),Math.ceil(right),Math.ceil(r.bottom)];
  const hit={x,y,box};
  // Playwright positions are relative to the padding box. An explicit
  // position keeps locator.tap() from centering a partially clipped tab.
  if(tab)hit.position={x:x-r.left-node.clientLeft,y:y-r.top-node.clientTop};
  if(before&&JSON.stringify(before)===JSON.stringify(hit)){
    win.chapterTap=null;
    doc.addEventListener('pointerdown',event=>{
      if(event.isTrusted&&event.pointerType==='touch'&&event.composedPath().includes(node)){
        win.chapterTap=[event.clientX,event.clientY];
      }
    },{once:true,capture:true});
  }
  return hit;
}

export function chapterTrace(page,save,report){
  const trace=report.trace={images:{},links:[],skipped:[]};
  let waiting;
  async function arrive(to){
    if(!waiting)return;
    const {from,label,control,hit}=waiting;
    waiting=null;
    const tap=hit&&await page.evaluate(()=>window.chapterTap);
    if(tap){
      const [left,top,right,bottom]=hit.box;
      const {position,...point}=hit;
      const aimed=!position||(Math.abs(tap[0]-hit.x)<=1&&Math.abs(tap[1]-hit.y)<=1);
      if(aimed&&tap[0]>=left&&tap[0]<=right&&tap[1]>=top&&tap[1]<=bottom){
        trace.links.push({from,to,control,label,...point,tap});
        return;
      }
    }
    trace.skipped.push({from,to,reason:hit?'Tap outside the recorded control':'Control not fully reachable'});
  }
  async function capture(key,button,control,label){
    await arrive(key);
    assert(!trace.images[key]&&await button.count()===1,'Expected one target for '+key);
    const tab=Number(/^tab-(\d+)$/.exec(control)?.[1])||0;
    // Retry only the photograph. A link still needs two identical, visible
    // measurements bracketing that exact image and a subsequent real touch.
    for(let attempt=0;attempt<4;attempt++){
      if(attempt)await page.waitForTimeout(160);
      const before=await button.evaluate(measure,{tab,reveal:attempt===0});
      if(!before&&attempt<3)continue;
      const image=await save(key);
      const after=await button.evaluate(measure,{tab,before});
      const hit=before&&JSON.stringify(before)===JSON.stringify(after)?after:null;
      if(!hit&&attempt<3)continue;
      trace.images[key]=createHash('sha256').update(image).digest('hex');
      waiting={from:key,label,control,hit};
      return hit?.position?{position:hit.position}:undefined;
    }
  }
  return {arrive,capture};
}
