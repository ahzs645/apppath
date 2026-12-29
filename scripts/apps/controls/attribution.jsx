import React,{useLayoutEffect,useRef} from 'react';
import {createPortal} from 'react-dom';

// PGMaps draws its own location, route and imagery banners. Keep attribution
// visible under the banners, including after a route or a map style changes.
// Do not introduce a layout pass on every map frame.
const material='[data-testid="glass"],[data-testid="glass-clear"],[data-testid="story-mode"],[data-testid="map-notice"]';
const credits=new Set();
let frame,resize,changes;
function schedule(){
  if(frame)return;
  frame=requestAnimationFrame(()=>{
    frame=undefined;
    const blocks=[...document.querySelectorAll(material)]
      .filter(el=>!el.closest('[aria-hidden="true"],[role=dialog]'))
      .map(el=>el.getBoundingClientRect()).filter(r=>r.height>0 && r.top<innerHeight*.35)
      .sort((a,b)=>a.top-b.top);
    for(const control of credits){
      const box=control.getBoundingClientRect();
      if(!box.width||!box.height)continue;
      const base=box.top-(parseFloat(control.style.getPropertyValue('--credit-shift'))||0);
      let y=base;
      for(const block of blocks){
        if(block.left<box.right && block.right>box.left && block.top<y+box.height+4 &&
          block.bottom>y-4 && block.bottom<innerHeight*.44)y=block.bottom+4;
      }
      const offset=y>base?Math.ceil(y-base)+'px':'';
      if(control.style.getPropertyValue('--credit-shift')!==offset)control.style.setProperty('--credit-shift',offset);
    }
  });
}
export function trackCredits(container){
  const control=container.querySelector('.maplibregl-ctrl-attrib');
  if(!control)return;
  // The comparison has a shared, permanently visible source line
  // (including in expanded mode). Mirror each authentic source credit
  // and link there instead of adding a second banner over the map.
  const owner=window.frameElement;
  if(owner?.showCredits){
    const publish=()=>{
      const row=control.querySelector('.maplibregl-ctrl-attrib-inner');
      if(!row?.textContent.trim())return;
      const nodes=Array.from(row.childNodes,node=>{
        const text=node.textContent;
        return node.tagName==='A' && ['http:','https:'].includes(node.protocol)?{text,href:node.href}:{text};
      });
      if(owner.showCredits(nodes)){
        control.style.setProperty('display','none','important');
        document.documentElement.dataset.externalCredits='true';
      }
    };
    const observer=new MutationObserver(publish);
    observer.observe(control,{childList:true,subtree:true,characterData:true});
    publish();
    return ()=>observer.disconnect();
  }
  if(!credits.size){
    resize=new ResizeObserver(schedule);
    for(const element of document.querySelectorAll(material))resize.observe(element);
    changes=new MutationObserver(records=>{
      let update=false;
      for(const record of records){
        if(record.target.closest?.('.maplibregl-ctrl-attrib')){update=true;continue;}
        for(const key of ['addedNodes','removedNodes']){
          for(const node of record[key]){
            if(node.nodeType!==1||node.tagName==='CANVAS')continue;
            const controls=node.matches(material)?[node]:node.querySelectorAll(material);
            for(const target of controls){
              if(key==='addedNodes')resize.observe(target);
              else resize.unobserve(target);
              update=true;
            }
          }
        }
      }
      if(update)schedule();
    });
    changes.observe(document.getElementById('mobile')||document.body,{childList:true,subtree:true});
    window.addEventListener('resize',schedule);
    document.addEventListener('transitionend',schedule,true);
  }
  credits.add(control);
  resize.observe(control);
  schedule();
  return ()=>{
    credits.delete(control);
    resize.unobserve(control);
    if(!credits.size){
      window.removeEventListener('resize',schedule);
      document.removeEventListener('transitionend',schedule,true);
      cancelAnimationFrame(frame);
      frame=undefined;
      changes.disconnect();resize.disconnect();
      changes=resize=undefined;
    }
  };
}

// Use the current MapLibre instance. The style, enabled data sources and
// credits may have changed since this map was created. Never copy markup.
export function readCredits(container){
  const row=container?.querySelector('.maplibregl-ctrl-attrib-inner');
  const text=row?.textContent.trim()||'Map credits will be available when the map finishes loading.';
  const links=new Map();
  for(const anchor of row?.querySelectorAll('a[href]')||[]){
    try{
      const url=new URL(anchor.href);
      if(['http:','https:'].includes(url.protocol))links.set(url.href,anchor.textContent.trim()||url.hostname);
    }catch{/* The source's text remains visible above the links. */}
  }
  return {text,links:[...links]};
}
export function MapInformation({info,onClose}){
  const ref=useRef(null);
  useLayoutEffect(()=>{
    const dialog=ref.current;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return createPortal(<dialog ref={ref} aria-label="Map information" className="pg-credits"
    onCancel={event=>{event.preventDefault();onClose()}}
    onClick={event=>{if(event.target===ref.current)onClose()}}>
    <div data-ios-material="sheet">
      <h2>Map information</h2>
      <p>{info.text}</p>
      {info.links.map(([href,text])=><a key={href} href={href} target="_blank" rel="noopener noreferrer">{text}</a>)}
      <button type="button" autoFocus onClick={onClose}>Done</button>
    </div>
  </dialog>,document.body);
}
