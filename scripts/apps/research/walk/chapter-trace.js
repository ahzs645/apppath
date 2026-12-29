// Test-only instrumentation. A click that scrolls an offscreen tab into
// view can work in the app without being a valid link on the original PNG.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

function measure(node,watch){
  const doc=node.ownerDocument,win=doc.defaultView,r=node.getBoundingClientRect();
  const x=Math.floor(r.left+r.width/2),y=Math.floor(r.top+r.height/2);
  if(node.closest('[aria-hidden=true],[hidden],[disabled],[aria-disabled=true],[inert],a[href]')||
     r.width<7||r.height<7||x<0||y<0||x>=win.innerWidth||y>=win.innerHeight||
     !node.contains(doc.elementFromPoint(x,y))||
     !node.checkVisibility({opacityProperty:true,visibilityProperty:true}))return null;
  const box=[Math.floor(r.left),Math.floor(r.top),Math.ceil(r.right),Math.ceil(r.bottom)];
  if(watch){
    win.chapterTap=null;
    doc.addEventListener('pointerdown',event=>{
      if(event.isTrusted&&event.pointerType==='touch'&&event.composedPath().includes(node)){
        win.chapterTap=[event.clientX,event.clientY];
      }
    },{once:true,capture:true});
  }
  return {x,y,box};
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
      if(tap[0]>=left&&tap[0]<=right&&tap[1]>=top&&tap[1]<=bottom){
        trace.links.push({from,to,control,label,...hit,tap});
        return;
      }
    }
    trace.skipped.push({from,to,reason:hit?'Tap outside the recorded control':'Control not fully reachable'});
  }
  async function capture(key,button,control,label){
    await arrive(key);
    assert(!trace.images[key]&&await button.count()===1,'Expected one target for '+key);
    const before=await button.evaluate(measure,false);
    const image=await save(key);
    const hit=await button.evaluate(measure,true);
    trace.images[key]=createHash('sha256').update(image).digest('hex');
    waiting={from:key,label,control,hit:JSON.stringify(before)===JSON.stringify(hit)?hit:null};
  }
  return {arrive,capture};
}
