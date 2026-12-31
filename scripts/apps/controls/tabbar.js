import { profiles, releaseCurve, sampleDrag, springCurve, trackStretch } from './motion.js';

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
  const tabs=entries.map(({id,title,symbol,shape,badge},i)=>{
    const el=document.createElement('button');
    el.type='button';
    el.dataset.tab=id;
    el.setAttribute('role','tab');
    el.setAttribute('aria-label',title);
    const image=document.createElementNS('http://www.w3.org/2000/svg','svg');
    image.setAttribute('viewBox','0 0 26 26');
    image.setAttribute('aria-hidden','true');
    image.dataset.symbol=symbol ?? id;
    image.innerHTML=shape || shapes[id] || shapes.home;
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
      const ahead=(i+1)%n, back=(i+n-1)%n;
      const next={Home:0,End:n-1,ArrowDown:ahead,ArrowUp:back,
        ArrowRight:turned()?back:ahead,ArrowLeft:turned()?ahead:back}[e.key];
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
  // Neighbours overlap by 8 pt, so each stands 8 pt less than its width along.
  const overlap=8;
  const turned=()=>getComputedStyle(root).direction==='rtl';
  // On iPhone Duo the bar stands at the side and its tabs don't overlap.
  const upright=()=>!!document.documentElement.dataset.rail;
  // The tab that a held lens is over.
  const under=index=>tabs.forEach((el,i)=>el.toggleAttribute('data-under',i===index));
  const place=index=>{
    if(upright())return void(lens.style.transform='translate3d(0,'+index*100+'%,0)');
    const along=turned()?-index:index;
    lens.style.transform='translate3d(calc('+along*100+'% - '+along*overlap+'px),0,0)';
  };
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
  const finger=e=>upright()?-e.clientY:-e.clientX;
  window.addEventListener('apppath-insets',()=>{
    minimize(false);
    track.setAttribute('aria-orientation',upright()?'vertical':'horizontal');
    if(drag==null)place(selected);
  });
  const position=e=>{
    const {left,right,width,top,height}=track.getBoundingClientRect();
    if(upright())return Math.max(0,Math.min(n-1,(e.clientY-top)*n/height-.5));
    const along=turned()?right-e.clientX:e.clientX-left;
    return Math.max(0,Math.min(n-1,(along-overlap/2)*n/(width-overlap)-.5));
  };
  track.addEventListener('pointerdown',e=>{
    if(drag!=null || !e.isPrimary || e.button!==0)return;
    drag=e.pointerId;
    track.setPointerCapture(drag);
    lens.style.removeProperty('--ap-release');
    motion={lastY:finger(e),lastTime:e.timeStamp,velocity:0};
    // The bar grows from the finger, so the lens stays under it.
    const {left,top}=root.getBoundingClientRect();
    root.style.transformOrigin=(e.clientX-left)+'px '+(e.clientY-top)+'px';
    lens.dataset.held='true';
    place(position(e));
    under(Math.round(position(e)));
  });
  track.addEventListener('pointermove',e=>{
    if(e.pointerId!==drag)return;
    sampleDrag(motion,finger(e),e.timeStamp);
    if(!upright())stretch.move(e.clientX,e.timeStamp);
    place(position(e));
    under(Math.round(position(e)));
  });
  function finish(e) {
    if(e.pointerId!==drag)return;
    drag=undefined;
    lens.dataset.held='false';
    under();
    stretch.reset();
    const from=position(e);
    const b=track.getBoundingClientRect();
    const near=upright()?e.clientX>=b.left-42 && e.clientX<=b.right+42:
      e.clientY>=b.top-42 && e.clientY<=b.bottom+42;
    if(e.type==='pointerup' && near) {
      onSelect(entries[Math.round(position(e))].id);
    }
    // Settle with the speed the finger had when it lifted.
    sampleDrag(motion,finger(e),e.timeStamp);
    const pitch=(upright()?b.height:b.width-overlap)/n;
    const curve=releaseCurve('lens',(selected-from)*pitch,motion.velocity);
    if(curve)lens.style.setProperty('--ap-release',curve);
    place(selected);
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])track.addEventListener(event,finish);

  // tabBarMinimizeBehavior. The bar closes over the selected symbol, which
  // slides to the leading edge, and a round piece of glass takes its place.
  // Clipping keeps the bar's size, so its lens texture is never rebuilt.
  const small=document.createElement('button');
  small.type='button';
  small.className='ap-tab-small';
  small.dataset.iosMaterial='regular';
  small.dataset.iosInteractive='true';
  small.hidden=true;
  let running=[], minimized=false, onExpand;
  small.addEventListener('click',()=>onExpand?.());
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  // The bar's leading end closes to a circle while the bar moves to the edge.
  const lead=4, edge=21;
  function ends(){
    const box=root.getBoundingClientRect(), diameter=Math.min(50,box.height), inset=(box.height-diameter)/2;
    const rtl=turned();
    const far=box.width-diameter-lead;
    const travel=rtl?innerWidth-edge+lead-box.right:edge-lead-box.left;
    return {
      open:'inset(-14px round '+(box.height/2+14)+'px)',
      shut:'inset('+inset+'px '+(rtl?lead:far)+'px '+inset+'px '+(rtl?far:lead)+'px round '+diameter/2+'px)',
      centre:rtl?box.right-lead-diameter/2:box.left+lead+diameter/2, middle:box.top+box.height/2, travel,
    };
  }
  function minimize(value){
    // At the side it stays whole.
    if(upright())value=false;
    if(value===minimized)return;
    minimized=value;
    root.dataset.minimized=String(value);
    root.inert=value;
    const from=running.map(animation=>animation.effect.getComputedTiming().progress)[0];
    for(const animation of running)animation.cancel();
    running=[];
    const image=tabs[selected].querySelector('svg');
    small.replaceChildren(image.cloneNode(true));
    small.setAttribute('aria-label',entries[selected].title+', show tab bar');
    small.hidden=!value;
    if(root.hidden || !root.animate)return;
    const {open,shut,centre,middle,travel}=ends();
    const icon=image.getBoundingClientRect();
    const shift=(centre-icon.left-icon.width/2)+'px '+(middle-icon.top-icon.height/2)+'px';
    const profile=profiles.panel;
    // An interrupted change starts part of the way there.
    const duration=reduced.matches?1:profile.duration*Math.max(.35,from===undefined?1:from);
    const easing=CSS.supports('animation-timing-function','linear(0,1)')?springCurve(profile):'ease-out';
    const options={duration,easing,fill:'both',direction:value?'normal':'reverse'};
    const others=[lens,...tabs.flatMap((el,i)=>i===selected?[...el.children].slice(1):[el])];
    running=[
      root.animate([{clipPath:open,translate:'0 0'},{clipPath:shut,translate:travel+'px 0'}],options),
      image.animate([{translate:'0 0'},{translate:shift}],options),
      ...others.map(el=>el.animate([{opacity:1},{opacity:0,offset:.45},{opacity:0}],options)),
    ];
    // The round glass covers the clipped bar at the end of its travel.
    const cover=root.animate([{opacity:1},{opacity:1,offset:.8},{opacity:0}],{duration,fill:'both',direction:options.direction});
    const appear=small.animate([{opacity:0},{opacity:0,offset:.7},{opacity:1}],{duration,fill:'both'});
    running.push(cover,appear);
    if(!value)Promise.allSettled(running.map(animation=>animation.finished)).then(()=>{
      if(minimized)return;
      for(const animation of running)animation.cancel();
      running=[];
    });
  }
  const plain=update;
  return {root,small,minimize,
    set onExpand(callback){onExpand=callback;},
    update(id,hidden=false){
      if(hidden || entries[selected].id!==id)minimize(false);
      plain(id,hidden);
    },
  };
}

export function swiftTabs(readSafeTop,readArea=()=>({left:0,right:0})) {
  const entries=[];
  let controller;
  return {
    // Swift reads this number while laying out a resized canvas. The
    // media query can already match before its change event is dispatched.
    get safeTop(){return readSafeTop();},
    get safeLeading(){return readArea()[document.documentElement.dir==='rtl'?'right':'left'];},
    get safeTrailing(){return readArea()[document.documentElement.dir==='rtl'?'left':'right'];},
    add(id,title,symbol){entries.push({id,title,symbol});},
    bind(action){
      controller=tabBar(entries,action,'TCGer');
      controller.onExpand=()=>action('expand');
      document.body.append(controller.root,controller.small);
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
    minimize(value){controller?.minimize(value);},
  };
}
