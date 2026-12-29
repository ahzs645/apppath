// Test-only observer for the in-memory Sample loops archive. Keep the actual
// MapLibre instance private. All changes come from touches in pg-gestures.
export async function observeTrailMap(page){
  await page.addInitScript(()=>{
    if(window!==window.top)return;
    const maps=[];
    let library;
    Object.defineProperty(window,'maplibregl',{
      configurable:true,
      get(){return library},
      set(value){
        library=value;
        if(!value?.Map)return;
        const Original=value.Map;
        value.Map=class extends Original{
          constructor(...args){super(...args);maps.push(this)}
        };
      }
    });
    window.previewTrailMap=()=>{
      const map=maps.findLast(m=>m.getCanvas()?.isConnected&&m.getSource('mini-app'));
      if(!map||map.isMoving()||!map.isStyleLoaded()||!map.areTilesLoaded())return;
      const style=map.getStyle();
      const line=id=>{
        const layer=style.layers.find(l=>l.id===id&&l.layout?.visibility!=='none');
        const data=style.sources[layer?.source]?.data;
        return data?.coordinates??data?.geometry?.coordinates;
      };
      const route=line('loop-path');
      if(!route?.length)return;
      const selected=line('loop-selected'),excluded=line('loop-excluded');
      const canvas=map.getCanvas(),rect=canvas.getBoundingClientRect();
      const project=coords=>map.project(coords);
      // Find an exposed segment of Aspen Ridge on the northeast arc of
      // Loop 2. The route is refitted on every search, so use its geometry
      // and verify a rendered hit instead of tapping a fixed screen point.
      const points=route.map(project);
      const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
      const x0=.43*Math.min(...xs)+.57*Math.max(...xs);
      const y0=.94*Math.min(...ys)+.06*Math.max(...ys);
      const candidates=points.slice(1).map((b,i)=>{
        const a=points[i],x=(a.x+b.x)/2,y=(a.y+b.y)/2;
        return {x,y,d:Math.hypot(x-x0,y-y0)};
      }).sort((a,b)=>a.d-b.d);
      let tap;
      for(const p of candidates){
        const x=Math.round(rect.left+p.x*rect.width/canvas.clientWidth);
        const y=Math.round(rect.top+p.y*rect.height/canvas.clientHeight);
        if(document.elementFromPoint(x,y)!==canvas)continue;
        const local=[(x-rect.left)*canvas.clientWidth/rect.width,(y-rect.top)*canvas.clientHeight/rect.height];
        const hits=map.queryRenderedFeatures(local).map(f=>f.layer.id);
        if(!hits.includes('loop-path'))continue;
        tap={x,y,highlighted:hits.includes('loop-selected')};
        break;
      }
      return {route,selected,excluded,tap};
    };
  });
}
