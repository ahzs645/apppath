const panels = {"appearance":"layers","forecast":"layers","imagery":"layers","regional":"layers","trip-place":"trip","trip-library":"trip","blocks":"forestry","road":"forestry","favourite":"detail","downloadInfo":"data","unbc-search":"open-unbc","unbc-info":"open-unbc","unbc-directions":"open-unbc","unbc-from":"open-unbc","unbc-to":"open-unbc","unbc-entrances":"open-unbc","unbc-route":"open-unbc","unbc-steps":"open-unbc","unbc-follow":"open-unbc","ski-hills":"open-ski-hills","ski-runs":"open-ski-hills","ski-details":"open-ski-hills","ski-options":"open-ski-hills","ski-route":"open-ski-hills","ski-forecast":"open-ski-hills","maps-filter":"maps","options":"maps","query":"search","columns":"table","summary":"table"};
// A name in the query string must match a fixed panel on this exact route.
// Set these only after PGMaps initialized its own routing.
const params = new URL(location.href).searchParams;
const shortcut = params.get('ap-view');
const route = params.get('page');
window.previewRoute = route;
if (Object.hasOwn(panels, shortcut) && panels[shortcut] === route) {
  window.previewDestination = { shortcut, route };
} else {
  window.previewDestination = {};
  document.documentElement.dataset.shortcut = 'manual';
}

// Only run on a new disposable preview. The guide has 30 states beyond a
// top-level route. Open these through PGMaps' controls so the underlying
// navigation stack, validation, back button and map layers remain real.
// The bundled SQL, file and settings stores live entirely in this frame.
(async function openPreviewState(){
  const {shortcut:id,route} = window.previewDestination;
  if (!id || route !== window.previewRoute) return;
  const state=document.documentElement.dataset;
  const visible=node=>node && node.getClientRects().length && !node.closest('[hidden],[aria-hidden=true]') &&
    getComputedStyle(node).visibility!=='hidden';
  const last=(selector,root=document)=>[...root.querySelectorAll(selector)].filter(visible).at(-1);
  const byTest=value=>()=>last('[data-testid="'+value+'"]');
  const byLabel=value=>()=>last('[aria-label="'+value+'"]');
  // The native popover uses the dialog element's implicit role. The
  // React Native sheet underneath it can still be present and visible.
  const dialog=()=>last('dialog[open]')||last('[role=dialog]');
  const byText=(text,root=()=>document)=>()=>{
    const context=root();
    if(!context)return;
    const nodes=document.createTreeWalker(context, NodeFilter.SHOW_TEXT);
    let node, match;
    while((node=nodes.nextNode())){
      const el=node.parentElement;
      if((typeof text==='string'?node.data.trim()===text:text.test(node.data)) && visible(el))match=el;
    }
    return match;
  };
  // The action names below are constants, never selectors from URL data.
  // Yield immediately to the first real interaction, even on a slow load.
  // Cold WebAssembly, the first map and the indoor viewer can all be
  // loading before the first control exists. Keep the deadline inside
  // the parent frame's timeout. A real gesture still stops this walk.
  const end=performance.now()+(id.startsWith('unbc-')?238000:165000);
  const listeners=new AbortController();
  let stopped=false;
  const cancel=()=>{stopped=true};
  for(const type of ['pointerdown','keydown','wheel','pagehide']){
    window.addEventListener(type,cancel,{capture:true,passive:true,signal:listeners.signal});
  }
  const wait=async(find)=>{
    while(!stopped){
      const el=find();
      if(el && !el.disabled && el.getAttribute?.('aria-disabled')!=='true')return el;
      // A synchronous floor draw may consume the rest of the timer.
      // Inspect the result on the first available tick before giving up.
      if(performance.now()>=end)break;
      await new Promise(resolve=>setTimeout(resolve,70));
    }
    throw new Error('Continue manually');
  };
  const tap=async(find)=>{
    const el=await wait(find);
    const control=el.querySelector('input[role=switch]')||el.closest('button,[role=button],[role=switch],[role=tab]')||el;
    if(!stopped)control.click();
  };
  const press=id=>tap(byTest(id));
  const label=text=>tap(byLabel(text));
  const choose=text=>tap(byText(text));
  const show=text=>wait(byText(text));
  const see=id=>wait(byTest(id));
  const fill=async(placeholder,value)=>{
    const input=await wait(()=>last('input[placeholder="'+placeholder+'"]'));
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);
    input.dispatchEvent(new Event('input',{bubbles:true}));
  };
  const indoor=async()=>{
    // IndoorMap intentionally keeps the separate drawing aria-hidden
    // while the integrated campus map is selected. The iframe only needs
    // to be mounted. Keep full visibility checks for the actual controls.
    await wait(()=>document.querySelector('iframe[data-widget="IndoorDOM"]'));
    await see('indoor-legend');
    await wait(()=>!(/Opening (UNBC|floor)/).test(document.body.innerText));
    if(id==='unbc-info'){
      await label('Map information'); await see('indoor-make-default');
    }else if(id==='unbc-search'){
      await label('Find a place'); await show('Suggested places');
    }else{
      await label('Directions'); await see('indoor-example-0');
      if(id==='unbc-directions')return;
      const targets={'unbc-from':'Starting point','unbc-to':'Destination','unbc-entrances':'Entrances'};
      if (Object.hasOwn(targets,id)){
        await press('indoor-'+id.slice(5)); await show(targets[id]); return;
      }
      await press('indoor-example-0'); await show('Start');
      if(id==='unbc-follow'){
        await choose('Start');await see('indoor-maneuver');
      }else if(id==='unbc-steps'){
        await choose('Steps');await see('indoor-step-0');
      }
    }
  };
  const ski=async()=>{
    await show('Revelstoke Mountain Resort');
    if(id==='ski-hills'){
      await choose('Revelstoke Mountain Resort');await see('ski-hill-hart');
    }else if(id==='ski-runs'||id==='ski-details'){
      await label('Find runs and lifts'); await show('Runs and lifts');
      if(id==='ski-details'){
        await tap(()=>dialog()?.querySelector('[data-testid^=ski-]'));
        await press('ski-details'); await wait(dialog);
      }
    }else{
      await label('Map options and credits'); await see('ski-plan');
      if(id==='ski-route'){
        await press('ski-plan'); await see('ski-swap');
      }else if(id==='ski-forecast'){
        await press('ski-avalanche');await label('Close');
        await wait(()=>!dialog());
        await choose(/Avalanche Canada/);await show('Avalanche forecast');
      }
    }
  };
  const layers=async()=>{
    if(id==='appearance'){
      await label('Appearance');await show('Accent colour');
    }else if(id==='regional'){
      await press('regional-options');await show('Hide BC layers');
      document.querySelectorAll('[data-testid^=regional-]')[1]?.scrollIntoView({block:'center'});
    }else{
      await press(id==='forecast'?'forecast-toggle':'dated-imagery');
      await see(id==='forecast'?'forecast-layer':'imagery-source');
      (await see(id+'-opacity')).scrollIntoView({block:'center'});
    }
  };
  const visit=async()=>{
    switch(route){
      case 'open-unbc':return indoor();
      case 'open-ski-hills':return ski();
      case 'layers':return layers();
      case 'trip':
        if(id==='trip-place'){await press('trip-place');await show('Remove from trip');}
        else {await choose('Add from library');await show('Saved places, routes and areas');}
        break;
      case 'forestry':
        await choose(id==='road'?'Road':'Blocks');await see('forestry-online-'+id);break;
      case 'maps':
        await see('current-maps');
        if(id==='maps-filter'){
          await label('Search maps');await fill('Find a map','parks');
          await wait(()=>!byTest('mode-food')());
        }else{
          await label('Map options');await wait(byText('Manage downloads',dialog));
        }
        break;
      case 'search':
        await fill('Search places and layers','Park');await see('match-place-0');break;
      case 'table':
        await wait(byText('Name',dialog));
        await choose(id==='columns'?'Columns':'Summary');
        await wait(byText(id==='columns'?'Restore default columns':'Median',dialog));break;
      case 'detail':
        await press('save-map');await press('favourite-0');await see('open-favourite');break;
      case 'data':
        await see('area-name');await label('Download');
        await see('download-0');await see('refresh-check');
        await press('download-0');await see('open-download');break;
      default:throw new Error('Unknown state');
    }
  };
  const update=value=>{
    state.shortcut=value;
    window.frameElement?.dispatchEvent(new CustomEvent('previewstate',{detail:value}));
  };
  try{
    update('opening');
    await visit();
    update(stopped?'manual':'ready');
  }catch{
    update('manual');
  }finally{
    listeners.abort();
  }
})();
