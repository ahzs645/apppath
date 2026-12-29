// Test helper. Observe MapLibre before the Expo bundle starts. A visible
// project title can precede the boundary data and the camera animation by
// several seconds. Keep this instrumentation out of the published app.
export async function observeMaps(page, includeFrames = false) {
  await page.addInitScript((visitFrames) => {
    if (!visitFrames && window !== window.top) return;
    const seen = [];
    let library;
    Object.defineProperty(window, 'maplibregl', {
      configurable: true,
      get() { return library; },
      set(value) {
        library = value;
        if (!value?.Map) return;
        const Original = value.Map;
        value.Map = class extends Original {
          constructor(...args) {
            super(...args);
            const state = {map:this,changed:performance.now(),idle:0};
            seen.push(state);
            const changed=()=>{state.changed=performance.now();};
            for(const type of ['movestart','moveend','style.load','sourcedataloading','resize'])
              this.on(type,changed);
            this.on('idle',()=>{state.idle=performance.now();});
          }
        };
      }
    });
    // A comparison reader keeps the full-size map mounted behind an
    // opaque progress view while it prepares the two visible maps.
    window.previewBusy = () => [...document.querySelectorAll('[role="progressbar"]')].some(el=>{
      const r=el.getBoundingClientRect();
      return r.width>=innerWidth/2 && r.height>45 && r.bottom>0 && r.top<innerHeight;
    });
    window.readPreviewMaps = (count=false) => seen
      .filter(({map})=>map.getCanvas()?.isConnected)
      .map(({map,changed,idle})=>{
        const ready = idle >= changed && !map.isMoving() && map.areTilesLoaded() && map.isStyleLoaded();
        const result = {ready,quiet:Math.round(performance.now()-changed)};
        if(count){
          result.zoom=Math.round(map.getZoom()*100)/100;
          const features=map.queryRenderedFeatures();
          result.features=features.length;
          result.overlays=features.filter(f=>!['openmaptiles','ne2_shaded'].includes(f.source)).length;
          result.sources=Object.keys(map.getStyle()?.sources || {}).length;
        }
        return result;
      });
    // Read-only probes for the action tests. Query the top painted frame
    // and return viewport points. No map instance leaves this closure.
    const active=()=>seen.findLast(({map})=>map.getCanvas()?.isConnected)?.map;
    window.previewWellLayers=()=>{
      const map=active();
      if(!map||!map.isStyleLoaded())return;
      const layers=map.getStyle().layers;
      const points=layers.filter(layer=>layer.id.startsWith('map-points-'));
      if(!points.length)return;
      const visible=layer=>layer.layout?.visibility!=='none';
      return {heat:layers.some(layer=>layer.id==='well-density'&&visible(layer)),points:points.some(visible)};
    };
    window.previewCamera=()=>{
      const map=active();
      if(!map)return null;
      const {lat,lng}=map.getCenter();
      return {lat,lng,zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing(),
        bounds:map.getBounds().toArray(),moving:map.isMoving()};
    };
    window.previewTerrain=()=>{
      const map=active();
      if(!map)return null;
      const terrain=map.getTerrain();
      const source=terrain && map.getStyle()?.sources?.[terrain.source];
      // GL JS includes exaggeration in queryTerrainElevation. Keep both
      // the rendered height and the underlying ground measurement.
      const elevation=terrain ? map.queryTerrainElevation(map.getCenter()) : null;
      const exaggeration=terrain ? terrain.exaggeration ?? 1 : null;
      const groundMeters=Number.isFinite(elevation) && Number.isFinite(exaggeration) && exaggeration>0
        ? elevation/exaggeration : null;
      return {source:terrain?.source,sourceType:source?.type,
        encoding:source?.encoding ?? (terrain && map.getSource(terrain.source)?.encoding),
        elevation,exaggeration,groundMeters,...window.previewCamera()};
    };
    // Derive screen coordinates from a real, rendered indoor feature, then
    // confirm its hitbox before the driver sends a touch through the app.
    window.previewCampus=()=>{
      const map=active();
      if(!map?.getSource('campus-grounds'))return null;
      const layers=map.getStyle().layers.filter(l=>l.source==='campus-grounds').map(l=>l.id);
      return {
        roads: map.getLayoutProperty('campus-roads','visibility'),
        paths: map.getLayoutProperty('campus-paths','visibility'),
        targets: map.getLayoutProperty('campus-path-targets','visibility'),
        groundLayers: layers.length,
        painted: map.queryRenderedFeatures({layers}).length,
      };
    };
    window.previewFloor=(room)=>{
      const map=active();
      if(!map?.getLayer('unbc-floor-rooms') || map.isMoving())return null;
      const layers=map.getLayersOrder().filter(id=>id.startsWith('unbc-floor-')||id==='unbc-plan-selection');
      const canvas=map.getCanvas(), rect=canvas.getBoundingClientRect();
      const width=canvas.clientWidth,height=canvas.clientHeight;
      const order=map.getLayersOrder().filter(id=>['unbc-floor-rooms','unbc-floor-volumes','unbc-plan-selection'].includes(id));
      const features=map.queryRenderedFeatures({layers});
      // Tiles and the fill, extrusion and selection layers can repeat the
      // same room. PGMaps uses properties.id, even for shared footprints.
      const isKind=(f,kind)=>f.properties?.kind===kind && typeof f.properties.id==='string' && f.properties.id.length>0;
      const idsOf=list=>[...new Set(list.map(f=>f.properties.id))];
      const rooms=features.filter(f=>isKind(f,'room'));
      const labels=features.filter(f=>isKind(f,'label'));
      const volumes=map.getLayoutProperty('unbc-floor-volumes','visibility');
      const selected=idsOf(rooms.filter(f=>f.layer?.id==='unbc-plan-selection'));
      const info={order,volumes,rooms:idsOf(rooms).length,labels:idsOf(labels).length,
        roomFeatures:rooms.length,labelFeatures:labels.length,selected};
      if(!rect.width||!rect.height||!width||!height)return info;
      // Locate a particular painted label before the optional WebGL
      // floor takes over. Keep all tile copies until one is tappable.
      const targets=room?labels.filter(f=>f.properties.id===room):[...labels,...rooms];
      for(const feature of targets){
        const polygon=feature.geometry.type==='Polygon'?feature.geometry.coordinates[0]:null;
        const at=polygon ? polygon[0] : feature.geometry.type==='Point'?feature.geometry.coordinates:null;
        if(!at)continue;
        const pt=map.project(at);
        const x=Math.round(pt.x),y=Math.round(pt.y);
        if(x<24||y<235||x>width-24||y>height-225)continue;
        const left=Math.round(rect.left+x*rect.width/width),top=Math.round(rect.top+y*rect.height/height);
        if(document.elementFromPoint(left,top)!==canvas)continue;
        // Check the exact integer touch the driver will send, including
        // a CSS-scaled phone. floorPick prefers labels over room fills.
        const px=(left-rect.left)*width/rect.width,py=(top-rect.top)*height/rect.height;
        const hits=map.queryRenderedFeatures([[px-5,py-5],[px+5,py+5]],{layers});
        const ids=idsOf(hits.filter(f=>isKind(f,'room')||isKind(f,'label')));
        const hitLabels=idsOf(hits.filter(f=>isKind(f,'label')));
        const {id,kind,text}=feature.properties;
        const clearLabel=hitLabels.length===1 && hitLabels[0]===id;
        const clearFill=!hitLabels.length && ids.length===1 && ids[0]===id;
        if(kind==='label' ? !clearLabel : !clearFill)continue;
        const point={x:left,y:top,id,ids};
        if(room){
          point.label=text;
          point.building=!!map.getLayer('campus-buildings') &&
            map.queryRenderedFeatures([px,py],{layers:['campus-buildings']}).length>0;
        }
        return {...info,point};
      }
      return info;
    };
    window.previewGridPoint=()=>{
      const map=active();
      if(!map||map.isMoving()||!map.isStyleLoaded())return;
      const layers=map.getStyle().layers.filter(l=>/^canue-grid-.*-cells$/.test(l.id)
        &&Number(map.getPaintProperty(l.id,'fill-opacity'))>0.01).map(l=>l.id);
      if(!layers.length)return;
      const canvas=map.getCanvas();
      const rect=canvas.getBoundingClientRect();
      // A projected centroid may be in the ocean or behind a sheet. Only
      // offer a point where a visible cell is actually hit by this finger.
      // The urban grids are tiny, disconnected patches at province scale.
      // Search small screen regions, then confirm a hit on the specific
      // polygon. This also works when the host scales the phone with CSS.
      const sx=canvas.clientWidth/rect.width,sy=canvas.clientHeight/rect.height;
      for(const fy of [.56,.5,.62,.44,.38,.32,.26,.68,.74,.80,.19])for(const fx of [.76,.5,.64,.38,.88,.26,.14]){
        const x=Math.round(rect.left+rect.width*fx),y=Math.round(rect.top+rect.height*fy);
        if(document.elementFromPoint(x,y)!==canvas)continue;
        const px=(x-rect.left)*sx,py=(y-rect.top)*sy;
        const hits=map.queryRenderedFeatures([px,py],{layers});
        if(hits.length)return {x,y,layer:hits[0].layer.id};
        const near=map.queryRenderedFeatures([[px-22,py-22],[px+22,py+22]],{layers});
        for(const f of near.slice(0,8)){
          const {type,coordinates}=f.geometry;
          const ring=type==='Polygon'?coordinates[0]:type==='MultiPolygon'?coordinates[0][0]:[];
          if(ring.length<4)continue;
          const points=ring.slice(1).map(ll=>map.project(ll));
          const cx=Math.round(rect.left+points.reduce((v,p)=>v+p.x,0)/points.length/sx);
          const cy=Math.round(rect.top+points.reduce((v,p)=>v+p.y,0)/points.length/sy);
          if(document.elementFromPoint(cx,cy)!==canvas)continue;
          if(map.queryRenderedFeatures([(cx-rect.left)*sx,(cy-rect.top)*sy],{layers}).length)
            return {x:cx,y:cy,layer:f.layer.id};
        }
      }
    };
  },includeFrames);
}

// The outer page has already loaded when either phone inserts its canvas.
// Wait for a painted map inside that phone, including layers added after
// the first style's idle event. Some WebKit srcdoc frames skip init scripts.
export async function waitForMap(frame,timeoutMs=32000){
  const canvas=frame.locator('.maplibregl-canvas').first();
  await canvas.waitFor({timeout:30000});
  return canvas.evaluate(async(_canvas,limit)=>{
    if(!window.readPreviewMaps){
      await new Promise(resolve=>setTimeout(resolve,5500));
      return null;
    }
    const start=performance.now();
    while(performance.now()-start<limit){
      const maps=window.readPreviewMaps();
      if(maps.length&&maps.every(m=>m.ready&&m.quiet>800)){
        const details=window.readPreviewMaps(true);
        if(details.some(m=>m.overlays>0))return details;
      }
      await new Promise(resolve=>setTimeout(resolve,270));
    }
    return window.readPreviewMaps(true);
  },timeoutMs);
}

export async function settleMaps(page, route, timeoutScale=1) {
  const project = route.startsWith('project-');
  const expectMap=project || route.startsWith('mode-') || route==='explore' || route==='forecast';
  if(route.startsWith('online-'))return {maps:[],workspace:true};
  const progress = await page.waitForFunction(({expectMap,project})=>{
    const maps=window.readPreviewMaps();
    if(expectMap && (!maps.length || window.previewBusy()))return false;
    if(maps.some(m=>!m.ready || m.quiet<450))return false;
    // Wait for the app to replace the old catalogue's map. Its first idle
    // event commonly arrives while the new reader still says Loading.
    const top=document.body.innerText.slice(0,320);
    if((project || expectMap) && /Loading…|Loading\.\.\./i.test(top))return false;
    return true;
  },{project,expectMap},{timeout:(expectMap?26000:8000)*timeoutScale,polling:220})
    .then(()=>true,e=>{if(e.name==='TimeoutError')return false;throw e;});
  // Some projects request their thematic layer only after a successful
  // basemap paint. Allow a second readiness cycle when the first idle had
  // only map tiles. Raster and HTML overlays can legitimately report zero.
  if(project && progress && await page.evaluate(()=>window.readPreviewMaps(true).every(m=>!m.overlays))) {
    await page.waitForFunction(()=>{
      const maps=window.readPreviewMaps();
      return maps.length && !window.previewBusy() && maps.every(m=>m.ready && m.quiet>450)
        && (maps.every(m=>m.quiet>8500) || window.readPreviewMaps(true).some(m=>m.overlays));
    },null,{timeout:15500*timeoutScale,polling:480}).catch(e=>{if(e.name!=='TimeoutError')throw e;});
  }
  // Keep the first fully painted frame, including any marker fade-in.
  await page.waitForTimeout(420);
  const inspect=()=>page.evaluate(()=>({
    maps:window.readPreviewMaps(true),
    loading:window.previewBusy() || /Loading…|Loading\.\.\.|Opening (UNBC|floor)…/i.test(document.body.innerText.slice(0,650)),
  }));
  let result=await inspect();
  // A second source can arrive *after* the first idle event, especially for
  // climate grids. Avoid saving the base tiles while that source is painting.
  // A sheet or catalogue can leave the previous map visible underneath.
  // Let it settle too, even when a canvas isn't required on that route.
  if((expectMap || result.maps.length) && (result.loading || result.maps.some(m=>!m.ready))){
    await page.waitForFunction(()=>{
      const maps=window.readPreviewMaps();
      return maps.length && !window.previewBusy() && maps.every(m=>m.ready && m.quiet>=1250);
    },null,{timeout:12500*timeoutScale,polling:250}).catch(e=>{if(e.name!=='TimeoutError')throw e;});
    await page.waitForTimeout(380);
    result=await inspect();
  }
  if(result.loading || result.maps.some(m=>!m.ready))result.review=true;
  if(expectMap && (!result.maps.length || result.maps.every(m=>!m.features)))result.review=true;
  return result;
}
