const one=(selector,inNode=document)=>inNode.querySelector(selector);
const many=(selector,inNode=document)=>[...inNode.querySelectorAll(selector)];
const hasAsset=(key)=>Object.hasOwn(payload,key);
window.hasAsset=hasAsset;
const decode=(encoded)=>Uint8Array.fromBase64?Uint8Array.fromBase64(encoded):Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
const getData=(key)=>JSON.parse(new TextDecoder().decode(decode(payload[key])));
window.asset=async (key)=>{
  if(!hasAsset(key)) throw Error('Missing resource '+key);
  const data=new Blob([decode(payload[key])]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(data).arrayBuffer());
};
const groups=getData('routes');
const drawFrames=getData('isomer');
const locations=Object.values(groups).flat();
const iosShots=[
  ['swift-home','Dashboard'],['swift-cards','First editions'],['swift-change','After adding Sunburst'],
  ['swift-trade','Trade binder'],['swift-colors','Binder color picker'],['swift-no','Empty collections'],
  ['swift-setup','Initial setup'],['swift-table','UIKit settings'],['swift-contacts','UIKit contacts'],
  ['swift-probe','Shared test after taps'],['swift-bar','PGMaps · Original symbols'],
  ['swift-tab','PGMaps · New Explore icon'],['swift-last-before','PGMaps · Original Field icon'],
  ['swift-last','PGMaps · New Field icon']
];
const wholeApp=[
  ['home','Dashboard'],['favorites','Favorites Binder'],['list','List layout'],['editor','Edit binder'],
  ['renamed','Renamed binder'],['back','Updated dashboard'],['binders','Collections'],
  ['add','Collection actions'],['new','New binder'],['created','Lab picks'],['empty','Empty binder'],
  ['wishes','Wishlists'],['want','Want List'],['scan','Camera unavailable'],['settings','Settings'],
  ['reset','After restart'],['search','Card search'],['query','Searching for Lotus'],['card','Card in binder'],
  ['library','Game Libraries'],['list-old','My collection · Initial test'],
  ['before','Dashboard · Original navigation'],['tab-before','Tabs · Original navigation']
].map(([k,n])=>['full-'+k,n]);
if(hasAsset('app-actions'))wholeApp.push(...getData('app-actions'));
const modes={
 pgmaps:{name:'PGMaps · New controls',short:'PGMaps',live:true,caption:'UIKitWeb · Swift tabs and sheet heights',routes:groups},
 tcger:{name:'TCGer · iOS preview',short:'TCGer iOS',live:true,caption:'UIKitWeb · Selected SwiftUI views',routes:[['dashboard','Local collection']]},
 reader:{name:'PGMaps · Story comparison',short:'Story captures',caption:'The Diverse Prague · Saved images',routes:[
   ['story-before','Original toolbar'],['story-fixed','Corrected intro'],['story-map','Full map'],['story-then','1816 and urban patterns']
 ]},
 classic:{name:'PGMaps · Classic controls',short:'Classic',live:true,caption:'UIKitWeb · Original tabs and sheets',routes:groups},
 cacao:{name:'Cacao · AppPath SVG',short:'Cacao',live:true,caption:'Cacao · Swift to WebAssembly and SVG',routes:[['cards','TCGer dashboard'],['probe','Card and transit test']]},
 rune:{name:'Rune preview · AppPath HTML',short:'Rune HTML',live:true,caption:'SwiftUILinux · Interactive HTML controls',routes:[['cards','TCGer dashboard'],['probe','Card and transit test']]},
 project:{name:'TCGer app · Local build',short:'TCGer app',live:true,caption:'SwiftAnywhere · Separate local build',routes:[['local','On-device sample collection']]},
 full:{name:'TCGer app · Captures',short:'TCGer app',caption:'Adapted iOS project · Saved images',routes:wholeApp},
 swift:{name:'SwiftAnywhere · Views',short:'SwiftAnywhere',caption:'Compiled Swift views · Saved images',routes:iosShots},
 openkit:{name:'OpenUIKit · PGMaps bar',short:'OpenUIKit',caption:'Linux UIKit test · Saved images',routes:[
   ['open-bar','Explore · Original symbols'],['open-tab','Explore · New icons'],['open-maps','Maps'],
   ['open-saved','Saved'],['open-field-before','Field · Original symbols'],['open-field','Field · New icons'],['open-again','Return to Explore']
 ]},
 isim:{name:'isim · Captures',short:'isim',caption:'Linux simulator · Saved images',routes:nativeRoutes},
 linux:{name:'TCGer app · isim captures',short:'TCGer on Linux',caption:'Adapted iOS project in isim · Saved images',routes:getData('iosproject')},
 rust:{name:'ios-runtime · Rust controls',short:'Rust',caption:'Linux host test · Saved images',routes:[
   ...['original','custom'].flatMap(kind=>['Explore','Maps','Saved','Field'].map(tab=>['rust-'+kind+'-'+tab.toLowerCase(),tab+' · '+(kind==='original'?'Original symbols':'Template icons')])),
   ['rust-plus','Add a copy'],['rust-saved','Save the stop'],['rust-minus','Remove a copy'],['rust-reset','Remove the stop']
 ]},
 mysim:{name:'TCGer · MyOpenSim',short:'React Native',caption:'React Native client · Saved images',routes:[['rn-dashboard','Demo dashboard'],['rn-binders','Binders'],['rn-cards','First editions'],['rn-home','Welcome'],['rn-before','Original icons']]},
 isomer:{name:'Isomer',short:'Isomer',caption:'Recorded drawing commands · Browser fonts',routes:drawFrames.map(([name],i)=>[String(i),['Dashboard','First editions','Added Sunburst','Updated dashboard','Collections','Trade binder','All collections','Settings','Shared test','Add a copy','Save a stop','Remove copy','Remove stop'][i]||name])},
 openui:{name:'SwiftOpenUI',short:'SwiftOpenUI',live:true,caption:'SwiftUI sample · Browser DOM',routes:[['probe','Card and transit test']]},
 stateui:{name:'StateUI',short:'StateUI',live:true,caption:'StateUI · Browser DOM',routes:[['probe','Card and transit test']]},
 sim:{name:'SimuWeb',short:'SimuWeb',caption:'Linux guest · Tap to enlarge',routes:[['guest','Boot result']]},
};
if(nativeKey){
  modes.hybrid={name:'PGMaps · isim tabs',short:'PGMaps + isim',live:true,caption:'Local Linux tab bar · Web map',routes:groups};
  one('[data-preset="hybrid"]').hidden=false;
  modes.native={name:'isim · Local device',short:'isim',live:true,caption:'Linux simulator · Updates after input',
    routes:[['cards','TCGer · Swift dashboard'],['tabs','PGMaps · Swift tab bar'],['test','Shared interaction test']]};
  one('[data-preset="native"]').hidden=false;
  if(nativeProject){
    modes.native.routes.unshift(['ios','TCGer · iOS app']);
    one('[data-preset="devices"]').hidden=false;
  }
}
const presets={
  rust:[['rust','rust-original-explore'],['rust','rust-custom-explore'],'PGMaps symbols in Rust','Compare the two tab bars. The built-in library left Explore and Maps blank. Eight template images supply the missing states. Use the screen menus to review the card and stop test.'],
  iosbuilds:[['linux','linux-home'],['full','full-home'],'Same iOS project','These captures come from separate ports of the same Swift project. Choose Favorites Binder or the editor in both menus. Use TCGer app for the interactive browser build.'],
  isim:[['isim','isim-dashboard'],['isim','isim-field'],'isim on Linux','Browse the recorded screens with the selectors. The left phone uses the same Swift dashboard as UIKitWeb. The right phone shows PGMaps’ four original symbol names and delegate.'],
  pair:[['pgmaps','explore'],['tcger','dashboard'],'Try both apps','Both previews run locally. You can interact with the map and edit the sample card collection.'],
  maps:[['pgmaps','search'],['classic','search'],'Move the sheet','Drag the gray handle up and down in the new preview. Try zooming the map while Search is open.'],
  story:[['pgmaps','project-example-prague'],['reader','story-before'],'Read The Diverse Prague','The embedded story used to stretch the toolbar icons to the height of the phone. Each widget now has its own document. Compare the live reader with the earlier capture.'],
  ios:[['tcger','dashboard'],['swift','swift-home'],'Same dashboard','Compare the staged Swift views. You can edit the UIKitWeb version and browse the saved SwiftAnywhere screens.'],
  svg:[['tcger','dashboard'],['cacao','cards'],'Two live dashboards','Try the same edit on each side. The Swift views use the same sample records. One renderer draws on a canvas and the other draws SVG.'],
  dom:[['tcger','dashboard'],['rune','cards'],'Swift views in HTML','Edit the dashboard on either phone. The second phone builds an HTML control for each view in the Swift scene. Keyboard navigation works there too.'],
  project:[['project','local'],['tcger','dashboard'],'TCGer for iOS','The larger app opens from the separate local file. The smaller UIKitWeb dashboard uses different sample cards. Both sessions reset when reopened.'],
  full:[['full','full-before'],['full','full-home'],'TCGer for iOS','Compare the original tab declarations with the working tab labels. The actual iOS target uses a different collection from the smaller dashboard test.'],
  icons:[['openkit','open-bar'],['openkit','open-tab'],'PGMaps icons','Compare the original symbol calls with templates generated from the AppPath drawings. Enlarge either capture to inspect it.'],
  shoticons:[['swift','swift-bar'],['swift','swift-tab'],'SwiftAnywhere tabs','See how the selected Explore symbol changes when the renderer receives a template image. Choose Field for the last tab.'],
  tests:[['openui','probe'],['cacao','probe'],'Two SwiftUI tests','Add one copy, then save the stop. Both phones run the same short SwiftUI view. Try undoing the two changes.'],
  stateui:[['stateui','probe'],['openui','probe'],'Two browser controls','Try Add copy and Save stop on both phones. The left phone runs a StateUI port and the right runs the original SwiftUI test through SwiftOpenUI.'],
  rh:[['tcger','dashboard'],['mysim','rn-dashboard'],'Two clients','One project has two mobile interfaces. MyOpenSim runs the React Native client with its own layout.'],
  sheets:[['swift','swift-cards'],['isomer','1'],'Binder rendering','These two captures show First editions. Compare row positions, symbols and text wrapping.'],
  guest:[['sim','guest'],['swift','swift-table'],'What can boot','The guest terminal is a Linux system. The UIKit table is a separate SwiftAnywhere capture.'],
};
if(hasAsset('app-actions')){
  one('[data-preset="inventory"]').hidden=false;
  presets.inventory=[['linux','linux-add-home'],['full','edit-more-copies'],'Adding Black Lotus','Each test created Card Show and added one card. Both dashboards now show three binders and 13 copies. Use the menus to inspect individual actions.'];
  presets.wishlist=[['linux','linux-wish-one-reopened'],['full','edit-one'],'Reopening a wishlist','Both copies of Card Expo show the same card. The Linux session used a fresh inventory. The browser session followed a binder edit.'];
}
if(nativeProject){
  presets.iosbuilds=[['native','ios'],['project','local'],'Two live iOS builds','Try Favorites Binder in each copy of TCGer. The left app runs on Linux. The right app runs inside your browser. Changes stay in their own sessions.'];
  presets.devices=[['hybrid','explore'],['native','ios'],'PGMaps and TCGer','PGMaps combines a UIKit bar running on Linux with its browser map. The second phone runs the adapted iOS project in another Linux session. Tap a binder to open it.'];
}
if(nativeKey)presets.hybrid=[['hybrid','explore'],['native','cards'],'PGMaps and TCGer','PGMaps sends each tab press to a UIKit controller in isim. Its delegate drives the app and its returned pixels draw the bar. The rest of PGMaps uses UIKitWeb and MapLibre.'];
if(nativeKey)presets.native=[['native','cards'],['native','tabs'],'Two Linux devices','Tap either phone or focus a control with Tab and press Enter. Each device updates after your input. Restart a device to clear its session.'];
const routesFor=(m)=>Array.isArray(m.routes)?m.routes:locations;
const panes=[];
let active=0;
let chosen='';
function fit(){
  for(const pane of panes){
    const w=pane.root.clientWidth;
    if(!w)continue;
    // Leave space for wrapped presets, the phone bezel and its caption.
    const available = innerWidth > 720
      ? innerHeight - (pane.root.getBoundingClientRect().top + scrollY) - 147
      : innerHeight - 278;
    const scale = Math.min(1, (w - 23) / 402, Math.max(478, available) / 874);
    const el=pane.stage;
    el.style.width=(402*scale)+'px';el.style.height=(874*scale)+'px';
    if(el.firstElementChild)el.firstElementChild.style.transform='scale('+scale+')';
  }
}
function drawList(index){
  const canvas=document.createElement('canvas');
  canvas.width=804;canvas.height=1748;canvas.setAttribute('role','img');
  const ctx=canvas.getContext('2d');
  ctx.scale(2,2);ctx.fillStyle='white';ctx.fillRect(0,0,402,874);
  const description=[];
  for(const op of drawFrames[index][1].split('\n')){
    const type=op.split(' ')[0];
    if(type==='popClip'){ctx.restore();continue;}
    const box=op.match(/\(([-.0-9,]+)\)/);
    if(!box)continue;
    const [x,y,w,h]=box[1].split(',').map(Number);
    const color=op.match(/#[0-9a-f]+$/i)?.[0]||'#000';
    const r=Number(op.match(/ r([.\d]+)/)?.[1]||0);
    const weight=Number(op.match(/ w([.\d]+)/)?.[1]||1);
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);
    if(type==='pushClip'){ctx.save();ctx.clip();}
    if(type==='fillRect'){ctx.fillStyle=color;ctx.fill();}
    if(type==='strokeRect'){ctx.lineWidth=weight;ctx.strokeStyle=color;ctx.stroke();}
    if(type==='shadow'){
      const blur=Number(op.match(/ blur([.\d]+)/)?.[1]||0);
      ctx.save();ctx.shadowColor=color;ctx.shadowBlur=blur*2;ctx.shadowOffsetY=4;ctx.fillStyle=color;ctx.fill();ctx.restore();
    }
    if(type==='text'){
      const label=op.match(/^text "(.*)" \(/)?.[1];
      if(!label)continue;
      description.push(label);
      const size=Number(op.match(/ s([.\d]+)/)?.[1]||16);
      ctx.textBaseline='middle';ctx.fillStyle=color;
      ctx.font=weight+' '+size+'px system-ui,sans-serif';
      ctx.fillText(label,x,y+h/2,w);
    }
  }
  canvas.setAttribute('aria-label',description.join(', '));
  return canvas;
}
function embed(mode, route, slot, requested){
  const frame=document.createElement('iframe');
  if(mode==='hybrid'){
    frame.device=mapTabDevice(slot);
    frame.dispose=frame.device.dispose;
  }
  frame.title=modes[mode].name;
  const destination = slot===0 && route===initialView && mode==='pgmaps'
    ? {route,chapter:params.get('chapter'),map:params.get('map')} : {route};
  if (mode==='pgmaps' && requested !== route)destination.shortcut=requested;
  frame.name=JSON.stringify({mode,route,destination});
  frame.referrerPolicy='no-referrer';
  const html='<!doctype html><html lang="en"><meta charset="utf-8"><style>*{margin:0;padding:0;box-sizing:border-box}html,body,#app{height:100%;width:100%;font:16px system-ui;overflow:hidden}#app{position:relative}#status{position:absolute;inset:0;z-index:100;display:grid;place-items:center;color:#32465a;background:#f6f8fb;padding:28px}</style><body><div id="root"></div><div id="status" role="status">Starting '+modes[mode].short+'…</div><scr'+'ipt>'+player+'<\/script></body></html>';
  // MapLibre compares the URL origin of the document and its workers.
  // An HTTP page must give the map its own same-origin blob URL. With
  // srcdoc the URL is about:srcdoc and the tile replies are discarded.
  if ((['pgmaps','classic','hybrid'].includes(mode)) && /^https?:$/.test(location.protocol)) {
    frame.src = URL.createObjectURL(new Blob([html], {type: 'text/html'}));
  } else frame.srcdoc = html;
  return frame;
}
function inspect(index) {
  active=index;
  for(const [i,pane] of panes.entries()){
    pane.root.dataset.hide=String(index!==i);
    const entry=many('#phones button')[i];
    entry.setAttribute('aria-pressed',String(index===i));
    entry.textContent=(i?'B · ':'A · ')+modes[pane.mode.value].short;
  }
  fit();
}
function notes(){
  const preset=presets[chosen];
  one('#heading').textContent=preset?.[2]||'Your comparison';
  one('#intro').textContent=preset?.[3]||'Use the selectors to switch apps or inspect another screen. Live previews respond to taps. Captures show recorded results.';
  one('#tips').replaceChildren();
  one('#fullTip').hidden=!panes.some(p=>['project','full'].includes(p.mode.value));
  one('#captures').textContent=chosen==='full'?'Try interactive app':'Compare saved screens';
  for(const [i,pane] of panes.entries()){
    const mode=pane.mode.value;
    const info=modes[mode];
    const [id,label,instructions,route]=routesFor(info).find(r=>r[0]===pane.route.value);
    const tips={
      reader: id==='story-before'?'This capture shows the original layout bug. Use the selector above it to see the corrected introduction, full map and historical comparison.':'This is a saved view from the seven-chapter story. The interactive phone also supports horizontal swipes across the text.',
      pgmaps: id==='project-example-prague'?'Choose a chapter by its title or swipe across the article. Chapter four compares the 1816 plan with later maps. Try dragging the divider.':id.startsWith('project-')?'Read the story on the map. Use the screen selector above the phone to open another project.':'Drag across the icons to switch tabs. Use the magnifier to open Search, then drag the sheet upward.',
      classic: 'These tabs retain the text labels. The original sheet uses a fixed maximum height and covers the map with a dismissal area.',
      tcger: 'Open First editions and tap + on Sunburst. Return to see 13 copies and $143. To try the editor, open Collections and tap New Binder.',
      isim:id.startsWith('isim-') && ['explore','field','home','maps','bookmarks'].includes(id.slice(5))
        ? 'All four tabs sent the selected ID to the app. The check uses the classic system image calls in PGMaps.'
        : 'See the saved states from the dashboard, price toggle, both binders and the card and transit test. Use the Linux launcher for live taps.',
      hybrid:'Choose Maps, Saved, Field or Explore. Wait for the selected symbol to turn blue. You can also focus the tab bar and press the arrow keys.',
      rust:'These frames come from a Rust program that uses UIKit controls directly on Linux. Two copies cost $84. The saved stop is 180053.',
      linux:'These images show the app in isim on Linux. Look at the navigation bar, card covers and text wrapping. Open the local launcher to interact with this build.',
      native:id==='tabs'?'Choose a different section with the four Swift tab buttons. This test isolates the tab bar from the rest of PGMaps.':
        id==='ios'?'Open Favorites Binder and choose List. In Wishlists, tap Want List. To search, open the magnifying glass on Home, choose My Collection and enter Lotus.':
        id==='cards'?'Open First editions. Add one Sunburst, go back and check for 13 copies worth $143. Try the pricing switch in Settings.':'Add a copy and save stop 180053. Undo both changes.',
      project:'Open Favorites Binder or try Collections, Wishlists, Scan and Settings. The camera and live accounts are unavailable in this local build.',
      full:id.endsWith('before')?'The first attempt used the original SwiftUI tabs. Their icons and labels did not render correctly.':'Choose the next screen in the menu to follow the edit, wishlist and card search tests. Click to enlarge.',
      openkit:id.endsWith('before')||id==='open-bar'?'The source asks for system symbols. Some have no artwork here.':'The four glyphs come from the same drawings as the PGMaps browser controls. Switch screens to see every selected state.',
      rune:id==='probe'?'Add one copy and save the transit stop, then undo both edits.':'Add a Sunburst in First editions and return to check $143. Try Settings, turn off pricing and go Home. The count stays at 13.',
      cacao:id==='probe'?'Add copy should show $84. Save stop should mark 180053 as saved. Try Tab and Enter too.':'Choose First editions, tap + beside Sunburst, then go back. The browser sends every tap to Swift. The collection should now be worth $143.',
      swift:id.startsWith('swift-tab')||id.startsWith('swift-last')||id==='swift-bar'?'Compare Explore and Field before and after adding template icons.':'Use the second menu to see the $143 update, both binders and additional iOS views. These images came from SwiftAnywhere on Linux.',
      isomer:'Switch steps to inspect the recorded Swift drawing output. Adding Sunburst raised the total to $143.',
      mysim:'Switch between Welcome, Dashboard, Binders and First editions. Compare the original icons to the new ones. Some card art is unavailable.',
      openui:'Add copy changes $42 to $84. Save stop changes the caption to “Stop 180053 saved”. Both actions can be undone.',
      stateui:'Try Add copy and Save stop. The StateUI port also handles removal and keyboard selection.',
      sim:'The guest reported Debian 13 on ARM64. Click the image for a closer look. No iOS runtime was installed.',
    };
    const section=document.createElement('section');
    const header=document.createElement('h3');
    const tag=document.createElement('span');
    tag.className='step';tag.textContent=i?'B':'A';
    header.append(tag,info.short);
    const copy=document.createElement('p');
    copy.textContent=tips[mode];
    section.append(header,copy);
    if((mode==='pgmaps'||mode==='classic')&&id!=='explore'&&instructions){
      const detail=document.createElement('p');
      detail.textContent=id.startsWith('project-')?label+' · '+instructions:mode==='pgmaps' && route && route!==id?'To repeat this view, follow these steps. '+instructions:instructions;
      section.append(detail);
    }
    one('#tips').append(section);
  }
  many('.presets button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.preset===chosen)));
  inspect(active);
}
function makePane(i){
  const root=one('#slot').content.firstElementChild.cloneNode(true);
  one('.grid').insertBefore(root,one('.notes'));
  const mode=one('.mode',root),route=one('.route',root),stage=one('.stage',root);
  const suffix=i?' B':' A';
  mode.setAttribute('aria-label','Renderer'+suffix);
  route.setAttribute('aria-label','Screen'+suffix);
  one('button',root).setAttribute('aria-label','Restart preview'+suffix);
  for(const [id,info] of Object.entries(modes))mode.add(new Option(info.name,id));
  function restart(){
    const info=modes[mode.value];
    const [id,title,,entry=id]=routesFor(info).find(r=>r[0]===route.value);
    const badge=one('.badge',root);
    badge.dataset.static=String(!info.live);
    badge.textContent=info.live?'Live':'Capture';
    one('figcaption',root).textContent=info.caption;
    let el;
    if(mode.value==='project')el=buildPhone(badge);
    else if(mode.value==='native')el=nativePhone(i,entry,badge);
    else if(info.live){
      el=embed(mode.value,entry,i,id);
      if(mode.value==='pgmaps' && entry!==id)el.addEventListener('previewstate',e=>{
        if(!el.isConnected)return;
        badge.textContent=e.detail==='opening'?'Opening…':'Live';
        one('figcaption',root).textContent=e.detail==='manual'?'Use the steps below to reach '+title:info.caption;
      });
    }
    else if(mode.value==='isomer')el=drawList(Number(id));
    else {
      el=document.createElement('img');el.alt=info.name+' — '+title;
      el.src='data:image/png;base64,'+payload[id];
      if(['guest','swift-table','swift-contacts'].includes(id))el.className='wide';
      el.tabIndex=0;el.title='Enlarge capture';
      el.style.cursor='zoom-in';
      el.onclick=()=>{const d=one('dialog');const img=one('img',d);img.src=el.src;img.alt=el.alt;d.showModal();};
      el.onkeydown=e=>{if(e.key==='Enter')el.click()};
    }
    const previous = stage.firstElementChild;
    previous?.dispose?.();
    if (previous?.tagName === 'IFRAME' && previous.src.startsWith('blob:'))
      URL.revokeObjectURL(previous.src);
    stage.replaceChildren(el);
    fit();
  }
  function load(next,focus){
    mode.value=next;
    const choices=modes[next].routes;
    route.replaceChildren();
    const list=(rows,dest)=>rows.forEach(([id,title])=>dest.append(new Option(title,id)));
    if(Array.isArray(choices))list(choices,route);
    else for(const [name,rows] of Object.entries(choices)){
      const group=document.createElement('optgroup');group.label=name;
      list(rows,group);
      route.append(group);
    }
    if(focus)route.value=focus;
    route.disabled=route.options.length<2;
    restart();
  }
  mode.onchange=()=>{chosen='';load(mode.value);notes();};
  route.onchange=()=>{chosen='';restart();notes();};
  one('.btn',root).onclick=restart;
  panes.push({root,mode,route,stage,load,restart});
}
function page(lab) {
  one('#lab').hidden=!lab;one('.report').hidden=lab;
  one('#try').setAttribute('aria-pressed',String(lab));
  one('#results').setAttribute('aria-pressed',String(!lab));
  if(lab)fit();
  window.scrollTo(0,0);
}
function pair(name){
  chosen=name;active=0;page(true);
  const preset=presets[name];
  panes.forEach((pane,i)=>pane.load(...preset[i]));
  notes();
}
const research=getData('research');
for(const row of research) {
  if(nativeKey && row[0]==='isim')row.splice(5,2,'native','Run isim');
  if(nativeProject && row[0]==='TCGer in isim')row[6]='Run both';
}
for (const [name,repo,revision,ok,lim,action,label] of research) {
  const row=document.createElement('div');row.className='row';
  const lead=document.createElement('div');
  const link=document.createElement('a');link.textContent=name+' ↗';link.href=repo.startsWith('https://')?repo:'https://github.com/'+repo;link.rel='noopener';link.target='_blank';
  const rev=document.createElement('small');rev.textContent=revision;
  lead.append(link,rev);
  const ran=document.createElement('p'),limit=document.createElement('p');
  ran.textContent=ok;limit.textContent=lim;
  const btn=document.createElement(action?'button':'span');btn.textContent=label;
  if(action)btn.onclick=()=>{if(action==='matrix'){const el=one('#matrix').closest('details');el.open=true;el.scrollIntoView();}else if(action==='runtime'){one('#run').closest('table').scrollIntoView({block:'center'});}else pair(action);};
  row.append(lead,ran,limit,btn);one('#findings').append(row);
}
for(const [index,entry] of getData('behavior').entries()){
  const row=one('#run').insertRow();
  const a=entry.actions;
  const cells=[['UIKitWeb','OpenUIKit','QuillUI','isim · iOS 26'][index],entry.frame.join(', '),a.buttonCalls+' of 2',
    a.onWrite+' on write, '+a.onEditingEvent+' on event',a.navigation?'Pass':'Failed',
    entry.tabMethods==='ok'?entry.host||'Compiled':entry.tabMethods];
  for(const [i,cell] of cells.entries()){
    const t=row.insertCell();t.textContent=cell;
    if([false,entry.frame.join(',')==='12,18,120,44',a.buttonCalls===2,a.onWrite===0 && a.onEditingEvent===1,a.navigation,entry.tabMethods==='ok'][i]) t.className='pass';
  }
}
for(const probe of getData('probes')){
  const tr=one('#matrix').insertRow();
  const details=document.createElement('details');
  const title=document.createElement('summary');
  title.textContent=probe.name;
  const sample=document.createElement('pre');
  sample.textContent=probe.src;
  details.append(title,sample);
  tr.insertCell().append(details);
  for (const value of [probe.canvas,probe.swift,probe.open,probe.openkit,probe.quill,probe.scene,probe.swiftboard,probe.piki,probe.isim,probe.isim26]) {
    const td=tr.insertCell();td.textContent=value==='ok'?'Pass':value;
    if(value==='ok')td.className='pass';
  }
}
one('#try').onclick=()=>page(true);
one('#read').onclick=one('#results').onclick=()=>page(false);
one('#credits').onclick=()=>{page(false);one('#licences').open=true;one('#licences').scrollIntoView();};
one('#licences').ontoggle=async(e)=>{
  if(e.target.open&&!one('#licences pre').textContent)
    one('#licences pre').textContent=new TextDecoder().decode(await asset('notices'));
};
one('dialog button').onclick=()=>one('dialog').close();
one('#captures').onclick=()=>pair(chosen==='full'?'project':'full');
one('#restart').onclick=()=>panes.forEach(p=>p.restart());
many('.presets button').forEach(b=>b.onclick=()=>pair(b.dataset.preset));
many('#phones button').forEach((b,index)=>b.onclick=()=>inspect(index));
const params = new URLSearchParams(location.search);
const initialView=params.get('view');
if(locations.some(([id])=>id===initialView))presets.pair[0]=['pgmaps',initialView];
const initialPair=params.get('compare');
makePane(0);makePane(1);
pair(!initialView && Object.hasOwn(presets,initialPair)?initialPair:'pair');
presets.pair[0]=['pgmaps','explore'];
addEventListener('resize',fit);
