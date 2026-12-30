// WebKit can parse backdrop-filter without applying its SVG lens. Sample
// only the area behind a control. Controls on one map share a single 1x
// copy per frame, before GL discards its back buffer.
// Nothing reads pixels back to JS, creates a URL, or copies text into the DOM.
export function mapBacking(){
  const members=new Set();
  const copy=document.createElement('canvas');
  const ctx=copy.getContext('2d',{alpha:false});
  let source,frame;
  function render(painters){
    // PGMaps deliberately keeps the map and both library lists mounted.
    // Only the list in front should pass through the glass above it.
    const selected=document.querySelector('.pg-tabs [aria-selected="true"]')?.dataset.testid;
    // Closing a story can expose a pushed list above Explore without a
    // tab change. Background pages are kept mounted with aria-hidden.
    const page=Array.from(document.querySelectorAll('[data-ios-page=pushed]')).find(el=>
      !el.closest('[aria-hidden=true]') && el.getClientRects().length);
    if(page){
      for(const paint of painters)paint(null,page,'page');
      return;
    }
    if(selected==='current-maps'||selected==='current-saved'){
      for(const paint of painters)paint(null,null,selected.slice(8));
      return;
    }
    if(!source?.isConnected){
      for(const paint of painters)paint(null);
      return;
    }
    const bounds=source.getBoundingClientRect();
    for(const paint of painters)paint(copy,bounds);
  }
  function refresh(){
    frame=0;
    render(members);
  }
  function schedule(){
    if(!frame)frame=requestAnimationFrame(refresh);
  }
  // An idle MapLibre canvas has already discarded its back buffer. Ask
  // for a new frame when sampling resumes, or a covering map goes away.
  function requestMapFrame(){
    if(members.size)window.dispatchEvent(new Event('apppath-map-repaint'));
  }
  function update(canvas,detached){
    if(detached){
      if(source===canvas){
        source=undefined;
        requestMapFrame();
        schedule();
      }
      return;
    }
    if(!ctx||!members.size||!canvas?.isConnected||!canvas.width||!canvas.height)return;
    const r=canvas.getBoundingClientRect();
    // Exclude thumbnails and mini maps in the library and story sheets.
    if(r.width<innerWidth*.8||r.height<innerHeight*.45||r.right<=0||r.left>=innerWidth||r.bottom<=0||r.top>=innerHeight)return;
    // Explorer can finish loading tiles beneath a full-screen mini map.
    // Check paint order only when two maps compete for the same glass.
    if(source!==canvas&&source?.isConnected){
      const s=source.getBoundingClientRect();
      const left=Math.max(0,r.left,s.left),right=Math.min(innerWidth,r.right,s.right);
      const top=Math.max(0,r.top,s.top),bottom=Math.min(innerHeight,r.bottom,s.bottom);
      if(right>left&&bottom>top){
        const front=document.elementsFromPoint((left+right)/2,(top+bottom)/2)
          .find(el=>el===source||el===canvas);
        if(front===source)return;
      }
    }
    source=canvas;
    const w=Math.min(1200,Math.ceil(r.width)),h=Math.min(1500,Math.ceil(r.height));
    if(copy.width!==w)copy.width=w;
    if(copy.height!==h)copy.height=h;
    ctx.drawImage(source,0,0,w,h);
    cancelAnimationFrame(frame);
    refresh();
  }
  window.appPathMapFrame=update;
  document.addEventListener('animationend',schedule,true);
  document.addEventListener('transitionend',schedule,true);
  document.addEventListener('scroll',schedule,true);
  window.addEventListener('apppath-page',schedule);
  return {
    add(paint){
      members.add(paint);
      // A change of width or corner radius replaces the sheet filter
      // during a drag. Seed it from the last valid map before the browser
      // can show one frame of unblurred labels through the new surface.
      if(source?.isConnected)render([paint]);
      if(members.size===1)requestMapFrame();
      schedule();
      return ()=>{
        members.delete(paint);
        // The map can move while Reduce Transparency is on. Never reuse
        // the last picture on the next subscription.
        if(!members.size)source=undefined;
      };
    },
    schedule,
    stop(){
      cancelAnimationFrame(frame);
      document.removeEventListener('animationend',schedule,true);
      document.removeEventListener('transitionend',schedule,true);
      document.removeEventListener('scroll',schedule,true);
      window.removeEventListener('apppath-page',schedule);
      if(window.appPathMapFrame===update)delete window.appPathMapFrame;
      members.clear();
      source=undefined;
      copy.width=0;
    }
  };
}

// Under a floating sheet the background includes the map's own tool
// buttons and tab bar. On WebKit ports without a compositor backdrop, draw
// their actual live geometry into the same offscreen sample. Scrolling,
// tab changes and map moves all invalidate this sample together.
const paths=new WeakMap();
function sampleControls(ctx, box, dark, intersects){
  const visible=el=>!el.closest('[aria-hidden=true]:not(.pg-platter)') &&
    el.checkVisibility?.({opacityProperty:true,visibilityProperty:true})!==false;
  const area=(r,radius,color)=>{
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.roundRect(r.left-box.left,r.top-box.top,r.width,r.height,radius);
    ctx.fill();
  };
  const fill=dark?'rgba(72,72,77,.86)':'rgba(249,249,250,.75)';
  for(const control of document.querySelectorAll('#mobile [data-testid=glass],#mobile .pg-tabs')){
    const r=control.getBoundingClientRect();
    if(!r.width || !r.height || !intersects(r) || !visible(control))continue;
    area(r,parseFloat(getComputedStyle(control).borderTopLeftRadius)||0,fill);
    const selector=control.querySelector('.pg-selector');
    if(selector)area(selector.getBoundingClientRect(),32,getComputedStyle(selector).backgroundColor);
    for(const item of control.querySelectorAll('img[data-symbol],canvas[data-uikit=UILabel],svg[data-symbol]')){
      const icon=item.getBoundingClientRect();
      if(!icon.width||!icon.height|| !intersects(icon))continue;
      const x=icon.left-box.left,y=icon.top-box.top;
      if(item instanceof SVGSVGElement){
        ctx.save();
        ctx.translate(x,y);
        ctx.scale(icon.width/item.viewBox.baseVal.width,icon.height/item.viewBox.baseVal.height);
        ctx.fillStyle=ctx.strokeStyle=getComputedStyle(item).color;
        ctx.lineCap=ctx.lineJoin='round';
        for(const path of item.querySelectorAll('path')){
          const d=path.getAttribute('d');
          if(!d)continue;
          if(paths.get(path)?.d!==d)paths.set(path,{d,shape:new Path2D(d)});
          const {shape}=paths.get(path);
          if(path.getAttribute('fill')==='none'){
            ctx.lineWidth=Number(path.getAttribute('stroke-width'))||1;
            ctx.stroke(shape);
          }else ctx.fill(shape,'evenodd');
        }
        ctx.restore();
      }else if(item instanceof HTMLCanvasElement ? item.width&&item.height : item.complete&&item.naturalWidth&&item.src.startsWith('data:')){
        ctx.drawImage(item,x,y,icon.width,icon.height);
      }
    }
  }
}

export function sampleBackdrop(el, filter, dark, backing) {
  const clip=document.createElement('span');
  clip.className='ap-frost';
  clip.setAttribute('aria-hidden','true');
  clip.hidden=true;
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  if(!ctx)return ()=>{};
  canvas.width=el.offsetWidth;
  canvas.height=el.offsetHeight;
  canvas.style.filter='saturate(var(--ios-saturation)) blur(.55px) url("#'+filter.id+'")';
  clip.append(canvas);
  el.prepend(clip);

  const page=document.getElementById('app');
  const chat=document.querySelector('.chat-demo');
  const platter=el.classList.contains('pg-platter');
  const floor=el.dataset.iosSurface==='floor';
  const dialog=el.closest('dialog.pg-credits');
  const sheet=el.classList.contains('pg-sheet');
  function paint(surface,bounds,library){
    if(!el.isConnected||el.hidden)return;
    if(surface===null&&!(platter&&library)){
      clip.hidden=true;
      delete clip.dataset.source;
      return;
    }
    const box=el.getBoundingClientRect();
    if(!box.width||!box.height)return;
    // Use CSS coordinates even when the preview or a parent is scaled.
    const intersects=r=>r.top<box.bottom&&r.bottom>box.top&&r.right>box.left&&r.left<box.right;
    if(surface&&(!(surface instanceof HTMLCanvasElement)||!surface.width||!surface.height||
      !intersects(bounds||surface.getBoundingClientRect()))){
      clip.hidden=true;
      return;
    }
    if(canvas.width!==el.offsetWidth)canvas.width=el.offsetWidth;
    if(canvas.height!==el.offsetHeight)canvas.height=el.offsetHeight;
    ctx.setTransform(canvas.width/box.width,0,0,canvas.height/box.height,0,0);
    ctx.fillStyle=dark?'#19191c':library?'#f2f2f7':'white';
    ctx.fillRect(0,0,box.width,box.height);
    if(library){
      const root=library==='page'?bounds:el.closest('[data-testid^="map-tabs-"]')?.previousElementSibling;
      for(const item of root?.querySelectorAll('canvas[data-uikit]')||[]){
        const r=item.getBoundingClientRect();
        if(!intersects(r)||!r.width||!r.height||!item.width||!item.height)continue;
        if(item.parentElement.closest('[aria-hidden=true]') ||
          item.checkVisibility?.({opacityProperty:true,visibilityProperty:true})===false)continue;
        ctx.drawImage(item,r.left-box.left,r.top-box.top,r.width,r.height);
      }
    }else if(surface){
      const r=bounds||surface.getBoundingClientRect();
      ctx.drawImage(surface,r.left-box.left,r.top-box.top,r.width,r.height);
      // MapLibre positions the campus badges above its WebGL canvas.
      // Include their painted backgrounds and numbers in the floor glass.
      if(floor){
        for(const item of document.querySelectorAll('#mobile .maplibregl-marker canvas[data-uikit]')){
          if(!item.width||!item.height||item.parentElement.closest('[aria-hidden=true]'))continue;
          const rect=item.getBoundingClientRect();
          if(rect.width&&rect.height&&intersects(rect))
            ctx.drawImage(item,rect.left-box.left,rect.top-box.top,rect.width,rect.height);
        }
      }
      if(sheet)sampleControls(ctx,box,dark,intersects);
      // A dialog's backdrop is above the map, below the glass panel.
      if(dialog){
        ctx.fillStyle=getComputedStyle(dialog,'::backdrop').backgroundColor;
        ctx.fillRect(0,0,box.width,box.height);
      }
    }else if(chat){
      // RN Web draws the text runs on separate canvases. Reuse their
      // contents, container geometry and avatar gradient at scroll time.
      for(const item of chat.querySelectorAll('[data-ios-gradient],canvas[data-uikit="UILabel"]')){
        const r=item.getBoundingClientRect();
        if(!intersects(r)||!r.width||!r.height)continue;
        const x=r.left-box.left,y=r.top-box.top;
        if(item instanceof HTMLCanvasElement){
          if(item.width&&item.height)ctx.drawImage(item,x,y,r.width,r.height);
        }else{
          const [a,b]=item.dataset.iosGradient.split(' ');
          const gradient=ctx.createLinearGradient(0,y,0,y+r.height);
          gradient.addColorStop(0,a);
          gradient.addColorStop(1,b);
          ctx.fillStyle=gradient;
          ctx.beginPath();
          ctx.arc(x+r.width/2,y+r.height/2,r.width/2,0,Math.PI*2);
          ctx.fill();
        }
      }
    }else return;
    clip.dataset.source=library||(chat?'list':backing?'map':'canvas');
    clip.hidden=false;
  }
  let frame;
  const refresh=()=>{
    if(!frame)frame=requestAnimationFrame(()=>{
      frame=undefined;
      if(chat)paint();
      else if(window.__swiftuiwebGL?.using!=='webgl') {
        const source=page?.querySelector('canvas:not(.maplibregl-canvas)');
        if(source&&!source.closest('.ap-frost')&&el.classList.contains('ap-tabs'))paint(source);
      }
    });
  };
  let observer,remove;
  if(backing){
    remove=backing.add(paint);
    if(platter){
      const host=el.closest('[data-testid^="map-tabs-"]');
      if(host){
        // Track the compact/expanded transform as well as the selected
        // item, which can change while the underlying map is idle.
        observer=new MutationObserver(backing.schedule);
        observer.observe(host,{attributes:true,subtree:true,attributeFilter:['data-testid','aria-selected','style']});
      }
    }
  }else if(chat){
    observer=new MutationObserver(refresh);
    observer.observe(chat,{childList:true,subtree:true,characterData:true});
    chat.addEventListener('scroll',refresh,true);
  }else window.appPathBarFrame=paint;
  if(!backing)refresh();
  return ()=>{
    remove?.();
    cancelAnimationFrame(frame);
    observer?.disconnect();
    chat?.removeEventListener('scroll',refresh,true);
    if(window.appPathBarFrame===paint)delete window.appPathBarFrame;
    clip.remove();
  };
}
