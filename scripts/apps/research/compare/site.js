const $=(name,node=document)=>node.querySelector(name);
const $$=(name,node=document)=>[...node.querySelectorAll(name)];
const one=$, many=$$;
const html=document.documentElement;
const bytes=encoded=>Uint8Array.fromBase64?Uint8Array.fromBase64(encoded):Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
window.hasAsset=key=>Object.hasOwn(payload,key)||Object.hasOwn(resourceIds,key);
async function unpack(key){
  if(!window.hasAsset(key))throw new Error('Unknown resource '+key);
  let source;
  if(Object.hasOwn(payload,key)){
    source=new Blob([bytes(payload[key])]).stream();
  }else{
    const res=await fetch('AppPath-Glass.html?asset='+resourceIds[key],{
      mode:'same-origin',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'
    });
    if(!res.ok||res.headers.get('Content-Type')!=='application/octet-stream'||!res.body)
      throw Error('Could not load '+key+'. Reopen the latest preview.');
    source=res.body;
  }
  const stream=source.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
// The browser mounts a fresh application at each stop. Keep immutable code
// here while the phone changes, never its Swift instance or its stores.
const cache=new Map(),modules=new Map();
let used=0;
const limit=40*1024*1024;
window.asset=async key=>{
  if(!embedded||key.endsWith('.wasm'))return unpack(key);
  if(cache.has(key)){
    const value=cache.get(key);
    cache.delete(key);cache.set(key,value);
    return value.slice();
  }
  const value=await unpack(key);
  if(value.length<=limit&&!cache.has(key)){
    while(used+value.length>limit&&cache.size){
      const first=cache.keys().next().value;
      used-=cache.get(first).length;
      cache.delete(first);
    }
    used+=value.length;
    cache.set(key,value);
    return value.slice();
  }
  return value;
};
window.previewModule=async key=>{
  if(!embedded||!['pgmaps','tcger'].includes(key))return;
  if(!modules.has(key)){
    const work=unpack(key+'.wasm').then(buffer=>WebAssembly.compile(buffer));
    modules.set(key,work.catch(()=>{modules.delete(key);return null}));
  }
  return modules.get(key);
};
let url=new URLSearchParams(location.search);
function jump(build,page=null){
  const id=url.get('jump');
  const item=Object.hasOwn(destinations,id)?destinations[id]:null;
  return item && item.build===build && item.page===page?id:null;
}
const embedded=parent!==window && url.get('embed')==='1';
window.previewSharedFiles=embedded&&localBundle===null;
if(embedded)html.dataset.embedded='true';
const scenes=['apps','store','groceries','chats'];
const narrow=matchMedia('(max-width:810px)');
let scene=scenes.includes(url.get('scene'))?url.get('scene'):'apps';
// A direct TCGer link should show TCGer even when only one phone fits.
let phone=scene==='apps' && (!url.has('tcger')||url.has('page')) || scene!=='apps' && url.get('phone')==='left'?'left':'right';
let natural=url.get('size')==='1';
let layout=url.get('layout')==='overlay'?'swipe':'pair';
let current;
let expanded=false,returnFocus;
if(['project','release'].includes(url.get('tcger')))$('#build').value=url.get('tcger');
const routes=JSON.parse(new TextDecoder().decode(bytes(payload.routes)));
const all=Object.values(routes).flat();
for(const [category,items] of Object.entries(routes)) {
  const group=document.createElement('optgroup');
  group.label=category;
  for(const [id,title] of items)group.append(new Option(title,id));
  $('#route').append(group);
}
if(all.some(item=>item[0]===url.get('page')))$('#route').value=url.get('page');
const listings=new Map();
for(const release of releases){
  const group=document.createElement('optgroup');
  group.label=release.name;
  for(const view of release.views) {
    listings.set(view.key,{release,view});
    group.append(new Option(view.title,view.key));
  }
  $('#store-page').append(group);
}
if(listings.has(url.get('view')))$('#store-page').value=url.get('view');
function listing(){return listings.get($('#store-page').value)}
function menuLabels(){
  // Phone menus already group screens by app. Leave room for the whole title.
  for(const option of $('#store-page').options){
    const {release,view}=listings.get(option.value);
    option.textContent=(narrow.matches?'':release.id==='tcger'?'TCGer · ':'PGMaps · ')+view.title;
  }
  $('button[data-layout=pair]').textContent=narrow.matches?'Switch':'Side by side';
}

function showCreditLine(){
  const pgVisible=scene==='apps' && (phone==='left'||(!expanded&&!narrow.matches));
  $('#store-source').hidden=scene!=='store';
  $('.credit-line').hidden=scene!=='store' && (!pgVisible||$('#map-credit').hidden);
}

function resize(){
  const store=scene==='store';
  const {width,height}=store?listing().release:scene==='apps'&&$('#build').value==='release'
    ?releases.find(r=>r.id==='tcger'):{width:402,height:874};
  const single=narrow.matches || layout==='swipe' || expanded;
  // Keep unscaled frames on whole CSS pixels. With a fractional gap the
  // browser can snap the image and live iframe in opposite directions.
  const viewport=html.clientWidth;
  const ideal=Math.min(68,Math.max(26,viewport*.05));
  const gap=single?0:viewport-2*Math.floor((viewport-ideal)/2);
  const area=viewport-(expanded?20:single?42:90)-gap;
  const remaining=innerHeight-(expanded?(layout==='swipe'?116:76):narrow.matches?264:layout==='swipe'?266:236)-(store?32:0);
  const factor=Math.min(expanded?1.6:1,area/(single?width:width*2));
  const scale=embedded?1:Math.max(.15,natural && !narrow.matches && !expanded?factor:Math.min(factor,Math.max(expanded?.55:narrow.matches?.66:.52,remaining/height)));
  html.style.setProperty('--logical-w',width+'px');
  html.style.setProperty('--pair-gap',gap+'px');
  html.style.setProperty('--logical-h',height+'px');
  html.style.setProperty('--scale',String(scale));
  html.style.setProperty('--w',width*scale+'px');
  html.style.setProperty('--h',height*scale+'px');
  $('.phone-choice').hidden=expanded || !narrow.matches || layout!=='pair';
  $('#zoom').setAttribute('aria-pressed',String(natural));
  $('#routes').hidden=scene!=='apps'||narrow.matches&&phone!=='left';
  $('#builds').hidden=scene!=='apps'||narrow.matches&&phone!=='right';
  $('#listing').hidden=!store;
  const results=$('#results-link');
  const views=$('#views-link');
  if(views){
    const key=store?'store-'+listing().view.key:scene!=='apps'?'sample-'+scene:
      phone==='left'?$('#route').value:({uikit:'uikit-home',release:'release-dashboard',project:'project-dashboard'})[$('#build').value];
    views.href='AppPath-Views.html#'+key;
  }
  if(results){
    results.textContent=store?'Inspect text at 3×':'Renderer tests';
    results.href=store?'AppPath-results.html?inspect=text&view='+encodeURIComponent(listing().view.key)+'#store':
      'AppPath-results.html'+(scene==='apps'?'':'#fidelity');
  }
  showCreditLine();
  $('#type').parentElement.hidden=store && (narrow.matches || listing().release.id==='tcger');
  const separate=scene==='apps' && $('#build').value!=='uikit';
  $('#for-type').textContent=separate?'PGMaps font':'Typeface';
  $('#type').disabled=separate && narrow.matches && phone==='right';
  if($('#type').disabled)$('#type').value='sf';
  else $('#type').value=selectedFont;
}
function setSide(id) {
  phone=id;
  html.dataset.phone=id;
  for(const btn of $$('button[data-phone]'))btn.setAttribute('aria-pressed',String(btn.dataset.phone===phone));
  $('#active-name').textContent=layout==='swipe'?'Overlay':$('#'+phone+' strong').textContent;
  $('#switch').textContent=$('#'+(phone==='left'?'right':'left')+' strong').textContent+' ›';
  $('#switch').hidden=layout==='swipe';
  resize();
}
function focusPhone(id,button,initial=false) {
  expanded=!!id;
  html.dataset.expanded=String(expanded);
  $('#focusBar').hidden=!expanded;
  $('header').hidden=expanded;
  $('.tools').hidden=expanded;
  $('footer').hidden=expanded;
  if(button)returnFocus=button;
  setSide(id||phone);
  window.scrollTo(0,0);
  if(!initial)(expanded?$('#exit'):returnFocus)?.focus({preventScroll:true});
  remember();
}
function setLayout(value){
  layout=scene==='apps'?'pair':value;
  html.dataset.layout=layout;
  $('.split').hidden=layout==='pair';
  for(const btn of $$('button[data-layout]'))btn.setAttribute('aria-pressed',String(btn.dataset.layout===layout));
  resize();
}
function coverage(){
  html.style.setProperty('--wipe',$('#wipe').value+'%');
  html.style.setProperty('--ratio',String(Number($('#wipe').value)/100));
}
// Store only view settings, never search strings or text entered in an app.
// Local file and sandboxed offline previews need no history permissions.
function remember(){
  if(embedded)return;
  if(!/^https?:$/.test(location.protocol)||window.origin==='null')return;
  const next=new URL(location.href);
  const put=(key,value)=>value?next.searchParams.set(key,value):next.searchParams.delete(key);
  const apps=scene==='apps';
  const map=$('#route').value;
  put('scene',apps?null:scene);
  put('view',scene==='store'?$('#store-page').value:null);
  put('layout',layout==='swipe'?'overlay':null);
  put('size',natural?'1':null);
  put('focus',expanded?'1':null);
  put('tcger',apps&&($('#build').value!=='uikit'||phone==='right')?$('#build').value:null);
  put('page',apps&&(map!=='explore'||phone==='left'&&$('#build').value!=='uikit')?map:null);
  const mapJump=apps&&jump('current',map);
  if(mapJump)put('page',map);
  put('jump',apps&&(mapJump||jump($('#build').value)));
  put('phone',apps?(phone==='right' && next.searchParams.has('page')?'right':null):phone==='left'?'left':null);
  for(const key of ['chapter','map','contents'])put(key,apps && map===url.get('page')?url.get(key):null);
  if(location.href!==next.href)history.replaceState(null,'',next.href);
}
function unmount(surface){
  const old=surface.firstElementChild;
  if(old?.src?.startsWith('blob:'))URL.revokeObjectURL(old.src);
  surface.replaceChildren();
}
function mount(id,title,caption,mode,route,entry=route) {
  const figure=$('#'+id);
  const surface=figure.querySelector('.surface');
  unmount(surface);
  const text=figure.querySelector('figcaption span');
  text.textContent=caption;
  text.dataset.live=String(!['capture','listing'].includes(mode));
  figure.querySelector('strong').textContent=title;
  $('button[data-phone='+id+']').textContent=title;
  if(mode==='listing'){
    const {view,release}=listing();
    html.dataset.reference='loading';
    const img=new Image();
    img.alt=release.name+' on the App Store • '+view.title;
    img.crossOrigin='anonymous';
    img.referrerPolicy='no-referrer';
    const note=document.createElement('div');
    note.className='build-message';
    note.setAttribute('role','status');
    note.textContent='Loading the screenshot from Apple…';
    img.onload=()=>{
      if(!img.isConnected)return;
      html.dataset.reference='ready';
      text.textContent='iPhone · 1.0';
      note.remove();
    };
    img.onerror=()=>{
      if(!img.isConnected)return;
      html.dataset.reference='offline';
      img.remove();
      text.textContent='Offline';
      const retry=document.createElement('button');
      retry.type='button';
      retry.className='action';
      retry.textContent='Try again';
      retry.onclick=retryReference;
      note.textContent='Connect to Apple to see the reference image. The live app can still open.';
      note.append(retry);
    };
    surface.replaceChildren(img,note);
    img.src=view.src;
    return;
  }
  if(mode==='capture'){
    const img=new Image();
    img.alt=title+' • '+route+' reference';
    img.src='data:image/webp;base64,'+payload[route];
    surface.replaceChildren(img);
    return;
  }
  const frame=document.createElement('iframe');
  frame.title=title;
  frame.referrerPolicy='no-referrer';
  const destination={route:entry,embedded};
  if(mode==='tcger')destination.jump=jump('uikit');
  if(mode==='pgmaps')destination.jump=jump('current',route);
  destination.contents=mode==='pgmaps'&&entry===route&&entry===url.get('page')&&
    /^project-/.test(entry)&&url.get('contents')==='1'&&/^[1-9]\d{0,2}$/.test(url.get('chapter'))&&
    !destination.jump&&!url.has('map');
  if(destination.jump||embedded||destination.contents){
    frame.addEventListener('jumpstate',e=>{
      if(!frame.isConnected)return;
      if(e.detail==='interacting'){signalJump(e.detail);return}
      frame.dataset.jump=e.detail;
      text.textContent=e.detail==='opening'?'Opening…':e.detail==='manual'?'Follow steps':caption;
      signalJump(e.detail);
    });
  }
  if(mode==='pgmaps'){
    frame.showCredits=credits=>{
      if(!frame.isConnected || !['apps','store'].includes(scene))return false;
      frame.credits=credits;
      if(embedded)return !!window.frameElement?.showCredits?.(credits);
      const el=$('#map-credit');
      el.replaceChildren();
      for(const item of credits){
        if(!item.href){el.append(item.text);continue;}
        const link=document.createElement('a');
        link.href=item.href;
        link.textContent=item.text;
        link.rel='noopener noreferrer';
        link.target='_blank';
        el.append(link);
      }
      el.hidden=!el.textContent.trim();
      showCreditLine();
      return !el.hidden;
    };
    if(entry!==route){
      destination.shortcut=route;
      frame.addEventListener('previewstate',e=>{
        if(!frame.isConnected)return;
        text.textContent=e.detail==='opening'?'Opening…':caption;
        frame.dataset.state=e.detail;
        appCaption();
      });
    }else if(route===url.get('page')){
      destination.chapter=url.get('chapter');
      destination.map=url.get('map');
    }
  }
  frame.name=JSON.stringify({mode,route:entry,destination,font:selectedFont,scheme:mode==='sample'?'light':undefined});
  const body='<!doctype html><html lang="en"><meta charset="utf-8"><style>*{margin:0;padding:0;box-sizing:border-box}html,body,#app{height:100%;width:100%;font:16px system-ui;overflow:hidden}#app{position:relative}#status{position:absolute;inset:0;z-index:100;display:grid;place-items:center;color:#32465a;background:#f8faf9;padding:26px}</style><body><div id="root"></div><div id="status" role="status">Starting '+title+'…</div><scr'+'ipt>'+player+'<\/script></body></html>';
  if(mode==='pgmaps' && /^https?:$/.test(location.protocol)) {
    frame.src=URL.createObjectURL(new Blob([body],{type:'text/html'}));
  }else frame.srcdoc=body;
  surface.replaceChildren(frame);
}
function loadMap(){
  $('#map-credit').hidden=true;
  $('#map-credit').replaceChildren();
  showCreditLine();
  const [id,,,route=id]=all.find(row=>row[0]===$('#route').value);
  mount('left','PGMaps','Live map','pgmaps',id,route);
  appCaption();
}
function appCaption(){
  const [id,title,hint,entry]=all.find(row=>row[0]===$('#route').value);
  const project=$('#build').value!=='uikit';
  const ready=entry && entry!==id && $('#left iframe')?.dataset.state==='ready';
  const detail=ready?(id==='ski-forecast'?'Archived example only. See Avalanche Canada for current conditions.':title+' is open. Any changes stay in this preview.'):(hint||'Drag across the map tabs.');
  $('#caption').textContent=detail+' '+
    (project?'Tap Favorites Binder in TCGer.':'Tap First editions in TCGer.')+' Map tiles need a connection.';
}
function loadTCGer(){
  if($('#build').value!=='uikit'){
    const release=$('#build').value==='release';
    const label=$('#right figcaption span');
    $('#right strong').textContent='TCGer';
    $('button[data-phone=right]').textContent='TCGer';
    const back=()=>{
      $('#build').value='uikit';
      loadTCGer();
      remember();
    };
    const surface=$('#right .surface');
    unmount(surface);
    const id=jump($('#build').value);
    const native=['release-dashboard','release-collections','release-sets','release-wishlists','release-binder'].includes(id);
    const initial=native?id.replace('release-','tcger-'):id||(release?'tcger-dashboard':undefined);
    const view=buildPhone(label,back,'Use UIKitWeb',release?storeBuild:projectBuild,initial);
    if(id||embedded)view.onJump=signalJump;
    surface.append(view);
  }else mount('right','TCGer','Live SwiftUI','tcger','dashboard');
  appCaption();
  resize();
}
function signalJump(state){
  if(!embedded)return;
  if(window.frameElement?.onJump)window.frameElement.onJump(state);
  else parent.postMessage({kind:'apppath-ready',state},'*');
}
function retryReference(){
  if(scene==='store')mount('left','App Store','Loading…','listing',listing().view.key);
}
$('#retry-reference').onclick=retryReference;
function showListing(){
  const {release,view}=listing();
  const map=release.id==='pgmaps';
  $('#store-source').href=release.url;
  $('#store-source').textContent=release.name+' 1.0 on the App Store ↗';
  $('#map-credit').hidden=true;
  $('#map-credit').replaceChildren();
  if(!embedded)retryReference();
  if(map)mount('right',release.name,'Live map','pgmaps','store-'+view.key);
  else {
    $('#right strong').textContent=release.name;
    $('button[data-phone=right]').textContent=release.name;
    const surface=$('#right .surface');
    unmount(surface);
    const phoneView=buildPhone($('#right figcaption span'),()=>{
      $('#store-page').value='maps';
      render('store');
      remember();
    },'Open PGMaps',storeBuild,view.key);
    if(embedded)phoneView.onJump=signalJump;
    surface.append(phoneView);
  }
  $('#caption').textContent=view.help+' '+(map?'Map tiles load online.':'This Swift build uses local sample data.');
}
function render(next) {
  const changed=scene!==next;
  scene=next;
  html.dataset.scene=scene;
  delete html.dataset.reference;
  const apps=scene==='apps';
  const store=scene==='store';
  const name=store?listing().release.name+' • '+listing().view.title:scene==='chats'?'Chats':'Groceries';
  for(const btn of $$('button[data-show]'))btn.setAttribute('aria-pressed',String(btn.dataset.show===scene));
  $('#comparison').hidden=apps;
  $('.split label:first-child').textContent=store?'App Store':'Reference';
  $('.split label:last-child').textContent=store?'Live app':'UIKitWeb';
  setSide(changed?(apps?'left':'right'):phone);
  setLayout(changed?'pair':layout);
  if(apps){
    if(!embedded || phone==='left')loadMap();
    if(!embedded || phone==='right')loadTCGer();
  }else if(store){
    showListing();
  }else{
    if(!embedded)mount('left','Reference','Reference image','capture',scene);
    mount('right','UIKitWeb','Interactive','sample',scene);
    $('#caption').textContent=scene==='groceries'?'Add a grocery using the keyboard. Tap a row to check it off. Restart to restore the reference state.':'Scroll the messages under the glass. Try Search, Edit or dragging between the tabs. Messages stay in this preview.';
  }
  document.title='AppPath • '+(apps?'UIKitWeb':name);
  setSide(phone);
  current=next;
}
$('#reset').onclick=()=>render(scene);
$('#info').onclick=()=> $('dialog').showModal();
$('details').ontoggle=async event=>{
  if(event.target.open && !$('#licenses').textContent)$('#licenses').textContent=new TextDecoder().decode(await asset('notices'));
};
$('#zoom').onclick=()=>{natural=!natural;resize()};
$('#route').onchange=()=>{loadMap();setSide('left')};
$('#store-page').onchange=()=>{render('store');remember()};
let selectedFont=$('#type').value;
$('#type').onchange=()=>{
  selectedFont=$('#type').value;
  if(scene==='apps' && $('#build').value!=='uikit')loadMap();
  else render(scene);
};
$('#build').onchange=()=>{loadTCGer();setSide('right');};
for(const figure of $$('figure')){
  const button=document.createElement('button');
  button.className='expand';
  button.innerHTML='<svg width="15" height="15" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 7V2h5M11 2h5v5M16 11v5h-5M7 16H2v-5"/></svg>';
  button.title='Expand';
  button.setAttribute('aria-label','Expand '+figure.id+' preview');
  button.onclick=()=>focusPhone(figure.id,button);
  figure.querySelector('figcaption').append(button);
}
$('#switch').onclick=()=>setSide(phone==='left'?'right':'left');
$('#exit').onclick=()=>focusPhone(null);
addEventListener('keydown',event=>{if(expanded&&event.key==='Escape')focusPhone(null);});
$('#wipe').oninput=coverage;
for(const button of $$('button[data-show]'))button.onclick=()=>{if(button.dataset.show!==current)render(button.dataset.show)};
for(const button of $$('button[data-phone]'))button.onclick=()=>setSide(button.dataset.phone);
for(const button of $$('button[data-layout]'))button.onclick=()=>setLayout(button.dataset.layout);
addEventListener('resize',resize);
// WebKit can dispatch resize before updating an existing media query.
narrow.addEventListener('change',()=>{menuLabels();resize()});
menuLabels();
if(scene==='apps' && url.get('phone')==='right')phone='right';
for(const el of [$('#route'),$('#type'),$('#build')])el.addEventListener('change',remember);
for(const el of $$('button[data-show],button[data-phone],button[data-layout],#zoom,#switch'))el.addEventListener('click',remember);
coverage();
render(scene);
if(!embedded && url.get('focus')==='1')focusPhone(phone,$('#'+phone+' .expand'),true);
if(embedded && window.frameElement){
  // The adjacent screen browser can reuse this window's local archive.
  // Only allow the same finite destinations as the route selectors.
  window.frameElement.openScreen=(query,playing=false)=>{
    if(typeof query!=='string'||query.length>500)return false;
    const params=new URLSearchParams(query);
    const next=params.get('scene')||'apps';
    if(!scenes.includes(next))return false;
    if(next==='store'&&!listings.has(params.get('view')))return false;
    if(next==='apps' && !all.some(row=>row[0]===params.get('page')) &&
      !['uikit','project','release'].includes(params.get('tcger')))return false;
    if(playing&&next==='apps'&&scene==='apps'&&params.has('chapter')&&
      !['tcger','map','jump','contents'].some(k=>params.has(k))&&
      $('#left .surface iframe')?.openChapter?.(params.get('page'),Number(params.get('chapter')))){
      const reader=$('#left .surface iframe');
      if(reader.credits)reader.showCredits(reader.credits);
      url=params;
      return true;
    }
    url=params;
    for(const surface of $$('.surface'))unmount(surface);
    if(next==='store')$('#store-page').value=params.get('view');
    if(next==='apps' && params.has('page'))$('#route').value=params.get('page');
    $('#build').value=['project','release'].includes(params.get('tcger'))?params.get('tcger'):'uikit';
    phone=next==='apps' && !params.has('tcger')?'left':'right';
    scene=next;
    render(next);
    return true;
  };
}
(async()=>{
  const bytes=await asset('graded');
  const face=await new FontFace('AppPath UI',bytes,{weight:'1 1000'}).load();
  document.fonts.add(face);
  html.style.setProperty('--app-font','"AppPath UI",system-ui,sans-serif');
})();
