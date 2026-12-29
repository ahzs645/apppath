'use strict';
const $=s=>document.querySelector(s);
const {stats,rows,destinations=[],routes,inputs={},taps={},tapKeys={}}=JSON.parse($('#manifest').textContent);
const entrySection=location.hash.slice(1);
const index=new Map(rows.map(row=>[row.id,row]));
const assetIndex=new Map(rows.map(r=>[r.id,r.asset]));
const thumbnails=JSON.parse($('#thumbnails').textContent);
const local=$('#served')===null;
const version='walk-v1';
const small=matchMedia('(max-width:1000px)');
const editions={uikit:'UIKitWeb · 3 tabs',release:'iOS 1.0',current:'UIKitWeb',project:'Project · 5 tabs',reference:'UIKitWeb'};
function saved(){
 try{
  const ids=JSON.parse(localStorage.getItem(version)||'[]');
  return new Set(ids.filter(id=>index.has(id)));
 }catch{return new Set()}
}
const marked=saved();
const historyKey=version+'-history';
const actionKey=new Map(Object.entries(taps).flatMap(([id,list])=>
 list.map((action,i)=>[action,tapKeys[id]?.[i]])));
const validKeys=new Set([...actionKey.values()].filter(Boolean));
const seen={capture:new Set(),live:new Set(),action:new Set()};
try{
 const stored=JSON.parse(localStorage.getItem(historyKey)||'{}');
 for(const mode of Object.keys(seen)){
   if(Array.isArray(stored[mode]))for(const id of stored[mode])
     if(mode==='action'?validKeys.has(id):index.has(id)&&(mode!=='live'||index.get(id).direct))seen[mode].add(id);
 }
}catch{/* File viewers may disable browser storage. */}
function saveHistory(){
 try{localStorage.setItem(historyKey,JSON.stringify({capture:[...seen.capture],live:[...seen.live],action:[...seen.action]}))}
 catch{/* Continue in memory for this visit. */}
}
function viewed(mode,id){
 if(document.hidden||!filtered.length||id!==active.id||seen[mode].has(id))return;
 if($('#paths').open)return;
 if(mode==='live'&&!active.direct)return;
 seen[mode].add(id);
 saveHistory();
}
const text=(selector,value)=>{
 const el=$(selector);
 el.hidden=!value;
 el.textContent=value||'';
};
function source(id){
 const key=assetIndex.get(id);
 if(!key)throw Error('Unknown capture');
 if(!local)return 'AppPath-Views.html?image='+key;
 const script=document.getElementById('capture-'+key);
 return 'data:image/png;base64,'+script.textContent;
}
const normalize=value=>String(value||'').normalize('NFD').replace(/\p{M}/gu,'')
 .toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const meta=r=>[r.app,r.build,editions[r.build],r.group,r.title,r.subtitle,r.kind,
 r.area,r.heading,r.id,r.component,...r.steps].filter(Boolean).join(' ');
for(const row of rows)row.search=normalize(meta(row));
const apps=[...new Set(rows.map(r=>r.app))];
const anchor=()=>{
 const target=location.hash.slice(1).replace(/^(?:taps|tour|route|live)=/,'');
 return index.get(target)||rows[0];
};
let active=anchor(), filtered=rows, app='', onlySaved=false, story='',path='';
let position=0,buttons=[],playing=false,timer=0,rendered=0;
let live=false,device,liveState='',startup=0;
const defaultCredit=$('#credit').textContent;
const byId=id=>index.get(id);
const kindName=name=>({Screen:'Screens',Project:'Projects',Map:'Maps',Chapter:'Chapters',
 Interaction:'Interactions',Release:'Releases',Sample:'Samples',Example:'Swift previews',Isolated:'Isolated views'})[name]||name;
const create=(tag,caption)=>{
 const el=document.createElement(tag);
 if(caption!==undefined)el.textContent=caption;
 return el;
};
const trail=tapNavigator(taps,/^(?:taps|tour)=/.test(entrySection),entrySection.startsWith('tour='));
function saveURL(){
 if(!active)return;
 const target=live?'live='+active.id:trail.prefix()+(trail.goal()||active.id);
 if(location.hash.slice(1)===target)return;
 if(window.origin==='null'&&location.protocol!=='file:')return;
 try{history.replaceState(null,'','#'+target)}
 catch{ /* File viewers may disable history. */ }
}
function changeApp(name,edition='',book=''){
 app=name;
 path='';
 story=book;
 onlySaved=false;
 $('#find').value='';
 for(const id of ['group','kind','build','access'])$('#'+id).value='';
 stop();
 update(undefined,edition);
}
for(const group of ['',...apps]){
 const button=create('button',group||'All');
 button.dataset.app=group;
 button.onclick=()=>changeApp(group);
 $('#apps').append(button);
}
function options(id,choices,title,display=s=>s){
 const control=$('#'+id),old=control.value,values=[...new Set(choices.map(r=>r[id]))];
 control.replaceChildren(new Option(title,''),...values.map(value=>new Option(display(value),value)));
 if(values.includes(old))control.value=old;
 return control.value;
}
function toggleList(open){
 const show=open&&small.matches;
 if(!show&&!$('#index').classList.contains('open'))return;
 stop();
 $('#index').classList.toggle('open',show);
 $('#veil').hidden=!show;
 $('#browse').setAttribute('aria-expanded',String(show));
 for(const selector of ['header','#stage','#details'])$(selector).inert=show;
 if(show){center();$('#find').focus()}
 else if(small.matches)$('#browse').focus({preventScroll:true});
}
function center(){
 if(small.matches&&!$('#index').classList.contains('open'))return;
 const current=buttons[position];
 if(current)current.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
}
function resize(){
 const area=$('#viewport');
 if(!area.clientHeight||!active)return;
 const gap=parseFloat(getComputedStyle(area).columnGap)||0;
 const side=$('#prev').getBoundingClientRect().width;
 const w=Math.floor(Math.min(area.clientWidth-2*(gap+side)-2,(area.clientHeight-13)*active.width/active.height,active.width*1.25));
 if(w<1)return;
 $('#frame').style.setProperty('--fw',w+'px');
 $('#frame').style.setProperty('--fh',Math.round(w*active.height/active.width)+'px');
 if(device){
   device.style.width=active.width+'px';
   device.style.height=active.height+'px';
   device.style.transform='scale('+w/active.width+')';
 }
}
function liveCredits(items){
 const credit=$('#credit');
 const content=document.createDocumentFragment();
 for(const item of items){
  if(!item.href||!/^https?:\/\//i.test(item.href)){content.append(item.text);continue}
  const el=create('a',item.text);
  el.href=item.href;
  el.target='_blank';
  el.rel='noopener noreferrer';
  content.append(el);
 }
 if(!content.textContent.trim()){
   credit.replaceChildren();
   credit.hidden=true;
   return false;
 }
 credit.replaceChildren(content);
 credit.hidden=false;
 return true;
}
function displayMode(on,departing=false){
 clearTimeout(startup);
 live=!!on;
 if(trail.active())trail.show(false);
 liveState=live?'opening':'';
 $('#live').setAttribute('aria-pressed',String(live));
 $('#capture').setAttribute('aria-pressed',String(!live));
 $('#mount').hidden=!live;
 $('#screen').hidden=live;
 if(!departing)saveURL();
 updatePlay();
 $('#zoom').setAttribute('aria-label',live?'Open live preview in its own tab':'Enlarge capture');
 $('#zoom').title=live?'Open live preview in its own tab':'Enlarge capture';
 $('#live-note').hidden=!live;
 if(!live){
  $('#mount').replaceChildren();
  device=undefined;
   if(filtered.length&&!departing){
     describe(active);
     if($('#screen').complete&&$('#screen').naturalWidth)viewed('capture',active.id);
   }
  return;
 }
 const engine=active.app==='TCGer'&&active.build!=='uikit'?'SwiftAnywhere':'UIKitWeb';
 text('#source','Running in '+engine+'. Changes stay in this session.');
 const id=active.id;
 const showState=state=>{
   if(!live||active.id!==id)return;
   if(state==='interacting'){stop();return}
   const message={
     opening:active.direct?'Opening this view in the app…':'Opening the starting screen…',
     manual:'This view did not open automatically. Try the steps in the app or return to the capture.',
     ready:active.chapter?'Live story. Play advances through chapters in the reader.':
       active.direct?'Live view. Moving to another screen starts a fresh session.':
       'Live starting screen. Follow the steps in the app to reach the captured view.'
   }[state];
   if(!message)return;
   liveState=state;
   text('#live-note',message);
   $('#mount').dataset.state=state;
   if(state!=='opening')clearTimeout(startup);
   if(state==='manual')stop();
   if(state==='ready')viewed('live',id);
   if(state==='ready'&&playing)schedule();
 };
 showState('opening');
 // A long PGMaps path can still be loading tiles after the last input.
 const mapSequence=active.app==='PGMaps'&&new URLSearchParams(active.url).has('jump');
 const ride=active.id.startsWith('ski-last-spike');
 startup=setTimeout(()=>showState('manual'),engine==='SwiftAnywhere'?450000:mapSequence?560000:ride?455000:290000);
 const slot=$('#mount');
 if(device){
   device.onJump=showState;
   resize();
   device.title=active.app+' · '+active.title;
   if(device.openScreen?.(active.url,playing))return;
 }
 // Reuse the archive in the same-origin preview. A file viewer with
 // isolated frames can instead start the requested local document.
 const frame=device=create('iframe');
 frame.dataset.key=active.id;
 frame.title=active.app+' · '+active.title;
 frame.referrerPolicy='no-referrer';
 frame.showCredits=items=>frame.isConnected&&liveCredits(items);
 frame.onJump=showState;
 const status=create('span','Opening '+active.app+'…');
 status.setAttribute('role','status');
 frame.addEventListener('load',()=>status.remove(),{once:true});
 frame.src='AppPath-Glass.html'+active.url+'&embed=1';
 slot.replaceChildren(frame,status);
 resize();
}
addEventListener('message',event=>{
 if(device && event.source===device.contentWindow && event.data?.kind==='apppath-ready')
   device.onJump?.(event.data.state);
});
$('#capture').onclick=()=>{
 stop();
 if(live)displayMode(false);
 if(trail.active()){trail.show(false);describe(active)}
};
$('#live').onclick=()=>{stop();if(!live&&filtered.length)displayMode(true)};
new ResizeObserver(resize).observe($('#viewport'));
small.addEventListener('change',()=>toggleList(false));
$('#browse').onclick=()=>toggleList(true);
$('#close-list').onclick=$('#veil').onclick=()=>toggleList(false);
const lazy=new IntersectionObserver(items=>{
 for(const {target,isIntersecting} of items){
  if(!target.isConnected)continue;
  if(isIntersecting){
   if(!target.hasAttribute('src')){
     const id=target.dataset.id,preview=thumbnails[assetIndex.get(id)];
     target.src=preview?'data:image/webp;base64,'+preview:source(id);
   }
  }else if(target.hasAttribute('src'))target.removeAttribute('src');
 }
},{root:$('#entries'),rootMargin:'210px 0px'});
function entry(r,i){
 const button=create('button');
 button.className='entry';
 button.dataset.id=r.id;
 button.dataset.mark=String(marked.has(r.id));
 const img=create('img');
 img.alt='';
 img.dataset.id=r.id;
 img.decoding='async';
 const label=create('span');
 const context=r.app==='TCGer'?[editions[r.build],r.kind==='Release'?'App Store':r.group]:[r.app,r.group];
 label.append(create('strong',r.title),create('small',r.subtitle||context.join(' · ')));
 const arrow=$('#next svg').cloneNode(true);
 arrow.hidden=true;
 arrow.style.visibility='hidden';
 button.append(img,label,arrow);
 button.onclick=()=>{stop();select(i);if(small.matches)toggleList(false)};
 lazy.observe(img);
 return button;
}
function update(preferred,edition=''){
 stop();
 const base=rows.filter(r=>(!app||r.app===app) && (!onlySaved||marked.has(r.id)));
 $('#exit-path').hidden=!path;
 if(path)text('#exit-path span','Path · '+byId(path).title);
 for(const button of $('#apps').children)button.setAttribute('aria-pressed',String(app===button.dataset.app));
 $('#bookmarks').setAttribute('aria-pressed',String(onlySaved));
 $('#bookmarks span').textContent='Saved'+(marked.size?' '+marked.size:'');
 let build=options('build',base,'All builds',v=>editions[v]);
 if(edition&&app==='TCGer'&&base.some(row=>row.build===edition))build=$('#build').value=edition;
 $('#build-row').hidden=app!=='TCGer'||$('#build').options.length<3;
 const ofBuild=base.filter(r=>!build||r.build===build);
 const group=options('group',ofBuild,'All groups',s=>s==='App Store comparison'?'App Store':s);
 const grouped=ofBuild.filter(r=>!group||r.group===group);
 const kind=options('kind',grouped,'All types',kindName);
 const access=$('#access').value;
 const words=normalize($('#find').value).split(' ').filter(Boolean);
 filtered=grouped.filter(r=>(!kind||r.kind===kind) && (!story||r.parent===story||r.id===story) &&
  (!path||r.path?.first===path) &&
  (!access||access==='direct'&&r.direct||access==='taps'&&taps[r.id]?.length||access==='steps'&&!r.direct&&!r.captureOnly||
   access==='isolated'&&r.captureOnly||
   access==='unseen'&&!seen.capture.has(r.id)||access==='pending'&&r.direct&&!seen.live.has(r.id)) &&
  words.every(word=>r.search.includes(word)));
 if(path)filtered.sort((a,b)=>a.path.order-b.path.order);
 $('#search kbd').hidden=!!$('#find').value;
 $('#count').textContent=filtered.length;
 const empty=filtered.length===0;
 for(const id of ['#viewport','#transport','#details','#zoom','#presentation'])$(id).hidden=empty;
 $('#empty').hidden=!empty;
 $('#export').disabled=empty;
 const candidate=preferred||active;
 const found=filtered.indexOf(candidate);
 lazy.disconnect();
 buttons=filtered.map(entry);
 $('#entries').replaceChildren(...buttons);
 if(empty){
  displayMode(false);
  const message=access==='unseen'?'No unseen captures in this selection.':
    access==='pending'?'No unopened direct views in this selection.':'No results';
  const p=create('p',onlySaved&&!marked.size?'Bookmark a screen to find it here.':message);
  p.className='zero';
  $('#entries').append(p);
  $('#entries').scrollTop=0;
  text('#app-name','');
  return;
 }
 select(found<0?0:found);
}
function describe(r){
 text('#section',r.group);
 text('#title',r.title);
 text('#app-name',r.app==='Samples'?r.title:r.app);
 text('#subtitle',r.subtitle||r.area||'');
 text('#note',r.note);
 text('#edition',editions[r.build]);
 text('#size',r.width+' × '+r.height+' pt');
 $('#chapter-row').hidden=!r.chapter;
 if(r.chapter)text('#chapter',r.chapter+' of '+r.chapterCount);
 $('#directions').hidden=!r.steps.length;
 $('#steps').replaceChildren(...r.steps.map(s=>create('li',s)));
 $('#open').href='AppPath-Glass.html'+r.url;
 $('#open span').textContent=r.captureOnly?'Open app dashboard':r.direct?'Open interactive view':'Open starting screen';
 $('#book').hidden=!(story||r.parent||r.group==='Map stories'&&r.kind==='Project');
 $('#book').textContent=story?'Show all stories':'View this story';
 $('#save').setAttribute('aria-pressed',String(marked.has(r.id)));
 $('#save').title=marked.has(r.id)?'Remove bookmark':'Bookmark screen';
 const isMap=r.app==='PGMaps';
 $('#credit').textContent=defaultCredit;
 $('#credit').hidden=!isMap||['Saved items','Saved','Online workspaces'].includes(r.group);
 const engine=r.app==='TCGer'&&r.build!=='uikit'?'SwiftAnywhere':'UIKitWeb';
 let suffix=r.direct?'Open the view to use the controls.':'Follow the steps above in a fresh session.';
 if(r.asset!==r.id)suffix='This route opens the same view as '+byId(r.asset).title+'.';
 if(r.kind==='Release')suffix='The App Store image loads only in the comparison.';
 if(r.captureOnly)suffix='Capture only. This screen has no verified path from the dashboard.';
 text('#source','Captured in '+engine+'. '+suffix);
 const details=$('#details');
 details.scrollTop=0;
}
function timeline(i,length,tour=false){
 const progress=$('#progress');
 progress.max=length;
 progress.value=i+1;
 progress.disabled=length===1;
 progress.setAttribute('aria-label',tour?'Tour position':'Screen number');
 progress.setAttribute('aria-valuetext',(i+1)+' of '+length+', '+active.title);
 text('#position',(i+1)+' / '+length);
 $('#prev').disabled=!i;
 $('#next').disabled=i===length-1;
 $('#prev').setAttribute('aria-label',tour?'Previous tour step':'Previous screen');
 $('#next').setAttribute('aria-label',tour?'Next tour step':'Next screen');
}
function select(n){
 if(!filtered.length)return;
 const i=Math.max(0,Math.min(filtered.length-1,n));
 const old=buttons[position];
 if(old){old.removeAttribute('aria-current');old.querySelector('svg').style.visibility='hidden'}
 const r=active=filtered[i];
 $('#live').disabled=!!r.captureOnly;
 $('#live').title=r.captureOnly?'This view is available as a capture only.':'Open in the app';
 text('#path',r.path?(path?'Exit path':'View this path · '+r.path.count+' screens'):'');
 position=i;
 buttons[i].setAttribute('aria-current','true');
 buttons[i].querySelector('svg').style.visibility='';
 timeline(i,filtered.length);
 updatePlay();
 $('#lost').hidden=true;
 const el=$('#screen');
 el.alt=r.title+(r.subtitle?' · '+r.subtitle:'')+' in '+r.app;
 const counter=++rendered;
 el.onload=()=>{if(counter===rendered&&!live)viewed('capture',r.id)};
 el.src=source(r.id);
 if(live&&r.captureOnly)displayMode(false);
 if($('#enlarged').open)zoom();
 if(!live||device?.dataset.key!==r.id){
  describe(r);
  if(live){displayMode(true);device.dataset.key=r.id}
 }
 trail.render();
 center();resize();saveURL();
 document.title=r.title+' • AppPath';
 if(playing){
  clearTimeout(timer);
  if(trail.active()?trail.done():nextIndex(i)<0)stop();
  else if(live)schedule();
  else el.decode().catch(()=>{}).then(()=>{if(counter===rendered&&playing)schedule()});
 }
}
function nextIndex(after){
 for(let i=after+1;i<filtered.length;i++)if(!live||filtered[i].direct)return i;
 return -1;
}
function updatePlay(){
 if(trail.active()){
   $('#play').disabled=!trail.playable();
   $('#play').title=$('#play').disabled?'No further recorded actions':
      trail.goal()?'Play the route to this screen (Space)':
      trail.prefix()==='tour='?'Play every action in this build (Space)':'Play linked captures (Space)';
   return;
 }
 const first=nextIndex(-1);
 const disabled=first<0||nextIndex(first)<0;
 $('#play').disabled=disabled;
 $('#play').title=live?(disabled?'Live playback needs two views that open directly':'Play views that open directly (Space)'):'Play or pause (Space)';
}
function schedule(){
 clearTimeout(timer);
 if(!playing||live&&liveState!=='ready')return;
 if(trail.active()){
   if(trail.done())return stop();
   timer=setTimeout(trail.advance,Number($('#speed').value));
   return;
 }
 const next=nextIndex(position);
 if(next<0)return stop();
 timer=setTimeout(()=>select(next),Number($('#speed').value));
}
function play(active){
 playing=active;
 $('#play').setAttribute('aria-pressed',String(active));
 $('#play').setAttribute('aria-label',active?'Pause walkthrough':'Play walkthrough');
 $('#play use').setAttribute('href',active?'#i-pause':'#i-go');
 if(trail.active())trail.status();
}
function stop(){clearTimeout(timer);play(false)}
function toggle(){
 if(playing)return stop();
 if($('#play').disabled)return;
 if(trail.active()){
   if(!trail.begin())return;
   play(true);
   return schedule();
 }
 play(true);
 const next=nextIndex(position);
 if(next<0)select(nextIndex(-1));
 else if(live&&(!active.direct||liveState==='manual'))select(next);
 else schedule();
}
$('#play').onclick=toggle;
$('#speed').onchange=()=>{if(playing)schedule()};
function seek(value,relative=false){
 stop();
 if(!trail.seek(value,relative))select(relative?position+value:value);
}
$('#prev').onclick=()=>seek(-1,true);
$('#next').onclick=()=>seek(1,true);
$('#progress').oninput=e=>seek(+e.target.value-1);
$('#bookmarks').onclick=()=>{onlySaved=!onlySaved;path=story='';update()};
$('#save').onclick=()=>{
 if(marked.has(active.id))marked.delete(active.id);else marked.add(active.id);
 try{localStorage.setItem(version,JSON.stringify([...marked]))}catch{}
 $('#save').setAttribute('aria-pressed',String(marked.has(active.id)));
 $('#save').title=marked.has(active.id)?'Remove bookmark':'Bookmark screen';
 update();
};
$('#book').onclick=()=>{
 const old=active;
 app='PGMaps';story=story?'':active.parent||active.id;
 onlySaved=false;$('#find').value='';$('#build').value='';$('#kind').value='';$('#access').value='';
 $('#group').value='Map stories';update(old);
 if(small.matches)toggleList(true);
};
$('#exit-path').onclick=$('#path').onclick=()=>{
 const old=active;
 path=path?'':old.path.first;
 app=old.app;
 story='';onlySaved=false;
 for(const id of ['find','kind','group','access','build'])$('#'+id).value='';
 update(path?byId(path):old);
 if(small.matches)toggleList(!!path);
};
$('#clear').onclick=$('#empty button').onclick=()=>changeApp('');
$('#find').oninput=()=>{path=story='';if(live)displayMode(false);update()};
for(const item of ['group','kind','build','access'])$('#'+item).onchange=()=>{
 path='';
 if(item!=='kind'||(item==='kind'&&$('#kind').value&&!['Chapter','Map','Project'].includes($('#kind').value)))story='';
 update();
};
$('#export').onclick=()=>{
 const data=filtered.map(({search,asset,...r})=>({...r,bookmarked:marked.has(r.id),
   seen:seen.capture.has(r.id),openedLive:seen.live.has(r.id),
   ...(r.direct?{live:'AppPath-Views.html#live='+r.id}:{}),
   link:r.captureOnly?'AppPath-Views.html#'+r.id:'AppPath-Glass.html'+r.url}));
 download(data,'AppPath-screens.json');
};
function download(data,filename){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
 const a=create('a');
 a.download=filename;a.href=url;a.click();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function zoom(){
 stop();
 if(live){$('#open').click();return}
 const img=$('#large');
 img.src=$('#screen').src;
 img.alt=$('#screen').alt;
 if(!$('#enlarged').open)$('#enlarged').showModal();
 $('#enlarged').scrollTop=0;
}
let gesture;
$('#screen').onpointerdown=e=>{if(e.isPrimary)gesture=[e.clientX,e.clientY]};
$('#screen').onpointerup=e=>{
 if(!e.isPrimary||!gesture)return;
 const dx=e.clientX-gesture[0],dy=e.clientY-gesture[1];
 gesture=null;
 if(Math.abs(dx)>36&&Math.abs(dx)>1.45*Math.abs(dy))seek(-Math.sign(dx),true);
 else if(Math.hypot(dx,dy)<8)zoom();
};
$('#screen').onpointercancel=()=>gesture=null;
$('#screen').onerror=()=>{$('#lost').hidden=false;stop()};
$('#zoom').onclick=zoom;
function showCoverage(){
 const tbody=$('#coverage tbody');
 tbody.replaceChildren(...apps.map(name=>{
   const group=rows.filter(r=>r.app===name);
   const live=group.filter(r=>r.direct);
   const tr=create('tr'),head=create('th',name);
   head.scope='row';
   tr.append(head,create('td',group.filter(r=>seen.capture.has(r.id)).length+' / '+group.length),
     create('td',live.filter(r=>seen.live.has(r.id)).length+' / '+live.length));
   return tr;
 }));
 $('#forget').disabled=!seen.capture.size&&!seen.live.size&&!seen.action.size;
 text('#action-history',validKeys.size?seen.action.size+' of '+validKeys.size+
   ' recorded actions reviewed. In Actions, choose Play remaining to pick up where you left off in that build.':'');
}
function clearing(confirm){
 $('#forget').hidden=confirm;
 $('#forget-check').hidden=!confirm;
}
$('#help').onclick=()=>{stop();clearing(false);showCoverage();$('#about').showModal()};
$('#forget').onclick=()=>{clearing(true);$('#keep').focus()};
$('#keep').onclick=()=>{clearing(false);$('#forget').focus()};
$('#confirm-forget').onclick=()=>{
 for(const mode of Object.keys(seen))seen[mode].clear();
 saveHistory();
 clearing(false);
 showCoverage();
 trail.status();
 $('#about .close').focus();
};
for(const dialog of document.querySelectorAll('dialog')){
 dialog.querySelector('.close').onclick=()=>dialog.close();
 dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
}
text('#summary',stats.screens+' saved paths cover '+stats.images+' distinct images. PGMaps includes '+stats.pgRoutes+
 ' routes and '+stats.byKind.Chapter+' chapters in '+stats.books+' stories. Use the build menu under TCGer to compare versions.');
text('#example-scope',stats.byKind.Example?stats.byKind.Example+' TCGer examples are separate Swift previews. They show individual components without walking through the app.':'');
$('#access option[value=isolated]').hidden=!stats.byKind.Isolated;
text('#isolated-scope',stats.byKind.Isolated?stats.byKind.Isolated+' isolated TCGer views are captures only. We opened them directly from their Swift declarations with sample inputs. They do not count toward navigation coverage.':'');
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){stop();return}
 if(live&&liveState==='ready')viewed('live',active.id);
 if(!live&&$('#screen').complete&&$('#screen').naturalWidth)viewed('capture',active.id);
});
document.onkeydown=e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||$('#about').open||$('#paths').open)return;
 if(e.key==='Escape'&&$('#index').classList.contains('open')){toggleList(false);return}
 if(e.target.matches('select,input'))return;
 if(!$('#enlarged').open&&e.key==='/'){
   e.preventDefault();stop();if(small.matches)toggleList(true);$('#find').focus();return;
 }
 if(!filtered.length)return;
 if(e.key===' '&&!e.target.matches('button,a,summary')){e.preventDefault();toggle();return}
 const actions={ArrowLeft:-1,ArrowRight:1,Home:0,End:Infinity};
 if(Object.hasOwn(actions,e.key)){e.preventDefault();seek(actions[e.key],e.key.startsWith('Arrow'))}
};
// A link identifies one reviewed destination. Never use a fragment as
// a device URL or as instructions to run in an app. Opening a link does
// not start a timer or replay the actions from a captured tour.
function liveLink(section){
 if(!section.startsWith('live='))return;
 const row=index.get(section.slice(5));
 return row&&!row.captureOnly?row:undefined;
}
function openLiveLink(row){
 active=row;
 changeApp(row.app,row.build,row.chapter?row.parent:'');
 displayMode(true);
}
addEventListener('hashchange',()=>{
 if(['paths','stories','source','back-paths','inputs','well-inputs','search-inputs','card-inputs'].includes(location.hash.slice(1)))return;
 const target=anchor(),tour=location.hash.startsWith('#tour=');
 const route=location.hash.startsWith('#route=');
 const follow=tour||location.hash.startsWith('#taps=');
 const liveTarget=liveLink(location.hash.slice(1));
 if(!route&&target===active&&live===!!liveTarget&&trail.prefix()===(tour?'tour=':follow?'taps=':''))return;
 if($('#paths').open)$('#paths').close();
 if(live)displayMode(false,true);
 if(liveTarget){
   if(trail.active())trail.show(false);
   return openLiveLink(liveTarget);
 }
 active=target;changeApp(follow||route?target.app:'',follow||route?target.build:'');
 trail.show(follow,tour);
 if(route)trail.trace(target);
});
if(liveLink(entrySection))openLiveLink(active);
else if(/^(?:taps|tour|route)=/.test(entrySection))changeApp(active.app,active.build);
else update();
if(entrySection.startsWith('route='))trail.trace(active);
