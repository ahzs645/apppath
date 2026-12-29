// Private PGMaps session only. Source selectors are compiled into the
// review. Listen for a real touch or key before every synthetic action.
import {pgState} from './pg-state.js';
(() => {
  const visible=el=>el?.getClientRects().length && !el.closest('[hidden],[aria-hidden=true]') &&
    getComputedStyle(el).visibility!=='hidden';
  const last=selector=>Array.from(document.querySelectorAll(selector)).filter(visible).at(-1);
  const normalize=text=>text?.trim().replace(/\s+/g,' ');
  function locate(label){
    const key=label.slice(1);
    switch(label.charAt(0)){
      case '#':return last(key);
      case '@':return last('[data-testid="'+CSS.escape(key)+'"]');
      case '!':return last('[aria-label="'+CSS.escape(key)+'"]');
      case '?':return last('[placeholder="'+CSS.escape(key)+'"]');
    }
    let found;
    const tree=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    for(let node;node=tree.nextNode();){
      const item=node.parentElement;
      if(normalize(node.data)===normalize(label)&&visible(item))found=item;
    }
    return found;
  }
  const type=(node,value)=>{
    if(!node.matches('textarea,input:not([type=file])')||node.disabled||node.readOnly)throw Error('This field cannot be edited');
    const proto=node.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto,'value').set.call(node,value);
    node.dispatchEvent(new Event('input',{bubbles:true}));
  };
  const key=(node,value)=>{
    const send=t=>node.dispatchEvent(new KeyboardEvent(t,{key:value,code:value,bubbles:true,cancelable:true}));
    const allowed=send('keydown');
    // A scripted key event doesn't perform the browser's default range
    // step. Let the control's min, max and step decide the next value.
    if(allowed&&node.matches('input[type=range]:enabled')&&!node.readOnly){
      const probe=node.cloneNode();
      probe.value=node.value;
      if(value==='ArrowRight'||value==='ArrowUp')probe.stepUp();
      if(value==='ArrowLeft'||value==='ArrowDown')probe.stepDown();
      if(value==='Home')probe.value=node.min||'0';
      if(value==='End')probe.value=node.max||'100';
      if(probe.value!==node.value){
        type(node,probe.value);
        node.dispatchEvent(new Event('change',{bubbles:true}));
      }
    }
    send('keyup');
  };
  const block='a[href],input[type=file],[aria-disabled=true],[disabled],[inert]';
  function tap(el){
    const control=el.querySelector('input[role=switch]')||
      el.closest('button,[role=button],[role=menuitem],[role=menuitemradio],[role=radio],[role=switch],[role=tab]')||el;
    if(control.closest(block))throw Error('Use this control manually');
    control.click();
  }
  window.launchMap=async (recipe,destination,maps=[])=>{
    if(!recipe || recipe.page!==(destination.shortcut||destination.route)||!recipe.actions?.length)return false;
    if((recipe.chapter??null)!==(destination.chapter??null))return false;
    // Loading and rendering an offline vector layer can occupy the main
    // thread for most of a slow launch. Give the controls their own budget
    // once the preceding action has actually completed.
    const start=performance.now();
    const indoor=destination.shortcut?.startsWith('unbc-');
    const dense=recipe.page==='mode-wars'||recipe.page==='mode-network';
    let end=start+(indoor||dense?265000:195000);
    // Extend only for real progress through a known sequence. Polling for
    // a missing control cannot keep a launch alive indefinitely.
    const progress=()=>{end=Math.min(start+(indoor||dense?405000:345000),Math.max(end,performance.now()+95000))};
    let phase='initial view';
    const input=new AbortController();
    const cancel=event=>{if(event.isTrusted)input.abort()};
    for(const type of ['pointerdown','touchstart','keydown','wheel','pagehide']){
      addEventListener(type,cancel,{capture:true,passive:true,signal:input.signal});
    }
    const ensure=()=>{
      if(input.signal.aborted)throw Error('Preview navigation interrupted');
      if(performance.now()>end)throw Error('Preview timed out at '+phase);
    };
    const pause=async delay=>{await new Promise(r=>setTimeout(r,delay));ensure()};
    const wait=async (read,label,limit=50000)=>{
      const start=performance.now();
      for(;;){
        if(input.signal.aborted)ensure();
        const found=read();
        if(found)return found;
        if(performance.now()-start>=limit)break;
        await pause(65);
      }
      throw Error('Waiting for '+label);
    };
    // The legend and its first coverage row can mount in separate,
    // expensive renders of the network data.
    const find=target=>wait(()=>locate(target),target,
      target==='@open-legend'||target.includes('[aria-label*="loading"')?150000:
        recipe.page==='mode-network'&&target==='@coverage-5G'?95000:50000);
    async function mapGesture({action,x,y,toX,toY}){
      const parcel=action==='point'&&recipe.page==='mode-parcelmap';
      const node=await wait(()=>{
        const hit=document.elementFromPoint(x,y);
        if(!hit?.matches('canvas.maplibregl-canvas'))return;
        if(!parcel)return hit;
        // The base map accepts taps while the parcel layer is still
        // downloading. Check the actual location after the camera stops.
        for(const {map,idle,changed} of maps){
          if(map.getCanvas()!==hit||!idle||performance.now()-changed<800||
            map.isMoving()||!map.isStyleLoaded()||!map.areTilesLoaded())continue;
          const {left,top}=hit.getBoundingClientRect();
          const features=map.queryRenderedFeatures([x-left,y-top]);
          if(features.some(f=>!['openmaptiles','ne2_shaded'].includes(f.source)))return hit;
        }
      },parcel?'parcel boundaries':'map canvas',parcel?95000:5500);
      ensure();
      const send=(type,x,y,buttons)=>node.dispatchEvent(new MouseEvent(type,{
        view:window,bubbles:true,cancelable:true,buttons,button:0,clientX:x,clientY:y
      }));
      send('mousedown',x,y,1);
      if(action==='pan'){
        for(let i=1;i<=9;i++){
          await pause(18);
          send('mousemove',x+(toX-x)*i/9,y+(toY-y)*i/9,1);
        }
        await pause(190);
        send('mouseup',toX,toY,0);
      }else{
        send('mouseup',x,y,0);
        send('click',x,y,0);
      }
    }
    try{
      if(destination.shortcut){
        const result=await wait(()=>['ready','manual'].includes(document.documentElement.dataset.shortcut)
          &&document.documentElement.dataset.shortcut,'starting screen',indoor?250000:170000);
        if(result!=='ready')throw Error('Could not open '+destination.shortcut);
        progress();
      }
      for(const step of recipe.actions){
        const {action,target,value}=step;
        phase=action+(target?' '+target:'');
        const el=target?await find(target):null;
        // A renderer can block for the whole wait while drawing a dense
        // layer. A newly visible control is progress even after that paint.
        if(el)progress();
        ensure();
        switch(action){
          case 'expand':{
            const sheet=await wait(()=>last('[data-detent]'),'sheet');
            if(sheet.dataset.detent!=='large'){
              key(sheet.querySelector('.pg-handle'),'End');
              await find('#[data-detent="large"]');
            }
            break;
          }
          case 'wait':await pause(Math.min(3000,Number(value)||300));break;
          case 'center':el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});break;
          case 'fill':type(el,value);break;
          case 'blur':el.blur();break;
          case 'press':key(el,value);break;
          case 'point':
          case 'pan':await mapGesture(step);break;
          case 'tap':{
            const rect=el.getBoundingClientRect();
            if(rect.top<0||rect.bottom>innerHeight){
              el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
              await pause(125);
            }
            tap(el);
            // IndoorDOM stays mounted on both renderers. Its floor picker
            // alone does not establish that the drawing was switched on.
            if(target==='@indoor-renderer'&&recipe.page==='unbc-info'){
              await wait(()=>{
                const doc=last('iframe[data-widget="IndoorDOM"]')?.contentDocument;
                const drawing=doc?.querySelector('canvas.floor-canvas + div canvas');
                return drawing?.width>=300&&drawing.height>=580&&drawing.getClientRects().length;
              },'floor drawing',125000);
            }
            break;
          }
          default:return false;
        }
        if(action!=='wait')progress();
        await pause(action==='fill'?510:action==='point'?180:365);
      }
      phase='final view';
      if(recipe.marker){
        await find(recipe.marker);
        ensure();
        progress();
      }
      await pause(160);
      if(recipe.expect)await wait(()=>{
        const current=pgState();
        return Object.entries(recipe.expect).every(([key,value])=>
          JSON.stringify(current[key])===JSON.stringify(value));
      },'selected state',5000);
      return true;
    }finally{
      input.abort();
    }
  };
})();
