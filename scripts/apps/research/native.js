// An ordinary HTML file contains captures only. The optional Linux
// launcher adds the metadata for two loopback-only test devices.
const nativeKey=location.hostname==='127.0.0.1' && location.protocol==='http:' &&
 document.querySelector('meta[name="local-isim"]')?.content;
const nativeProject=!!nativeKey && document.querySelector('meta[name="local-isim"]').dataset.ios==='1';
const nativeRoutes=[
 ['isim-dashboard','TCGer · Dashboard'],['isim-first','First editions'],['isim-increment','Sunburst · Added one'],
 ['isim-updated','Dashboard · $143'],['isim-collections','Collections'],['isim-trade','Trade binder'],
 ['isim-settings','Settings'],['isim-pricing-off','Pricing off'],['isim-private','Overview without prices'],
 ['isim-returned','Prices restored'],['isim-explore','PGMaps · Explore'],['isim-maps','Maps'],['isim-bookmarks','Saved'],
 ['isim-field','Field'],['isim-home','Back to Explore'],['isim-Sample','Shared test'],
 ['isim-copy','Add a copy'],['isim-saved','Save the stop'],['isim-removed','Remove a copy'],['isim-undo','Remove the stop']
];
function nativePhone(slot,app,badge){
  const wrap=document.createElement('div');
  wrap.className='native-phone';
  const img=document.createElement('img');
  img.draggable=false;
  img.alt='Starting the test app';
  const note=document.createElement('div');
  note.className='build-message';
  note.setAttribute('role','status');
  note.textContent='Starting isim on this computer…';
  const controls=document.createElement('div');
  controls.className='native-targets';
  const entry=document.createElement('form');
  entry.className='device-entry';
  const field=document.createElement('input');
  field.placeholder='Type sample text here';
  field.setAttribute('aria-label','Sample text for the active iOS field');
  field.autocomplete='off';
  field.required=true;
  field.maxLength=48;
  field.pattern='[a-zA-Z0-9][a-zA-Z0-9 .,\\-]{0,47}';
  field.title='Start with a letter or digit. Use English letters, spaces, commas, periods, hyphens or numbers.';
  const insert=document.createElement('button');
  insert.type='submit';
  insert.textContent='Insert';
  entry.append(field,insert);
  entry.onsubmit=e=>{
    e.preventDefault();
    if(!busy && session && !disposed && field.checkValidity())render({session,text:field.value});
  };
  wrap.append(img,controls,note);
  let session,down,busy=false,disposed=false;
  function rpc(action){
    return fetch('/device',{method:'POST',headers:{'Content-Type':'application/json','X-AppPath':nativeKey},
      body:JSON.stringify({slot,...action}),cache:'no-store',credentials:'omit',keepalive:!!action.close});
  }
  const release=()=>{
    if(session)rpc({session,close:true}).catch(()=>{});
    session=undefined;
  };
  wrap.dispose=()=>{
    disposed=true;
    entry.remove();
    release();
    removeEventListener('pagehide',wrap.dispose);
  };
  addEventListener('pagehide',wrap.dispose,{once:true});
  async function render(action){
    if(disposed||busy)return;
    busy=true;
    insert.disabled=true;
    wrap.setAttribute('aria-busy','true');
    badge.textContent=session?'Updating':'Opening';
    try{
      const response=await rpc(action);
      if(!response.ok)throw Error('No session');
      const frame=await response.json();
      session=frame.session;
      if(disposed){release();return}
      const next='data:image/png;base64,'+frame.frame;
      const ready=new Image();
      ready.src=next;
      await ready.decode();
      if(disposed)return;
      img.src=next;
      if(app==='ios' && frame.keyboard) {
        if(!entry.isConnected)wrap.closest('.viewport')?.after(entry);
        if(action.text)field.value='';
      } else {
        field.value='';
        entry.remove();
      }
      img.alt=frame.labels.join(' · ');
      const keyed=Array.from(controls.children).indexOf(document.activeElement);
      controls.replaceChildren(...frame.targets.map(({x,y,w,h,label})=>{
        const hit=document.createElement('button');
        hit.type='button';
        hit.setAttribute('aria-label',label);
        Object.assign(hit.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
        hit.onclick=()=>render({session,points:[Math.floor(x+w/2),Math.floor(y+h/2)]});
        return hit;
      }));
      if(keyed>=0)controls.children[Math.min(keyed,controls.children.length-1)]?.focus({preventScroll:true});
      wrap.dataset.frame=String(frame.number);
      badge.textContent='Live';
      note.hidden=true;
    }catch{
      if(disposed)return;
      badge.textContent='Stopped';
      entry.remove();
      note.hidden=false;
      note.textContent='The local device stopped responding. Restart this preview or select isim captures.';
    }finally{
      busy=false;
      insert.disabled=false;
      wrap.setAttribute('aria-busy','false');
    }
  }
  const point=e=>{
    const r=wrap.getBoundingClientRect();
    return [Math.floor((e.clientX-r.x)*402/r.width),Math.floor((e.clientY-r.y)*874/r.height)]
      .map((n,i)=>Math.max(0,Math.min(n,i?873:401)));
  };
  img.onpointerdown=e=>{
    if(!session||busy||!e.isPrimary||e.button!==0)return;
    down=point(e);img.setPointerCapture(e.pointerId);e.preventDefault();
  };
  img.onpointercancel=()=>{down=null};
  img.onpointerup=e=>{
    if(!down||!e.isPrimary)return;
    const end=point(e);
    const distance=Math.hypot(end[0]-down[0],end[1]-down[1]);
    render({session,points:distance<8?down:[...down,...end]});
    down=null;
  };
  img.addEventListener('wheel',e=>{
    if(!session||busy||!e.deltaY)return;
    e.preventDefault();
    const [x,y]=point(e);
    render({session,points:[x,y,x,Math.max(65,Math.min(775,y-Math.sign(e.deltaY)*170))]});
  },{passive:false});
  render({open:app});
  return wrap;
}

// Keep one device per preview even when PGMaps temporarily hides its tabs.
function mapTabDevice(slot){
  let device,closed=false;
  const rpc=async action=>{
    const response=await fetch('/device',{method:'POST',
      headers:{'Content-Type':'application/json','X-AppPath':nativeKey},
      body:JSON.stringify({slot,...action}),credentials:'omit',cache:'no-store',keepalive:!!action.close});
    if(!response.ok)throw Error('Local bar is unavailable');
    return response.json();
  };
  function release(){
    if(device)rpc({session:device.session,close:true}).catch(()=>{});
    device=null;
  }
  function dispose(){
    closed=true;
    release();
    removeEventListener('pagehide',dispose);
  }
  addEventListener('pagehide',dispose,{once:true});
  let queue=Promise.resolve();
  async function request(label,force){
    if(closed)throw Error('Closed');
    if(!device)device=await rpc({open:'tabs'});
    if(closed){release();throw Error('Closed')}
    const selected=()=>device.targets.find(t=>device.labels.includes(t.label))?.label;
    const target=device.targets.find(t=>t.label===label);
    if(!target)throw Error('Unknown tab');
    if(force||selected()!==label){
      device=await rpc({session:device.session,points:[Math.floor(target.x+target.w/2),Math.floor(target.y+target.h/2)]});
    }
    return {...device,selection:selected()};
  }
  return {dispose,select(label,force){
    const run=queue.then(()=>request(label,force));
    queue=run.catch(()=>{release();device=null});
    return run;
  }};
}
