// Runs inside the phone's srcdoc. The frame owns all JavaScript and Swift state.
(async function boot(){
  const { mode, route, destination, scheme, font } = JSON.parse(window.name);
  const maps = ['pgmaps','classic','hybrid'].includes(mode);
  const demo = mode === 'sample';
  const moduleName = maps || demo ? 'pgmaps' : mode;
  const status = document.getElementById('status');
  const notify=!!(destination?.jump||destination?.embedded||destination?.contents);
  let interrupted=false;
  const compiled=destination?.embedded&&parent.previewModule?.(moduleName);
  const state=value=>{
    if(!notify)return;
    if(value!=='interacting')document.documentElement.dataset.jump=value;
    window.frameElement?.dispatchEvent(new CustomEvent('jumpstate',{detail:value}));
  };
  if(destination?.embedded||destination?.contents){
    const touch=event=>{if(event.isTrusted){interrupted=true;state('interacting')}};
    for(const name of ['pointerdown','keydown','wheel'])
      document.addEventListener(name,touch,{capture:true,passive:true});
  }
  // The screen browser must not advance when only the frame or the Swift
  // module has loaded. A project can be waiting for its layers and camera.
  const activeMaps=new Set();
  // A finished map does not imply that the reader has selected the new
  // chapter. Check the same visible landmarks as test-chapters.js.
  const storyPart=key=>document.querySelector('[data-testid="story-'+key+'"]');
  const chapterVisible=number=>{
    const i=Number(number)-1;
    if(!Number.isInteger(i)||i<0||i>=999)return false;
    const article=storyPart('narrative')?.getBoundingClientRect();
    const paragraph=storyPart('chapter-'+i);
    // Slides can leave transparent copies in the tree to measure height.
    if(!paragraph||paragraph.closest('[aria-hidden=true],[hidden],[inert]')||
       getComputedStyle(paragraph).opacity==='0')return false;
    const text=paragraph.getBoundingClientRect();
    if(!article||!text||article.height<=75||article.height>=innerHeight||
      text.height<15||Math.abs(article.top-text.top)>=6)return false;
    const tab=storyPart('tab-'+i);
    if(tab&&getComputedStyle(tab).borderBottomColor==='rgba(0, 0, 0, 0)')return false;
    const step=storyPart('step-'+i);
    if(step&&!step.ariaLabel?.endsWith(', selected'))return false;
    return true;
  };
  function watchMaps(){
    const library=window.maplibregl;
    library.Map=class extends library.Map {
      constructor(...args){
        super(...args);
        const entry={map:this,idle:false,changed:performance.now()};
        activeMaps.add(entry);
        this.on('remove',()=>activeMaps.delete(entry));
        const busy=()=>{entry.idle=false;entry.changed=performance.now()};
        for(const event of ['movestart','moveend','style.load','sourcedataloading','resize'])this.on(event,busy);
        this.on('idle',()=>{entry.idle=true});
      }
    };
  }
  async function painted(root,chapter=destination.jump?null:destination.chapter){
    await document.fonts.ready;
    const start=performance.now(),data=document.documentElement.dataset;
    const expectMap=maps&&(/^(project-|mode-|store-)/.test(route)||['explore','forecast'].includes(route));
    const project=maps&&route.startsWith('project-');
    const comparison=route==='project-example-prague'&&Number(chapter??destination.chapter)===4;
    const terrain=maps&&route==='open-cloudburst'&&!destination.jump;
    const ride=maps&&destination.shortcut?.startsWith('ski-last-spike');
    // Most layers settle in seconds. A dense assessment map can take
    // longer on a software GPU, even after its labels are visible.
    const timeout=ride?415000:destination.shortcut?.startsWith('unbc-')?270000:
      destination.shortcut?195000:expectMap||terrain||destination.chapter?148000:85000;
    const requested=new Set();
    const failedPair='Comparison could not load both maps';
    const waitingFor=text=>{
      if(project&&/Couldn[’']t load both maps\./i.test(text))return failedPair;
      if(chapter&&!chapterVisible(chapter))return 'selected chapter';
      const visible=Array.from(activeMaps).filter(({map})=>map.getCanvas()?.isConnected);
      if(expectMap&&!visible.length)return 'map canvas';
      if(project){
        const divider=document.querySelector('[data-testid="comparison-divider"]');
        if(document.querySelector('[aria-label="Loading both maps"]')?.getClientRects().length)
          return 'comparison layers';
        if(comparison||divider){
          if(!divider?.getClientRects().length)return 'comparison divider';
          const pair=divider.parentElement.querySelectorAll('.maplibregl-canvas');
          if(pair.length!==2||Array.from(pair).some(canvas=>!canvas.width||!canvas.height||!canvas.clientWidth||!canvas.clientHeight||
            !visible.some(({map})=>map.getCanvas()===canvas)))return 'both comparison canvases';
        }
      }
      const waiting=Array.from(root.querySelectorAll('[role="progressbar"]')).some(e=>{
        const r=e.getBoundingClientRect();
        return r.width>=innerWidth/2&&r.height>45&&r.bottom>0&&r.top<innerHeight;
      });
      if(waiting||/Loading…|Loading\.\.\./i.test(text.slice(0,320)))return 'loading indicator';
      for(const {map,idle,changed} of visible){
        const quiet=performance.now()-changed;
        if(quiet<650||map.isMoving())return 'stationary map';
        if(!map.isStyleLoaded())return 'map style';
        if(!map.areTilesLoaded())return 'map tiles';
        if(!idle){
          // A resize can invalidate the preceding idle after the last
          // paint. Request one frame from that map, then require real idle.
          if(project&&!interrupted&&quiet>=2500&&!requested.has(map)&&map.loaded()){
            requested.add(map);
            map.triggerRepaint();
          }
          return 'map idle';
        }
      }
    };
    const frames=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    let ready=false;
    while(performance.now()-start<timeout){
      await new Promise(resolve=>setTimeout(resolve,maps?210:80));
      if(!root.isConnected || data.shortcut==='manual')return false;
      if(!root.childElementCount||destination.shortcut&&data.shortcut!=='ready')continue;
      if(!maps){ready=true;break}
      const text=(project?document.body:root).innerText;
      if(/The source took too long\.|The guide does not match this project\.|PGMaps couldn’t display/.test(text.slice(0,400)))return false;
      if(ride){
        const widget=document.querySelector('iframe[data-widget=SkiRide]');
        const canvas=widget?.contentDocument?.querySelector('canvas.ride-canvas');
        if(!widget?.sandbox.contains('allow-scripts')||!canvas?.width||!canvas.height||
          !canvas.clientWidth||!canvas.clientHeight)continue;
      }
      // The map behind Cloudburst can finish before the terrain surface.
      if(terrain){
        const status=document.body.innerText;
        if(/Could not load terrain|3D terrain requires/.test(status))return false;
        if(!/[\d,.]+\s+(m|ft)\s+–\s+[\d,.]+\s+\1\b/.test(status))continue;
        const widget=document.querySelector('iframe[data-widget=TerrainDOM]');
        const canvas=widget?.contentDocument?.querySelector('canvas[data-cloud-terrain]');
        if(!canvas?.clientWidth||!canvas.clientHeight||!widget.sandbox.contains('allow-scripts')||
          !document.querySelector('[data-testid="cloud-drain"]'))continue;
        const gl=canvas.getContext('webgl2');
        if(!gl||gl.isContextLost())return false;
      }
      if(performance.now()-start<750)continue;
      let pending=waitingFor(text);
      if(project){
        // A style swap can start on the next frame, after the old camera
        // was idle. Don't hand a stale map to the screen browser.
        if(!pending){
          await frames();
          if(!root.isConnected)return false;
          pending=waitingFor(document.body.innerText);
        }
        if(!pending){delete data.previewWaiting;return true}
        if(data.previewWaiting!==pending)data.previewWaiting=pending;
        if(pending===failedPair)return false;
      }
      if(pending)continue;
      ready=true;
      break;
    }
    // A slow frame can cross the deadline while the final sample runs.
    // Keep its result only when every paint and navigation check passed.
    if(!ready)return false;
    await frames();
    return !chapter||chapterVisible(chapter);
  }
  async function openContents(number){
    const button=storyPart('chapters');
    if(interrupted||!chapterVisible(number)||!button?.isConnected||
      button.closest('[disabled],[inert],[aria-hidden=true],[aria-disabled=true]'))return false;
    button.click();
    const start=performance.now();
    while(!interrupted&&performance.now()-start<15500){
      await new Promise(resolve=>setTimeout(resolve,100));
      const menu=document.querySelector('dialog[open] [role=menu]');
      const item=Array.from(menu?.querySelectorAll('[role=menuitem],[role=menuitemradio]')||[])
        .find(el=>el.textContent.trim().startsWith(number+' · '));
      if(!item?.querySelector('[data-icon="checkmark"],[data-symbol="checkmark"]')||!item.getClientRects().length)continue;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      if(interrupted||!item.isConnected)return false;
      document.documentElement.dataset.contents=String(number);
      return true;
    }
    return false;
  }
  // Only continue an untouched, playing story, one chapter forward.
  // Drive the same tabs, page footer or contents menu as a reader.
  // A jump, an edit or a new project still opens a fresh app instance.
  function keepReading(root){
    const frame=window.frameElement;
    if(!frame||mode!=='pgmaps'||!destination.embedded||!destination.chapter||
      destination.jump||destination.shortcut||!chapterVisible(destination.chapter))return;
    let current=Number(destination.chapter),busy=false,untouched=true;
    const cancel=e=>{if(e.isTrusted)untouched=false};
    for(const type of ['pointerdown','keydown','touchstart','wheel','pagehide'])
      window.addEventListener(type,cancel,{capture:true,passive:true});
    const active=el=>el?.isConnected&&el.getClientRects().length&&
      !el.closest('a[href],[inert],[hidden],[aria-hidden=true],[aria-disabled=true],[disabled]');
    const wait=async(ms)=>new Promise(r=>setTimeout(r,ms));
    document.documentElement.dataset.chapter=String(current);
    frame.openChapter=(page,number)=>{
      if(busy||!untouched||page!==route||number!==current+1||
        !chapterVisible(current))return false;
      const tab=storyPart('tab-'+current);
      const next=storyPart('next');
      const menu=storyPart('chapters');
      const direct=active(tab)?tab:active(next)?next:null;
      // ChapterReader mounts only the current paragraph in paged mode.
      // The visible tab or enabled Next button is the navigation target.
      // Check the new paragraph after the click, once layout has settled.
      if(!direct&&(!active(menu)||!storyPart('chapter-'+current)))return false;
      busy=true;
      state('opening');
      (async()=>{
        let ready=false;
        try{
          if(direct)direct.click();
          else{
            menu.click();
            const start=performance.now();
            while(untouched&&frame.isConnected&&performance.now()-start<8000){
              await wait(100);
              const row=Array.from(document.querySelectorAll('dialog[open] [role=menuitem],'+
                'dialog[open] [role=menuitemradio],[role=button][aria-label]'))
                .find(el=>(el.ariaLabel||el.textContent).trim().startsWith(number+' · ')&&active(el));
              if(row&&untouched&&frame.isConnected){
                row.scrollIntoView({block:'nearest',behavior:'instant'});
                row.click();
                break;
              }
            }
          }
          if(untouched&&frame.isConnected)ready=await painted(root,number);
          if(ready){
            current=number;
            document.documentElement.dataset.chapter=String(number);
          }
        }catch(error){console.warn('Chapter did not open.',error.message)}
        busy=false;
        if(frame.isConnected)state(ready?'ready':'manual');
      })();
      return true;
    };
  }
  function run(code) {
    const script = document.createElement('script');
    script.textContent = code;
    document.head.append(script);
    script.remove();
  }
  const read = (key) => parent.asset(key);
  const js = async (key) => run(new TextDecoder().decode(await read(key)));
  const style = async key => {
    const element=document.createElement('style');
    element.textContent=new TextDecoder().decode(await read(key));
    document.head.append(element);
  };
  try {
    // A downloaded comparison can run with an opaque origin. Never read
    // browser preferences or persist app state across preview sessions.
    for (const kind of ['localStorage', 'sessionStorage']) {
      const values = new Map();
      Object.defineProperty(window,kind,{value:{
        get length(){return values.size;},
        getItem(key){return values.get(String(key))??null;},
        setItem(key,value){values.set(String(key),String(value));},
        removeItem(key){values.delete(String(key));},
        clear(){values.clear();},
        key(index){return [...values.keys()][index]??null;},
      }});
    }
    if(!crypto.randomUUID) {
      crypto.randomUUID=()=>{
        const b=crypto.getRandomValues(new Uint8Array(16));
        b[6]=64|(b[6]&15); b[8]=128|(b[8]&63);
        const code=Array.from(b,n=>n.toString(16).padStart(2,'0')).join('');
        return [code.slice(0,8),code.slice(8,12),code.slice(12,16),code.slice(16,20),code.slice(20)].join('-');
      };
    }
    const root = document.getElementById('root');
    root.id = maps ? 'mobile' : 'app';
    if (mode === 'rune') {
      await js('rune.js');
      await window.mountScene(root,route,await read('rune.wasm'));
      status.remove();
      return;
    }
    if (mode === 'cacao') {
      await js('cacao.js');
      await window.mountCacao(root,route,await read('cacao.wasm'));
      status.remove();
      return;
    }
    if (mode === 'openui') root.remove();
    const base = 'https://apppath.invalid/lab/pgmaps-web/';
    const fetchRemote = window.fetch.bind(window);
    const terrain='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/';
    const planet='https://tiles.openfreemap.org/planet';
    let initialGrid;
    function startingArea(){
      return initialGrid??=read('terrain:grid').then(bytes=>{
        let offset=bytes.indexOf(10)+1;
        const index=JSON.parse(new TextDecoder().decode(bytes.subarray(0,offset)));
        const entries=new Map();
        for(const [url,mime,length] of index){
          entries.set(url,{mime,bytes:bytes.subarray(offset,offset+length)});
          offset+=length;
        }
        if(offset!==bytes.length)throw Error('Incomplete terrain archive');
        return entries;
      });
    }
    if(maps&&route==='open-cloudburst'&&parent.hasAsset('terrain:grid'))await startingArea();
    // A guide is already in this file. Unpack it during boot, before
    // PGMaps starts the time budget for a network read. Keep the exact
    // versioned URL check for subsequent requests and project changes.
    const guideBytes=new Map();
    if(maps&&route?.startsWith('project-')&&parent.hasAsset('guide:index.json')){
      const catalogue=await read('guide:index.json');
      guideBytes.set('guide:index.json',catalogue);
      const {projects}=JSON.parse(new TextDecoder().decode(catalogue));
      const entry=projects.find(p=>'project-'+p.catalog.slug===route);
      if(entry){
        const key='guide:'+entry.file+'?v='+entry.revision;
        if(parent.hasAsset(key))guideBytes.set(key,await read(key));
      }
    }
    // The Province's BCTS layers reply with an invalid "(null)" CORS
    // origin when the private viewer omits Referer. Only for the pinned
    // reader's two live boundary queries, send the loopback origin already
    // present in Origin. Never send a page path, view ID, cookie or file URL.
    function bctsBoundary(address, url, options) {
      if(!maps || address.origin!=='https://maps.gov.bc.ca' || url!==address.href ||
         address.username || address.password || address.hash ||
         !/^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(window.origin) ||
         !(options?.signal instanceof AbortSignal) || Object.keys(options).some(key=>key!=='signal'))return false;
      const root='/arcgis/rest/services/whse/bcgw_pub_whse_';
      const operating=address.pathname===root+'forest_tenure/MapServer/24/query';
      if(!operating&&address.pathname!==root+'admin_boundaries/MapServer/15/query')return false;
      const query=address.search;
      if(operating&&/^\?where=BCTS_OA_SYSID%3D\d+&outFields=BCTS_OA_SYSID&outSR=4326&geometryPrecision=6&f=geojson$/.test(query))return true;
      const field=operating?'BCTS_OA_SYSID':'BUSINESS_AREA_DIVISION_CODE';
      const offset=operating?'0.001':'0.002';
      const prefix='?where=1%3D1&outFields='+field+'&outSR=4326&maxAllowableOffset='+offset+'&geometryPrecision=4&f=';
      return query.startsWith(prefix) && /^(?:json&returnIdsOnly=true|geojson&objectIds=\d+(?:%2C\d+)*)$/.test(query.slice(prefix.length));
    }
    window.fetch = async function(url, options) {
      const address = new URL(url instanceof Request ? url.url : String(url), base);
      if(bctsBoundary(address, url, options))return fetchRemote(url,{
        signal:options.signal,mode:'cors',credentials:'omit',redirect:'error',
        referrer:window.origin+'/',referrerPolicy:'origin',
      });
      // Use the app's original Terrarium PNGs only in the starting area.
      // A retry that explicitly requests a reload still asks the service.
      if(maps&&(address.href.startsWith(terrain)||route==='open-cloudburst'&&address.href.startsWith(planet))&&
         parent.hasAsset('terrain:grid')&&(options?.method||url?.method||'GET')==='GET'&&
         (options?.cache||url?.cache)!=='reload'){
        const entry=(await startingArea()).get(address.href);
        if(entry){
          const signal=options?.signal||url?.signal;
          signal?.throwIfAborted?.();
          const {mime,bytes}=entry;
          const mark=mime==='image/png'?'terrain':mime==='application/json'?'streetIndex':'streets';
          document.documentElement.dataset[mark]='local';
          return new Response(bytes,{headers:{'Content-Type':mime,'Content-Length':String(bytes.length)}});
        }
      }
      // Use only the catalogue's guide versions, including the exact query.
      // Media and online workspaces retain their normal transport.
      const publications='https://pgmaps.ahmadjalil.com/data/projects/';
      if(maps&&address.href.startsWith(publications)&&
         (options?.method||url?.method||'GET')==='GET'){
        const key='guide:'+address.href.slice(publications.length);
        if(parent.hasAsset(key)){
          const signal=options?.signal||url?.signal;
          signal?.throwIfAborted?.();
          const bytes=guideBytes.get(key)??await read(key);
          signal?.throwIfAborted?.();
          document.documentElement.dataset.guides='local';
          return new Response(bytes,{headers:{'Content-Type':'application/json','Content-Length':String(bytes.length)}});
        }
      }
      // Like the Field dev server, the private preview can provide the local
      // project snapshot. Leave map requests and the published site alone.
      if(maps && parent.hasAsset('iea-hubs') &&
        address.href==='https://pgmaps.ahmadjalil.com/data/projects/iea-data-centres/hubs.json.gz'){
        return new Response(await read('iea-hubs'),{headers:{'Content-Type':'application/json'}});
      }
      if (address.pathname.endsWith('/symbol-metrics.txt')) return new Response(await read('symbols'));
      if (address.origin === 'https://apppath.invalid') {
        const file = address.href.startsWith(base) ? address.href.slice(base.length) : address.pathname.split('/').pop();
        if (!parent.hasAsset(file)) return new Response('Unavailable in preview',{status:404});
        return new Response(await read(file),{ headers:{'Content-Type':file.endsWith('.wasm')?'application/wasm':'application/octet-stream'} });
      }
      if (!maps && !['data:','blob:'].includes(address.protocol))
        return new Response('Offline preview',{status:403});
      return fetchRemote(url, options);
    };
    if(mode==='stateui'){
      root.remove();
      await style('stateui.css');
      window.StateUI={acts:{},told:new Map(),tell(name,words){this.told.set(name,String(words??''));this.heard?.(name)}};
      await js('stateui.js');
      await window.StateUIWeb.start('https://apppath.invalid/stateui.wasm');
      status.remove();
      return;
    }
    if (maps || demo || mode==='tcger') {
      if(maps)await style('css');
      await style('device.css');
      await js('device.js');
      const fonts=parent.hasAsset('graded') && font!=='fallback'
        ? {primary:await read('graded'),fallback:await read('boot')}
        : {substitute:await read('inter')};
      await window.AppPathDevice.initialize(mode==='hybrid'?'pgmaps':mode,{
        fonts, scheme, route, status:!demo || route==='groceries',
        time:demo?'7:27':undefined,keyboard:demo?true:undefined
      });
    }
    if (maps) {
      if(mode==='hybrid')window.localMapTabs=window.frameElement.device;
      if(parent.hasAsset('air-history')){
        await js('air-history');
        window.installAirArchive(async()=>JSON.parse(new TextDecoder().decode(await read('air-data'))));
      }
      window.mobileBase = base;
      window.previewRoute=route;
      window.previewDestination=destination;
      window.previewControls=mode==='classic'?'classic':'adaptive';
      await js('maplibre-gl.js');
      // Standalone jumps also need the rendered parcel layer or Results map extent.
      if(destination?.embedded||destination?.contents||destination?.jump&&['mode-parcelmap','results'].includes(route))watchMaps();
      await js('sql-wasm.js');
      const initialize = window.initSqlJs;
      window.initSqlJs = async opts => initialize({...opts,wasmBinary:await read('sql-wasm.wasm')});
    }
    await js(moduleName+'.js');
    let module;
    // A module from the outer realm fails instanceof WebAssembly.Module
    // inside this frame. Clone its code into this realm when supported.
    if(compiled){
      try{
        const local=structuredClone(await compiled);
        if(local instanceof WebAssembly.Module)module=local;
      }catch{ /* Older WebKit builds use the response path. */ }
    }
    if(!module)module=new Response(await read(moduleName+'.wasm'),{headers:{'Content-Type':'application/wasm'}});
    await window.PreviewSwift.init({module});
    if(demo){
      await style('views.css');
      await js('views.js');
      window.renderReference(root,route);
    }
    if (maps) {
      await js('host');
      const release=mode==='pgmaps' && document.documentElement.dataset.storeView;
      await js(release && parent.hasAsset('pgmaps-1.0')?'pgmaps-1.0':'app');
      if(mode==='pgmaps' && destination?.shortcut)await js('shortcuts');
    }
    status.remove();
    if(notify){
      state('opening');
      let ready=!destination.jump;
      try{
        if(destination.jump&&mode==='tcger'){
          await js('launch-uikit');
          ready=await window.launchUIKit(destination.jump);
        }else if(destination.jump&&mode==='pgmaps'){
          await js('launch-map');
          const recipes=JSON.parse(new TextDecoder().decode(await read('map-routes')));
          if(Object.hasOwn(recipes,destination.jump))
            ready=await window.launchMap(recipes[destination.jump],destination,activeMaps);
        }
        if(ready&&(destination.embedded||destination.contents))ready=await painted(root);
        if(ready&&destination.contents)ready=await openContents(Number(destination.chapter));
        else if(ready&&destination.embedded&&destination.chapter)keepReading(root);
      }catch(error){
        ready=false;
        console.warn('Use the listed steps to reach this screen.',error.message);
      }
      state(ready?'ready':'manual');
    }
  } catch(error) {
    state('manual');
    console.error(error);
    status.textContent='Could not start the preview. '+error.message;
    status.dataset.error='true';
  }
})()
