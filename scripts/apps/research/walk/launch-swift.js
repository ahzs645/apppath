// Compiled into the private Swift preview. Only use captured, local actions
// selected by a complete screen id. The parent cannot send action payloads.
// Send the same events as the phone. Preserve native focus, stack and back.
import {sheetFrame} from './tcger-sheet.js';
import {dragTouch} from './tcger-gestures.js';
import money from './tcger-prices.cjs';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const read=host=>{
  const ops=host.renderer?._backdropList?.ops||host.list?.ops||[];
  const text=ops.flatMap(o=>o.lines?.map(l=>l.s)||[]);
  return {ops,text,keyboard:Math.round(host.keyboard?.shownHeight()||0)>0};
};
const point=(host,x,y)=>{
  const rect=host.canvas.getBoundingClientRect();
  return {clientX:rect.left+rect.width*x/host.device.width,clientY:rect.top+rect.height*y/host.device.height};
};
function pointer(host,phase,x,y,id=811){
  const init={...point(host,x,y),pointerId:id,pointerType:'touch',isPrimary:true,button:0,
    cancelable:true,bubbles:true,buttons:phase==='down'||phase==='move'?1:0};
  host.canvas.dispatchEvent(new PointerEvent('pointer'+phase,init));
}
function locate(state,a){
  if(a.label){
    const lines=state.ops.flatMap(op=>op.lines?.filter(l=>l.s===a.label)
       .map(l=>[Math.round(op.x+l.x),Math.round(op.y+l.y),Math.round(l.w)])||[]);
    const candidates=lines.map(([x,y,w])=>[Math.round(x+w/2+(a.offsetX||0)),y+(a.offsetY??-5)]);
    return candidates.find(([x,y])=>Math.abs(x-a.x)<=10&&Math.abs(y-a.y)<=10);
  }
  if(a.icon){
    const op=state.ops.find(o=>o.op==='image'&&o.src?.split('@')[0]==='symbol:'+a.icon&&
      Math.abs(o.x+o.w/2-a.x)<10&&Math.abs(o.y+o.h/2-a.y)<10);
    return op&&[op.x+op.w/2,op.y+op.h/2];
  }
  return [a.x,a.y];
}
function tap(host,x,y){
  const {clientX,clientY}=point(host,x,y);
  for(const el of document.querySelectorAll('input.sc-input,textarea.sc-input')){
    const rect=el.getBoundingClientRect();
    if(rect.left<=clientX&&rect.right>=clientX&&rect.top<=clientY&&rect.bottom>=clientY&&
       !el.disabled&&getComputedStyle(el).pointerEvents!=='none'){
      el.focus({preventScroll:true});
      el.setSelectionRange(el.value.length,el.value.length);
      return;
    }
  }
  pointer(host,'down',x,y);
  pointer(host,'up',x,y);
}
function type(step){
  const el=document.activeElement;
  if(step.kind==='input'){
    if(!el?.matches('input.sc-input,textarea.sc-input')||el.disabled||el.readOnly||el.type==='password')
      throw Error('The example field is unavailable.');
    el.setRangeText(step.value,el.selectionStart??el.value.length,el.selectionEnd??el.value.length,'end');
    el.dispatchEvent(new Event('input',{bubbles:true}));
    return;
  }
  if(step.name==='Control+a'){
    if(!el?.matches('input.sc-input,textarea.sc-input'))throw Error('No selected field.');
    el.select();
    return;
  }
  for(const kind of ['keydown','keyup']){
    el.dispatchEvent(new KeyboardEvent(kind,{key:step.name,code:step.name,bubbles:true,cancelable:true}));
  }
}

const editable=()=>{
  const el=document.activeElement;
  return el?.matches('input.sc-input,textarea.sc-input')&&!el.disabled&&!el.readOnly&&el.type!=='password';
};

async function follow(host,recipe,progress,signal){
  // A nested binder can need more than a dozen painted transitions.
  // Limit both the whole walk and the wait for an individual control.
  // A missing label should fail quickly even on the longest route.
  const total=recipe.actions.length;
  const opened=performance.now();
  // A cold Dashboard can still be laying out its first frame. Keep that
  // wait separate from the budget for following an observed user path.
  let deadline=opened+130000;
  let index=0;
  const check=()=>{
    if(signal.aborted)throw Error('Continuing manually.');
    if(!host.canvas?.isConnected)throw Error('Phone closed.');
    if(performance.now()>deadline)throw Error('Timed out on step '+index+' of '+total+'.');
  };
  const until=async (test,ms=35000)=>{
    const start=performance.now();
    let previous,reads=0;
    // Recheck the first match after its next paint even if the frame
    // arrived near the timeout. Never accept a changing presentation.
    while(++reads<=3||performance.now()-start<ms||previous&&performance.now()-start<ms+10000){
      check();
      const state=read(host);
      const result=test(state);
      if(result){
        // A navigation stack can publish text while the entire presenting
        // layer is still translated below the visible screen.
        const sheet=sheetFrame({ops:state.ops,width:host.device.width,height:host.device.height});
        if(!sheet||sheet.settled){
          // During a push the incoming page's untransformed coordinates
          // already look correct. Wait for the next painted frame at a
          // stable position before dispatching the gesture.
          const matrices=state.ops.filter(o=>o.op==='transform').map(o=>o.m);
          const signature=JSON.stringify([result,state.keyboard,matrices]);
          if(signature===previous)return result;
          previous=signature;
          await frame();
          continue;
        }
      }
      previous=undefined;
      await delay(66);
    }
    throw Error('Expected view has not appeared at step '+index+' of '+recipe.actions.length+'.');
  };
  await until(s=>s.text.includes('Dashboard')&&s.text.includes('Overview'),115000);
  deadline=Math.min(opened+380000,performance.now()+105000+total*15000);
  await frame();
  for(const a of recipe.actions){
    progress(++index,recipe.actions.length);
    const target=await until(s=>{
      if(a.titles&&!a.titles.some(label=>s.text.includes(label)))return false;
      if(a.kind==='input'||(a.kind==='key'&&a.name==='Control+a'))return editable();
      return a.kind==='tap'?locate(s,a):true;
    });
    check();
    switch(a.kind){
      case 'tap':
        if(a.hold===750){
          pointer(host,'down',...target);
          try{
            await delay(750);
            await frame();
            check();
            pointer(host,'up',...target);
          }catch(error){
            pointer(host,'cancel',...target);
            throw error;
          }
        }else tap(host,...target);
        break;
      case 'drag':await dragTouch(a,host);break;
      case 'scroll':
        host.canvas.dispatchEvent(new WheelEvent('wheel',{...point(host,a.x,a.y),
          bubbles:true,cancelable:true,deltaMode:0,deltaY:a.dy*(host.zoom||1)}));
        break;
      case 'input':
      case 'key':type(a);break;
      default:throw Error('Unknown launch operation');
    }
    await frame();
    if(a.kind==='scroll'||a.kind==='drag'||a.kind==='tap')await frame();
    await delay(a.kind==='drag'?925:a.kind==='input'?185:a.kind==='scroll'?580:
      a.kind==='key'?(a.name==='Control+a'?50:360):a.ms>800?Math.min(1450,a.ms):425);
  }
  await until(s=>recipe.expected.every(t=>money.shown(s.text,t,recipe.aliases))
    &&recipe.absent.every(t=>!money.shown(s.text,t,recipe.aliases))&&s.keyboard===recipe.keyboard);
  await frame();
  return true;
}

export async function launchSwift(host,recipe,progress){
  const input=new AbortController();
  const cancel=event=>{if(event.isTrusted)input.abort()};
  for(const key of ['pointerdown','keydown','touchstart','wheel','pagehide']){
    window.addEventListener(key,cancel,{passive:true,capture:true,signal:input.signal});
  }
  try{return await follow(host,recipe,progress,input.signal)}
  finally{input.abort()}
}
