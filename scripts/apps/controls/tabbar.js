import { releaseCurve, sampleDrag, trackStretch } from './motion.js';

// The Swift controller supplies names and selection. Draw the moving plate
// above its canvas so cards remain visible through the backdrop.
const shapes = {
  home: '<path d="M1.4 11.2 11.9 2a1.65 1.65 0 0 1 2.2 0l4 3.5V3.8q0-.8.8-.8h1.6q.8 0 .8.8v4.5l3.3 2.9c1.2 1.15-.2 2.8-1.5 1.8l-1.4-1.2v10q0 1.6-1.6 1.6H15.8v-7q0-.9-1-.9h-3.6q-1 0-1 .9v7H5.9q-1.6 0-1.6-1.6v-10L2.9 13c-1.3 1-2.7-.65-1.5-1.8Z"/>',
  collections: '<path d="M.7 6.2Q.7 3 4 3h5q1.3 0 2.3.9l1.8 1.7H22q3.3 0 3.3 3.2v.25H.7zm0 4.15h24.6v9.1Q25.3 23 22 23H4Q.7 23 .7 19.4Z"/>',
  settings: '<circle cx="13" cy="13" r="9" fill="none" stroke="currentColor" stroke-width="2.15"/>'+
    Array.from({length:12},(_,i)=>'<path transform="rotate('+30*i+' 13 13)" d="M11.6 3.5 12 .7h2l.4 2.8Z"/>').join('')+
    [0,120,240].map(angle=>'<path class="spoke" transform="rotate('+angle+' 13 13)" d="M14.6 12.1 10.8 7.2A6.2 6.2 0 0 1 19.15 12.1Z"/>').join(''),
  contacts:'<path fill-rule="evenodd" d="M13 1a12 12 0 1 0 0 24 12 12 0 1 0 0-24Zm0 5.6a3.7 3.7 0 1 1 0 7.4 3.7 3.7 0 0 1 0-7.4ZM6 19.9c.6-6 13.4-6 14 0a10 10 0 0 1-14 0Z"/>',
  calls:'<path d="M4 2.6Q6 .45 7.5 2.9L10 7q.9 1.45-.6 2.8l-1.1 1c-.7.7.45 2 2.7 4.2s3.55 3.3 4.4 2.6l1.3-1.45q1.1-1.2 2.9-.25l4 2.5q2 1.3 0 3.6c-2.85 3.45-7 3.5-15.4-4.65C.3 9.5.3 5.55 4 2.6"/>',
  chats:'<path d="M10.5 1.7C5 1.7.5 5.9.5 11.05q0 4.1 3.5 7.1c.55.5-.45 2-1.5 3.2q3 .08 5.3-1.5 1.6.4 2.7.4c5.65 0 10.15-4.1 10.15-9.2S16.15 1.7 10.5 1.7Z"/><path d="M21.3 6.75c2.1 5.25-.45 13.9-10.1 14.7q4 2 8.1.8 2.25 1.8 5.2 1.75-1.75-2.1-1.55-3.3c3.5-3.15 4.2-10.55-1.65-13.95Z"/>',
};

export function tabBar(entries, onSelect, name) {
  const root=document.createElement('nav');
  root.setAttribute('aria-label',name);
  root.className='ap-tabs';
  root.dataset.iosMaterial='bar';
  const track = document.createElement('div');
  track.className='ap-tab-track';
  track.setAttribute('role','tablist');
  const lens=document.createElement('div');
  lens.className='ap-tab-lens';
  lens.dataset.iosMaterial='lens';
  lens.dataset.held='false';
  lens.setAttribute('aria-hidden','true');
  track.append(lens);
  root.append(track);
  const n=entries.length;
  root.style.setProperty('--ap-tab-count',String(n));
  let selected=0, drag, motion;
  const tabs=entries.map(({id,title,symbol,badge},i)=>{
    const el=document.createElement('button');
    el.type='button';
    el.dataset.tab=id;
    el.setAttribute('role','tab');
    el.setAttribute('aria-label',title);
    const image=document.createElementNS('http://www.w3.org/2000/svg','svg');
    image.setAttribute('viewBox','0 0 26 26');
    image.setAttribute('aria-hidden','true');
    image.dataset.symbol=symbol ?? id;
    image.innerHTML=shapes[id] || shapes.home;
    const label=document.createElement('span');
    label.textContent=title;
    el.append(image,label);
    if (badge) {
      const flag=document.createElement('b');
      flag.textContent=badge;
      flag.setAttribute('aria-hidden','true');
      el.append(flag);
    }
    el.addEventListener('click',e=>{
      if(e.detail===0 || !('PointerEvent' in window))onSelect(id);
    });
    el.addEventListener('keydown',e=>{
      if(e.metaKey||e.ctrlKey||e.altKey)return;
      const next={Home:0,End:n-1,ArrowRight:(i+1)%n,ArrowLeft:(i+n-1)%n}[e.key];
      if(next===undefined)return;
      e.preventDefault();
      tabs[next].focus({preventScroll:true});
      onSelect(entries[next].id);
    });
    track.append(el);
    return el;
  });
  // Keep this a transform. material.js moves transform-origin with the finger
  // so that raising the lens leaves it centred on every tab.
  const place=index=>lens.style.transform='translate3d('+index*100+'%,0,0)';
  const stretch=trackStretch(lens);
  function update(id, hidden=false) {
    selected=Math.max(0, entries.findIndex(item=>item.id===id));
    tabs.forEach((el,i)=>{
      el.setAttribute('aria-selected',String(i===selected));
      el.tabIndex=i===selected?0:-1;
    });
    root.hidden=hidden;
    if(drag==null)place(selected);
  }
  const position=e=>{
    const {left,width}=track.getBoundingClientRect();
    return Math.max(0,Math.min(n-1,(e.clientX-left)*n/width-.5));
  };
  track.addEventListener('pointerdown',e=>{
    if(drag!=null || !e.isPrimary || e.button!==0)return;
    drag=e.pointerId;
    track.setPointerCapture(drag);
    lens.style.removeProperty('--ap-release');
    motion={lastY:-e.clientX,lastTime:e.timeStamp,velocity:0};
    lens.dataset.held='true';
    place(position(e));
  });
  track.addEventListener('pointermove',e=>{
    if(e.pointerId!==drag)return;
    sampleDrag(motion,-e.clientX,e.timeStamp);
    stretch.move(e.clientX,e.timeStamp);
    place(position(e));
  });
  function finish(e) {
    if(e.pointerId!==drag)return;
    drag=undefined;
    lens.dataset.held='false';
    stretch.reset();
    const from=position(e);
    const b=track.getBoundingClientRect();
    if(e.type==='pointerup' && e.clientY>=b.top-42 && e.clientY<=b.bottom+42) {
      onSelect(entries[Math.round(position(e))].id);
    }
    // Settle with the speed the finger had when it lifted.
    sampleDrag(motion,-e.clientX,e.timeStamp);
    const curve=releaseCurve('lens',(selected-from)*b.width/n,motion.velocity);
    if(curve)lens.style.setProperty('--ap-release',curve);
    place(selected);
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])track.addEventListener(event,finish);
  return {root,update};
}

export function swiftTabs(readSafeTop) {
  const entries=[];
  let controller;
  return {
    // Swift reads this number while laying out a resized canvas. The
    // media query can already match before its change event is dispatched.
    get safeTop(){return readSafeTop();},
    add(id,title,symbol){entries.push({id,title,symbol});},
    bind(action){
      controller=tabBar(entries,action,'TCGer');
      document.body.append(controller.root);
      let start;
      document.addEventListener('pointerdown',e=>{
        start=e.clientX<18 && e.isPrimary && e.button===0 ? {id:e.pointerId,x:e.clientX,y:e.clientY}:undefined;
      },true);
      document.addEventListener('pointerup',e=>{
        if(start?.id===e.pointerId && e.clientX-start.x>75 && Math.abs(e.clientY-start.y)<48)action('back');
        start=undefined;
      },true);
    },
    update(id,hidden){controller?.update(id,hidden);},
  };
}
