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
  // Match the start of the recorded walk. Explorer can show its own
  // sheet and handle before the requested project has replaced it.
  function projectStart({page,chapter,actions:[first,next]}){
    if(page==='project-example-prague'&&chapter==='4')
      return '#[data-testid="story-tab-3"]:is([aria-selected=true],[aria-pressed=true])';
    if(page==='project-flight-paths')return 'Flat map';
    if(page==='project-iea-data-centres')return '413 hub records · 62 markets';
    if(first.action!=='expand'&&first.target!=='#.pg-handle')return first.target;
    return {
      'project-ecolens':'All regions',
      'project-heat-shade-priority':'@edit-model',
      'project-nechako-watershed-research-portal':'Show timeline',
      'project-msp':'All fiscal years',
      'project-wait-times':'ER wait times',
      'project-bcts-operating-areas-lidar':next?.target==='!Map view'?'All business areas':'@area-table',
      'project-transit-equity-project':'Transit gap score',
    }[page];
  }
  function startingView(recipe,marker){
    const first=recipe.actions[0];
    const landmark=locate(marker);
    if(!landmark||landmark.closest('[inert],[disabled],[aria-disabled=true]'))return false;
    // ProjectViewer presents Flight paths in a sliding RN Web Modal.
    // Its content has layout before the dialog becomes active. Scrolling
    // Flat map into view during that slide moves the whole flight form.
    if(recipe.page==='project-flight-paths'&&first.target==='Flat map'){
      const button=landmark.closest('[aria-label="Projection"] button');
      if(!button?.closest('[aria-modal="true"][role="dialog"]:not(.pg-sheet)'))return false;
      const r=button.getBoundingClientRect();
      if(!r.width||!r.height||r.top<0||r.bottom>innerHeight||
         !button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))return false;
    }
    // IndoorDOM stays mounted when the floor drawing is hidden. Its
    // presence alone does not mean the floor and angle buttons work.
    if(recipe.page==='open-unbc'&&(!document.querySelector('iframe[data-widget="IndoorDOM"]')||
       /Opening (UNBC|floor)/.test(document.body.innerText)))return false;
    const target=first.action==='expand'?last('[data-detent]'):
      first.target===marker?landmark:locate(first.target);
    if(!target||target.closest(block))return false;
    if(first.action==='expand'&&target.dataset.detent!=='large'){
      const handle=target.querySelector('.pg-handle');
      if(!handle||handle.closest(block))return false;
    }
    return !Array.from(document.querySelectorAll('[role="progressbar"]')).some(el=>{
      if(!visible(el))return false;
      const r=el.getBoundingClientRect();
      return r.width>=innerWidth/2&&r.height>45&&r.bottom>0&&r.top<innerHeight;
    });
  }
  window.launchMap=async (recipe,destination,maps=[])=>{
    if(!recipe || recipe.page!==(destination.shortcut||destination.route)||!recipe.actions?.length)return false;
    if((recipe.chapter??null)!==(destination.chapter??null))return false;
    // Loading and rendering an offline vector layer can occupy the main
    // thread for most of a slow launch. Give the controls their own budget
    // once the preceding action has actually completed.
    const start=performance.now();
    const indoor=destination.shortcut?.startsWith('unbc-');
    const dense=recipe.page==='mode-wars'||recipe.page==='mode-network'||recipe.page==='mode-crime';
    const basemap=recipe.page==='download'&&recipe.actions[0].target==='@basemap-area';
    const table=recipe.page==='results'&&recipe.actions[0].target==='Table'&&
      recipe.actions.some(step=>step.target==='@table-source');
    const comparison=recipe.page==='project-example-prague'&&recipe.chapter==='4'&&
      recipe.actions[0].action==='tap'&&recipe.actions[0].target==='@story-mode'&&
      recipe.actions[1]?.action==='press'&&recipe.actions[1].target==='@comparison-divider'&&
      recipe.actions[1].value==='ArrowLeft';
    const cold=table||basemap||recipe.page==='open-unbc'||recipe.page.startsWith('project-');
    const parcelDates=recipe.page==='mode-assessment'&&recipe.actions.some(s=>s.action==='tap'&&s.target==='@parcel-dates');
    const parcelCompare=parcelDates&&recipe.actions.some(s=>s.action==='tap'&&s.target==='@parcel-run-comparison');
    const deadline=start+(indoor||dense||cold||parcelCompare?405000:345000);
    let end=cold?deadline:start+(indoor||dense?265000:195000);
    // Extend only for real progress through a known sequence. Polling for
    // a missing control cannot keep a launch alive indefinitely.
    const progress=(budget=95000)=>{end=Math.min(deadline,Math.max(end,performance.now()+budget))};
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
    function waitLimit(target){
      if(target==='@open-legend'||target.includes('[aria-label*="loading"'))return 150000;
      if(recipe.page==='mode-network'&&target==='@coverage-5G')return 95000;
      if(recipe.page==='mode-food'&&target==='@wheel-winner')return 85000;
      // ProjectComparison measures the full-screen surface before its
      // 45 s read of both maps. The divider appears only after both load.
      if(comparison&&target==='@comparison-divider')return 95000;
      // Match Field's separate archive index and layer reads. The two
      // menus and Compare all depend on the same validated date list.
      if(parcelDates&&['@parcel-from','@parcel-to','@parcel-run-comparison'].includes(target))return 65000;
      if(parcelCompare&&target==='#[aria-label^="Parcel boundaries · "]')return 155000;
      if(basemap&&target==='@area-counts')return 150000;
      return 50000;
    }
    // The BCTS table slides over the project sheet. Its menu anchors once,
    // so tapping a mounted but still moving header can leave it offscreen.
    // The regular Table page has no intervening full-screen presentation.
    const areaTable=recipe.actions.some(step=>step.action==='tap'&&step.target==='@area-table');
    const find=target=>{
      if(!areaTable||target!=='!Table options')return wait(()=>locate(target),target,waitLimit(target));
      let previous;
      return wait(()=>{
        const button=locate(target);
        const prior=previous;
        previous=null;
        if(!button?.closest('[aria-modal="true"][role="dialog"]:not(.pg-sheet)'))return;
        const r=button.getBoundingClientRect();
        if(!r.width||!r.height||r.top<0||r.bottom>innerHeight||
           !button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))return;
        previous={button,top:r.top,left:r.left};
        if(prior?.button===button&&prior.top===r.top&&prior.left===r.left)return button;
      },target,waitLimit(target));
    };
    // ProjectComparison can finish with a failed pair while Explorer's
    // original map is still rendered underneath. Only retry that panel,
    // once, before moving the divider. Never repeat a gesture or a jump.
    async function firstDivider(){
      const target='@comparison-divider';
      const read=()=>{
        const divider=locate(target);
        if(divider)return {divider};
        if(!document.querySelector('[aria-label="Retry"]'))return;
        const error=locate('Couldn’t load both maps.')||locate("Couldn't load both maps.");
        if(error)return {error};
      };
      const first=await wait(read,target,waitLimit(target));
      if(first.divider)return first.divider;
      // UIKitWeb keeps the readable label in a span next to its canvas.
      // The next sibling of Text is the Host for this Retry button.
      const label=first.error.tagName==='SPAN'?first.error.parentElement:first.error;
      const retry=label.nextElementSibling?.querySelector('[aria-label="Retry"]');
      if(!locate('!Story')||!visible(retry)||retry.closest(block))
        throw Error('Prague comparison could not load both maps. Retry is unavailable.');
      const box=retry.getBoundingClientRect();
      if(!retry.contains(document.elementFromPoint(box.left+box.width/2,box.top+box.height/2)))
        throw Error('Prague comparison could not load both maps. Retry is obscured.');
      ensure();
      tap(retry);
      progress();
      await wait(()=>!visible(first.error),'Prague comparison to restart',5000);
      const next=await wait(read,'Prague comparison divider after Retry',waitLimit(target));
      if(!next.divider)throw Error('Prague comparison could not load both maps after Retry.');
      return next.divider;
    }
    async function mapGesture({action,x,y,toX,toY}){
      const parcel=action==='point'&&recipe.page==='mode-parcelmap';
      const polygon=action==='point'&&basemap;
      const node=await wait(()=>{
        const hit=document.elementFromPoint(x,y);
        if(!hit?.matches('canvas.maplibregl-canvas'))return;
        // The Explorer canvas is also present before the drawing toolbar
        // opens. Only send vertices to a stationary map in Use area mode.
        if(polygon){
          if(!locate('Use area'))return;
          for(const {map} of maps)if(map.getCanvas()===hit&&map.isMoving())return;
        }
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
      },parcel?'parcel boundaries':polygon?'polygon drawing tools':'map canvas',parcel?95000:polygon?50000:5500);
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
      // Separate the first data load from subsequent control lookups.
      // Keep the ordinary per-action limits and a hard whole-walk cap.
      if(cold){
        // prepareMap waits for the initial Explorer records before opening
        // the basemap panel. Never act on an underlying Explorer control.
        const marker=table?'@result-0':basemap?'@basemap-area':recipe.page==='open-unbc'?'@indoor-legend':projectStart(recipe);
        if(!marker)throw Error('Missing project landmark');
        // Match the recorded Results → Table journey. Field omits the
        // viewport filter if Table opens before MapLibre reports bounds.
        await wait(()=>{
          if(table&&![...maps].some(({map,idle})=>idle&&map.getCanvas()?.isConnected&&
            !map.isMoving()&&map.isStyleLoaded()&&map.areTilesLoaded()))return false;
          return startingView(recipe,marker);
        },table?'Results and map extent':marker,250000);
        end=Math.min(deadline,performance.now()+195000);
        ensure();
      }
      let initialPosition;
      for(const step of recipe.actions){
        const {action,target,value}=step;
        phase=action+(target?' '+target:'');
        const el=comparison&&step===recipe.actions[1]?await firstDivider():target?await find(target):null;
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
          case 'press':{
            const handle=comparison&&target==='@comparison-divider';
            if(handle&&value==='ArrowLeft')initialPosition=Number(el.getAttribute('aria-valuenow'));
            key(el,value);
            if(handle)await wait(()=>{
              const position=locate(target)?.getAttribute('aria-valuenow');
              return position!=null&&(value==='ArrowLeft'?Number(position)<initialPosition:Number(position)===initialPosition);
            },value==='ArrowLeft'?'Prague divider to move':'Prague divider to return',5000);
            break;
          }
          case 'point':
          case 'pan':await mapGesture(step);break;
          case 'tap':{
            const rect=el.getBoundingClientRect();
            if(rect.top<0||rect.bottom>innerHeight){
              el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
              await pause(125);
            }
            tap(el);
            // Match the recorded chapter walk. Wait for Full map to
            // become Story before looking for the new comparison surface.
            if(comparison&&target==='@story-mode')await find('!Story');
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
        if(action==='tap'&&(parcelCompare&&target==='@parcel-run-comparison'||
           basemap&&target==='@preview-download'))progress(160000);
        else if(action!=='wait')progress();
        await pause(action==='fill'?510:action==='point'?180:365);
      }
      phase='final view';
      if(recipe.marker){
        const marker=await find(recipe.marker);
        if(comparison&&recipe.marker!=='@comparison-divider'){
          const credits=Array.from(marker.querySelectorAll('[role="button"]')).filter(visible);
          if(!['OpenStreetMap','OpenMapTiles','OpenFreeMap'].every(name=>credits.some(el=>el.innerText.includes(name))))
            throw Error('Prague comparison Map information is missing source credits.');
        }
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
