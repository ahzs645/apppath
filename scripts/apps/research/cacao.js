import {WASI, File, OpenFile, ConsoleStdout} from '@bjorn3/browser_wasi_shim';

// One isolated Cacao view graph per iframe. The Swift module owns layout,
// event routing and model updates. JavaScript draws the SVG and measures
// browser fonts. No per-button handlers or coordinates from a recording.
window.mountCacao=async (host, route, bytes)=>{
  const wasi=new WASI(['AppPath'],[],[
    new OpenFile(new File([])),
    ConsoleStdout.lineBuffered(s=>console.debug(s)),
    ConsoleStdout.lineBuffered(s=>console.warn(s))
  ],{debug:false});
  const canvas=document.createElement('canvas').getContext('2d');
  const cache=new Map();
  const decoder=new TextDecoder();
  const utf8=(start,size)=>decoder.decode(new Uint8Array(api.memory.buffer,start,size));
  const measure=(start,count,size,weight)=>{
    const text=utf8(start,count), font=weight+' '+size+'px system-ui,sans-serif';
    const key=font+'|'+text;
    if(!cache.has(key)){
      if(cache.size>4096)cache.clear();
      canvas.font=font;
      cache.set(key,canvas.measureText(text).width);
    }
    return cache.get(key);
  };
  const {instance}=await WebAssembly.instantiate(bytes,{
    wasi_snapshot_preview1:wasi.wasiImport,apppath:{measure}
  });
  wasi.initialize(instance);
  const api=instance.exports;
  api.labStart(route==='cards'?1:0);
  host.style.cssText='user-select:none;-webkit-user-select:none;touch-action:pan-y;cursor:default';
  const focus=document.createElement('style');
  focus.textContent='svg [role=button]:focus-visible{outline:2px solid #086db6;outline-offset:2px;fill:#208af212}';
  document.head.append(focus);
  function draw(){
    const size=api.labDraw(), start=api.labBytes();
    if(!size || !start)throw Error('The Swift graph returned an empty drawing');
    const svg=new DOMParser().parseFromString(utf8(start,size),'image/svg+xml').documentElement;
    if(svg.localName!=='svg')throw Error('Could not read the drawing');
    svg.setAttribute('role','group');
    svg.setAttribute('aria-label',route==='cards'?'TCGer sample collection':'Shared SwiftUI test');
    const omitted=svg.querySelector('metadata')?.textContent || '';
    host.dataset.omitted=omitted;
    host.replaceChildren(svg);
  }
  function coords(event){
    const r=host.getBoundingClientRect();
    return [(event.clientX-r.x)*402/r.width,(event.clientY-r.y)*874/r.height];
  }
  host.addEventListener('click',event=>{
    api.labTap(...coords(event));
    draw();
  });
  host.addEventListener('keydown',event=>{
    if(!['Enter',' '].includes(event.key) || !event.target.matches('[role="button"]'))return;
    event.preventDefault();
    const active=event.target;
    const index=[...host.querySelectorAll('[role="button"]')].indexOf(active);
    const label=active.getAttribute('aria-label');
    const r=active.getBBox();
    api.labTap(r.x+r.width/2,r.y+r.height/2);
    draw();
    const buttons=[...host.querySelectorAll('[role="button"]')];
    const next=buttons[index]?.getAttribute('aria-label')===label?buttons[index]:buttons[0];
    next?.focus({preventScroll:true});
  });
  host.addEventListener('wheel',event=>{
    const delta=event.deltaY*(event.deltaMode===1?18:event.deltaMode===2?874:1);
    if(api.labScroll(...coords(event),delta)) {
      event.preventDefault();
      draw();
    }
  },{passive:false});
  draw();
};
