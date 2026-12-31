// Preview keyboard for desktop browsers. The input retains its real
// selection and focus. Phones keep their native keyboard and IME.
import {dismissOnEscape} from './escape.js';
import {beginEntrance,profiles,slideOut} from './motion.js';
const paths={
 shift:'<path d="M1.8 12.8q-1.2-.1-.3-1.3l9.6-9.2q.9-.8 1.8 0l9.6 9.2q.9 1.2-.3 1.3H17v6.7q0 1.3-1.2 1.3H8.2Q7 20.8 7 19.5v-6.7Z"/>',
 delete:'<path d="M1 12 7.5 4H20q3 0 3 3v10q0 3-3 3H7.5Z"/><path d="m11 9 6 6m0-6-6 6"/>',
 return:'<path d="M14 4.5h3.7q3.1 0 3.1 3v3.3q0 3-3.1 3H3.4m5.5-5.3-5.5 5.3 5.5 5.4"/>',
 search:'<circle cx="10.5" cy="10.5" r="7"/><path d="m15.7 15.7 5.3 5.3"/>',
 emoji:'<circle cx="12" cy="12" r="10.5"/><path d="M5.5 13q6.5 2 13 0-.6 5.3-6.5 5.3T5.5 13Z"/><path d="M8.2 8.5v1.2m7.6-1.2v1.2" stroke-width="2.2"/>',
 dictation:'<rect x="9" y="1.5" width="6" height="13" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-3 0h6"/>',
};
const layouts = {
  abc:['qwertyuiop','asdfghjkl','zxcvbnm'],
  num:['1234567890','-/:;()$&@"',".,?!'"],
  signs:['[]{}#%^*+=','_\\|~<>€£¥•',".,?!'"],
  emoji:['😀😂🥰😊😅🥹🤔😍🥳👏','👍👌🙌🔥✨🌈🎉🍞🌙','🍏🍐🍋🍇🍓🍑🥛'],
};
const mobile = () => /Android|iPhone|iPad|iPod|Mobile/.test(navigator.userAgent)
 || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
const isText = e=>e?.matches?.('input:not([type]),input:is([type=text],[type=search],[type=url],[type=email],[type=tel]),textarea')
  && !e.disabled && !e.readOnly && !e.closest('[inert]')
  && (e.inputMode!=='none' || document.documentElement.dataset.device==='sample');
// Make swipes and Delete respect combined accents, emoji and flags even
// though selectionStart and setRangeText use UTF-16 offsets.
const clusters=typeof Intl.Segmenter==='function'?new Intl.Segmenter():null;
function moveOffset(value,index,delta) {
  const segments=clusters?.segment(value);
  if(segments){
    for(let i=0;i>delta&&index>0;--i)index=segments.containing(index-1).index;
    for(let i=0;i<delta&&index<value.length;++i){
      const slice=segments.containing(index);
      index=slice.index+slice.segment.length;
    }
    return index;
  }
  const points=Array.from(value);
  const offset=Array.from(value.slice(0,index)).length;
  return points.slice(0,Math.max(0,offset+delta)).join('').length;
}
const variants={
  a:'áàâäãåæā',c:'çćč',e:'éèêëēėę',i:'íìîïī',n:'ñń',o:'óòôöõøœō',s:'śšß',
  u:'úùûüū',y:'ýÿ',z:'žźż', '-':'–—',"'":'’‘', '"':'“”', '.':'…', '$':'€£¥₩₹',
};
function button(text,label,icon) {
  const key=document.createElement('button');
  key.type='button';
  key.tabIndex=-1;
  key.dataset.key=label||text;
  key.setAttribute('aria-label',label||text);
  if(icon)key.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24">'+paths[icon]+'</svg>';
  else key.textContent=text;
  return key;
}

export function attachKeyboard(forced=false) {
  if(!forced && mobile())return;
  let owner,shift=0,mode='abc',previous='',focusTimer,deleteTimer,deleteRepeat,drag,lastShift=-Infinity,requested;
  const panel=document.createElement('div');
  let stopExit, stopEntry;
  panel.className='ap-keyboard';
  panel.hidden=true;
  panel.setAttribute('role','group');
  panel.setAttribute('aria-label','Onscreen keyboard');
  panel.setAttribute('translate','no');
  const suggestion=button('','Insert suggestion');
  const bar=document.createElement('div');
  bar.className='ap-suggestions';
  bar.append(suggestion);
  const keys=document.createElement('div');
  const foot=document.createElement('div');
  foot.className='ap-key-foot';
  const emoji=button('','Emoji','emoji');
  const mic=button('','Dictation needs a device','dictation');
  mic.disabled=true;
  foot.append(emoji,mic);
  const cap=document.createElement('span');
  cap.className='ap-key-preview';
  cap.hidden=true;
  cap.dataset.iosMaterial='regular';
  cap.setAttribute('aria-hidden','true');
  panel.append(bar,keys,foot,cap);
  document.body.append(panel);
  // iOS starts a sentence, or each word, with a capital, unless the field says
  // otherwise. PGMaps' fields carry their setting. Swift's do not, so they stay small.
  function capital(){
    const input=owner;
    const wanted=input?.getAttribute('autocapitalize');
    if(!wanted || ['none','off'].includes(wanted) || input.selectionStart==null)return false;
    if(wanted==='characters')return true;
    const before=input.value.slice(0,input.selectionStart);
    return !before || (wanted==='words'?/\s$/:/[.!?]\s+$|\n$/).test(before);
  }
  function settle(){
    if(shift!==2 && mode==='abc' && shift!==Number(capital())){shift=Number(!shift);build();}
  }
  // A field that searches has a magnifier in place of the arrow. It waits for a word.
  const searches=()=>owner?.enterKeyHint==='search' || owner?.type==='search';
  function update(){
    const go=keys.querySelector('[data-key=Return]');
    if(go)go.disabled=searches() && !owner?.value;
    const typed=owner?.value?.slice(0,owner.selectionStart??undefined).trim().split(/\s+/u).at(-1);
    const word=typed||previous;
    suggestion.textContent=word?'“'+word+'”':'';
    suggestion.disabled=!word;
    suggestion.dataset.word=word||'';
  }
  function build(){
    keys.replaceChildren();
    layouts[mode].forEach((letters,index)=>{
      const row=document.createElement('div');
      row.className='ap-key-row ap-key-row'+index;
      const group=document.createElement('div');
      for(const key of [...letters])group.append(button(shift?key.toUpperCase():key));
      if(index===2) {
        const left=mode==='abc'?button('','Shift','shift'):button(mode==='num'?'#+=':'123','Change layout');
        if(mode==='abc') {
          left.setAttribute('aria-pressed',String(!!shift));
          left.dataset.locked=String(shift===2);
        }
        row.append(left,group,button('','Delete','delete'));
      } else row.append(group);
      keys.append(row);
    });
    const bottom=document.createElement('div');
    bottom.className='ap-key-row ap-key-row3';
    bottom.append(button(mode==='abc'?'123':'ABC','Numbers or letters'),button('','Space'),button('','Return',searches()?'search':'return'));
    if(searches()) {
      bottom.lastChild.dataset.search='true';
      bottom.lastChild.setAttribute('aria-label','Search');
      bottom.lastChild.disabled=!owner.value;
    }
    keys.append(bottom);
    emoji.setAttribute('aria-pressed',String(mode==='emoji'));
    panel.dataset.mode=mode;
  }
  function endRepeat() {
    clearTimeout(deleteTimer);
    clearInterval(deleteRepeat);
  }
  const character='.ap-key-row > div > button';
  function hidePreview(){
    clearTimeout(drag?.hold);
    if(drag?.button)delete drag.button.dataset.highlight;
    cap.hidden=true;
    cap.replaceChildren();
  }
  function preview(button,options=false){
    if(!drag||(!options&&button===drag.button))return;
    hidePreview();
    drag.button=button;
    drag.value=button?.dataset.key;
    if(!button)return;
    button.dataset.highlight='true';
    const key=button.dataset.key;
    const lower=key.toLowerCase();
    const extra=variants[lower];
    const box=button.getBoundingClientRect();
    const bounds=panel.getBoundingClientRect();
    const choices=[key];
    if(options){
      for(const c of extra)choices.push(lower===key?c:c.toUpperCase());
      if(box.left>bounds.left+bounds.width/2)choices.reverse();
    }
    for(const letter of choices){
      const item=document.createElement('span');
      item.textContent=letter;
      item.dataset.selected=String(letter===key);
      cap.append(item);
    }
    cap.dataset.alternates=String(options);
    cap.hidden=false;
    const centre=box.left-bounds.left+box.width/2;
    const left=centre-(choices.indexOf(key)+.5)*cap.offsetWidth/choices.length;
    cap.style.left=Math.max(3,Math.min(bounds.width-cap.offsetWidth-3,left))+'px';
    cap.style.top=box.top-bounds.top-cap.offsetHeight-3+'px';
    if(!options&&extra)drag.hold=setTimeout(()=>{
      if(!drag||drag.button!==button)return;
      drag.options=true;
      preview(button,true);
    },460);
  }
  function trackLetter(event){
    const {clientX:x,clientY:y}=event;
    if(!drag.options){
      const button=document.elementFromPoint(x,y)?.closest(character);
      preview(button && keys.contains(button)?button:null);
      return;
    }
    const rect=cap.getBoundingClientRect();
    const outside=x<rect.left-18||x>rect.right+18||y<rect.top-40||y>drag.y+44;
    const index=Math.max(0,Math.min(cap.children.length-1,Math.floor((x-rect.left)*cap.children.length/rect.width)));
    const item=outside?null:cap.children[index];
    // Keep the original key when the strip was clamped to the edge.
    const choice=!outside&&Math.hypot(x-drag.x,y-drag.y)<7
      ?[...cap.children].find(el=>el.textContent===drag.key):item;
    for(const el of cap.children)el.dataset.selected=String(el===choice);
    drag.value=choice?.textContent;
  }
  function cancel(){
    endRepeat();
    hidePreview();
    drag=null;
  }
  function dismiss(){
    cancel();
    if(!owner && (panel.hidden || panel.inert))return;
    owner=null;
    panel.inert=true;
    panel.dataset.closing='true';
    const hidden=()=>{
      stopEntry?.();
      stopEntry=undefined;
      panel.hidden=true;
      delete panel.dataset.closing;
      panel.inert=false;
      const stop=stopExit;
      stopExit=undefined;
      stop?.();
    };
    stopExit=slideOut(panel,'keyboard',hidden);
    previous='';
    suggestion.textContent='';
    suggestion.dataset.word='';
    document.documentElement.style.removeProperty('--ap-keyboard');
    delete document.documentElement.dataset.typing;
  }
  function measure(){
    if(!owner)return;
    // Use the layout height. While the keyboard is translating, WebKit
    // can report 328.500061 instead of 328.5 from getBoundingClientRect().
    // That tiny change restarts the sheet transition behind the keyboard.
    const height=parseFloat(getComputedStyle(panel).height);
    if(!Number.isFinite(height))return;
    document.documentElement.style.setProperty('--ap-keyboard',height+'px');
    const box=owner.getBoundingClientRect();
    if(box.bottom>innerHeight-height-10 && box.height>0)
      owner.scrollIntoView({block:'center',behavior:'instant'});
  }
  function show(input, initial='') {
    if(!isText(input)||(!forced && innerHeight<560))return;
    if(stopExit) {
      // Read the visible edge before cancelling the outgoing animation.
      // The sheet's reversing CSS transition scales its time by distance.
      const {bottom,height}=panel.getBoundingClientRect();
      const offset=Math.max(0,Math.min(height,bottom-innerHeight));
      stopEntry?.();
      stopExit();
      stopExit=undefined;
      panel.inert=false;
      delete panel.dataset.closing;
      if(offset>0){
        panel.style.setProperty('--ap-key-offset',offset+'px');
        panel.style.setProperty('--ap-key-return',profiles.keyboard.duration*offset/height+'ms');
        stopEntry=beginEntrance(panel,'ap-key-return');
      }
    }
    // The Swift field is created after startup. Set the field itself
    // before typing so desktop dictionaries leave partial names alone.
    if(document.documentElement.dataset.device==='tcger'&&input.tagName==='INPUT')
      input.spellcheck=false;
    owner=input;
    mode=['numeric','decimal','tel'].includes(input.inputMode)?'num':'abc';
    previous=initial;
    shift=Number(capital());
    build();
    update();
    if(panel.hidden)stopEntry=beginEntrance(panel,'ap-key-show');
    panel.hidden=false;
    // Measure before changing the sheet's bottom. Transition directly
    // from zero to the visible height, including subpixel edges.
    measure();
    document.documentElement.dataset.typing='true';
    requestAnimationFrame(measure);
  }
  function type(value, remove=false) {
    const input=owner;
    if(!input?.isConnected || !isText(input))return dismiss();
    let start=input.selectionStart??input.value.length;
    const end=input.selectionEnd??start;
    if(remove && start===end){
      if(!start)return;
      start=moveOffset(input.value,start,-1);
    }
    if(!remove && input.maxLength>=0 && input.value.length-(end-start)+value.length>input.maxLength)return;
    const inputType=remove?'deleteContentBackward':value==='\n'?'insertLineBreak':'insertText';
    const init={inputType,data:remove?null:value,bubbles:true,composed:true};
    if(!input.dispatchEvent(new InputEvent('beforeinput',{...init,cancelable:true})))return;
    input.setRangeText(value,start,end,'end');
    input.dispatchEvent(new InputEvent('input',init));
    settle();
    update();
  }
  function returnKey(){
    const input=owner;
    const init={key:'Enter',code:'Enter',bubbles:true,cancelable:true,keyCode:13,which:13};
    if(input.dispatchEvent(new KeyboardEvent('keydown',init)) && input.tagName==='TEXTAREA')type('\n');
    input.dispatchEvent(new KeyboardEvent('keyup',init));
    if(input.tagName!=='TEXTAREA') {input.blur();dismiss();}
  }
  panel.addEventListener('pointerdown',e=>{
    e.preventDefault();
    if(!owner || !e.isPrimary||e.button!==0)return;
    cancel();
    const button=e.target.closest('button');
    if(!button||button.disabled)return;
    const key=button.dataset.key;
    drag={id:e.pointerId,key,x:e.clientX,y:e.clientY,at:owner.selectionStart||0};
    if(button.matches(character)){
      drag.character=true;
      panel.setPointerCapture(e.pointerId);
      preview(button);
    }
    if(key==='Delete'){
      endRepeat();
      deleteTimer=setTimeout(()=>{if(drag){drag.repeated=true;type('',true);deleteRepeat=setInterval(()=>type('',true),90);}},440);
    }
  });
  panel.addEventListener('pointermove',e=>{
    if(!owner||drag?.id!==e.pointerId||drag.handled)return;
    if(drag.character)return trackLetter(e);
    if(drag.key==='Space' && Math.abs(e.clientX-drag.x)>9){
      drag.moved=true;
      const pos=moveOffset(owner.value,drag.at,Math.round((e.clientX-drag.x)/8));
      owner.setSelectionRange(pos,pos);
      update();
    }
  });
  window.addEventListener('pointerup',e=>{
    if(drag?.id!==e.pointerId)return;
    endRepeat();
    if(drag.character){
      trackLetter(e);
      const value=drag.value;
      hidePreview();
      drag.handled=true;
      if(value)type(value);
      else if(owner&&e.clientY-drag.y>60){owner.blur();dismiss();}
      return;
    }
    if(e.clientY-drag.y>60 && owner){owner.blur();dismiss();}
  },true);
  window.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId)cancel()});
  window.addEventListener('blur',cancel);
  // A field can move up while a finger is still on it. The browser then sends the
  // rest of that tap to the key which lies there now: it typed a letter, and the
  // field lost its focus. A key needs a press that began on the keyboard.
  panel.addEventListener('mousedown',e=>e.preventDefault());
  panel.addEventListener('click',e=>{
    const key=e.target.closest('button')?.dataset.key;
    const skip=e.detail!==0&&(!drag||drag.handled||drag.moved||drag.repeated);
    drag=null;
    if(!owner||!key||skip)return;
    switch(key) {
      case 'Shift':
        shift=performance.now()-lastShift<330 && shift===1?2:shift?0:1;
        lastShift=performance.now();build();break;
      case 'Change layout':mode=mode==='num'?'signs':'num';shift=0;build();break;
      case 'Numbers or letters':mode=mode==='abc'?'num':'abc';shift=Number(mode==='abc' && capital());build();break;
      case 'Emoji':mode=mode==='emoji'?'abc':'emoji';shift=0;build();break;
      case 'Delete':type('',true);break;
      case 'Space':type(' ');break;
      case 'Return':returnKey();break;
      case 'Insert suggestion':{
        const word=suggestion.dataset.word;
        if(word)type((owner.value.endsWith(word)?'':word)+' ');
        break;
      }
      default:type(key);
    }
  });
  document.addEventListener('pointerdown',event=>{
    if(panel.contains(event.target))return;
    cancel();
    clearTimeout(focusTimer);
    const containsPoint=node=>{
      const box=node.getBoundingClientRect();
      return event.clientX>=box.left && event.clientX<=box.right &&
        event.clientY>=box.top && event.clientY<=box.bottom;
    };
    // Swift's backing canvas receives the pointer for some accessibility
    // inputs. A recent tap on an unrelated control is not an edit request.
    requested=isText(event.target)?event.target:[...document.querySelectorAll('#app input,#app textarea')]
      .find(node=>isText(node) && containsPoint(node));
    if(owner && !requested && event.target.tagName==='CANVAS'){
      // Swift exposes the field's clear button as a separate canvas target.
      // Keep editing only for the clear button in the focused field's row.
      const field=owner.getBoundingClientRect();
      const clear=owner.parentElement?.querySelector('button[aria-label="Clear search"]:enabled');
      const bounds=clear?.getBoundingClientRect();
      if(bounds && bounds.top<field.bottom && bounds.bottom>field.top && containsPoint(clear))requested=owner;
      else {owner.blur();dismiss();}
    }
    if(isText(event.target)&&event.target===document.activeElement){
      requested=null;
      if(owner)show(event.target);
    }
  },true);
  // A field that has the focus already, but no keyboard. It waits for the whole tap,
  // like any other field: the keyboard moves it, and the rest of the tap would miss it.
  document.addEventListener('click',({target})=>{
    if(!owner&&isText(target)&&target===document.activeElement)show(target);
  },true);
  // A Swift canvas frame may block the main thread between the pointer
  // press and the browser's default focus action. Expire the request
  // after release and allow it to be consumed only by the tapped field.
  const clearRequest=()=>{clearTimeout(focusTimer);requested=null};
  document.addEventListener('pointerup',()=>{
    if(requested){clearTimeout(focusTimer);focusTimer=setTimeout(clearRequest,600)}
  },true);
  document.addEventListener('pointercancel',clearRequest,true);
  window.addEventListener('blur',clearRequest);
  document.addEventListener('focusin',e=>{
    if(isText(e.target)&&requested===e.target){
      clearRequest();
      show(e.target);
    }
  });
  document.addEventListener('focusout',()=>requestAnimationFrame(()=>{
    if(owner && document.activeElement!==owner)dismiss();
  }));
  document.addEventListener('input',e=>{if(owner===e.target){settle();update();}});
  document.addEventListener('keydown',e=>{
    if(owner && e.key==='Escape'){e.stopImmediatePropagation();dismissOnEscape(e);owner.blur();dismiss();}
  },true);
  const observer=new MutationObserver(()=>{
    if(owner&&!owner.isConnected)dismiss();
    // Swift can clear the field programmatically, without a DOM input event.
    else if(owner && !owner.value && !previous && suggestion.dataset.word)update();
  });
  observer.observe(document.body,{childList:true,subtree:true});
  window.addEventListener('resize',measure);
  return {show,dismiss,element:panel};
}
