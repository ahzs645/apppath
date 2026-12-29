// Build the directory once. Recorded sessions, story chapters and named
// source candidates have different scopes and separate counts.
(() => {
 const dialog=$('#paths'),items=$('#paths-items'),find=$('#paths-find');
 const build=$('#paths-build'),proof=$('#paths-evidence');
 const tabs=$('#paths-tabs');
 const hash={paths:'walk',stories:'books',source:'source','back-paths':'back',
   inputs:'inputs','well-inputs':'inputs','search-inputs':'inputs','card-inputs':'inputs'};
 const model=backPaths(routes,items,row=>openScreen(row,'source'));
 const samples=inputBrowser(inputs,items,row=>openScreen(row,'source'));
 $('#paths-tabs [data-section=inputs]').hidden=!samples;
 $('#paths-tabs [data-section=back]').hidden=!model;
 $('#paths-evidence option[value=study]').hidden=!destinations.some(d=>d.study);
 const reasons={
   'scanner-input-or-device':'May need scanner input or a device',
   'server-or-account':'Check server or account access',
   'disabled-entry':'Entry disabled in this build',
   'outside-sample-launch':'Outside the sample launch',
   'package-or-data':'Check installation and sample data',
 };
 const scopes={
   walk:'Each path follows one recorded session. Select a stop to review the sequence. Live opens a fresh session at each stop.',
   books:'Each story includes its map and chapters. Select a chapter to start there.',
   inputs:'Try the sample data and open a recorded screen. Different inputs can give the same result.',
   source:'Named PGMaps routes and candidate destinations from two Swift projects. An app match links to a reviewed capture. Isolated views do not count as app matches.',
   back:'Explore PGMaps navigation rules. These paths show where Back would go. Some steps have no visible button. Each image shows the destination on its own.',
 };
 const versions={
   current:'PGMaps',release:'TCGer · iOS 1.0',project:'TCGer · Project',uikit:'TCGer · UIKitWeb',
 };
 const starts={current:'project-air-quality-bylaws-bc--chapter-1',
   uikit:'uikit-home',release:'release-dashboard',project:'project-dashboard'};
 const tours=Object.entries(starts).flatMap(([key,start])=>{
   const ids=rows.filter(r=>r.build===key).map(r=>r.id);
   const root=taps[start]?.length?start:ids.find(id=>taps[id]?.length);
   if(!root)return [];
   const result=tapTour(taps,root,ids);
   return [{key,root,count:result.total,views:result.ids.length}];
 });
 const flows=new Map(),books=new Map();
 for(const row of rows){
   if(row.path){
     const key=row.path.first;
     if(!flows.has(key))flows.set(key,[]);
     flows.get(key).push(row);
   }
   if(row.parent&&index.has(row.parent)){
     if(!books.has(row.parent))books.set(row.parent,[byId(row.parent)]);
     books.get(row.parent).push(row);
   }
 }
 function pathItem(stops,story){
   if(!story)stops.sort((a,b)=>a.path.order-b.path.order);
   const first=stops[0],last=stops.at(-1);
   const title=story||first.title===last.title?first.title:first.title+' → '+last.title;
   return {id:first.id,title,build:first.build,family:story?first.area:first.group,stops};
 }
 const lists={
   walk:[...flows.values()].map(s=>pathItem(s,false)),
   books:[...books.values()].filter(s=>s.some(r=>r.chapter)).map(s=>pathItem(s,true)),
   source:destinations.map(({captures,...d})=>({...d,title:d.id,stops:captures.map(byId).filter(Boolean)})),
 };
 for(const list of Object.values(lists)){
   for(const d of list)d.terms=normalize([versions[d.build],d.title,d.family,d.site,
     reasons[d.reviewContext],...d.stops.map(r=>r.search),...(d.studies||[]).map(id=>byId(id).title)].join(' '));
 }
 let section='walk',matches=[];
 function openScreen(row,mode){
   stop();
   dialog.close();
   if(live)displayMode(false);
   if(trail.active())trail.show(false);
   path=mode==='walk'?row.path.first:'';
   story=mode==='books'?(row.parent||row.id):'';
   app=row.app;onlySaved=false;
   for(const id of ['find','kind','group','access','build'])$('#'+id).value='';
   if(story)$('#group').value='Map stories';
   update(row);
   if(mode==='tour')trail.show(true,true);
   if(small.matches)toggleList(false);
   $('#stage').scrollIntoView({block:'nearest'});
   $(mode==='tour'?'#play':'#capture').focus({preventScroll:true});
 }
 function tourPicker(){
   const section=create('section');
   section.className='path-tours';
   section.append(create('h3','Tour every recorded action'));
   const options=create('div');
   for(const {key,root,count,views} of tours){
     if(build.value&&build.value!==key)continue;
     const button=create('button');
     button.dataset.tour=root;
     button.append(create('b',versions[key]),create('small',count+' actions · '+views+' views'));
     const {total,left}=trail.reviewCount(byId(root));
     if(total>left)button.append(create('small',left?left+' left to review':'All actions reviewed'));
     button.onclick=()=>openScreen(byId(root),'tour');
     options.append(button);
   }
   section.append(options);
   return options.childElementCount?section:null;
 }
 function renderEntry(d){
   const isSource=section==='source',stops=d.stops;
   const line=create('section');
   line.className='path-row';
   const category=[versions[d.build],d.family].filter(Boolean).join(' · ');
   const name=create('h3',d.title);
   const head=create('div');
   head.className='route-head';
   head.append(name);
   let count=stops.length+(stops.length===1?' capture':' captures');
   if(!stops.length)count=d.study?'Isolated only':'No match yet';
   if(!isSource)count=stops.filter(r=>seen.capture.has(r.id)).length+' / '+stops.length+' seen';
   const total=create('span',count);
   total.className=stops.length?'route-count':'route-count missing';
   head.append(total);
   line.append(create('small',category),head);
   if(isSource&&d.site)line.append(create('small',d.site));
   if(isSource)for(const id of d.studies||[]){
     const row=byId(id);
     const button=create('button','Isolated · '+row.title+' ↗');
     button.className='study-link';
     button.dataset.study=id;
     button.onclick=()=>openScreen(row,'source');
     line.append(button);
   }
   if(!stops.length){
     line.append(create('p',reasons[d.reviewContext]||'No recorded path through the app yet.'));
     return line;
   }
   const chain=create('div');
   chain.className='path-chain';
   const mode=section;
   for(const [i,r] of stops.entries()){
     const button=create('button');
     const label=mode==='books'&&r.kind==='Chapter'?r.subtitle||r.title:r.title;
     button.dataset.stop=r.id;
     button.title=(r.direct?'Direct view':'Follow the steps')+' · '+label;
     button.append(create('span',isSource?'↗':i+1),create('b',label));
     button.onclick=()=>openScreen(r,mode);
     chain.append(button);
   }
   line.append(chain);
   return line;
 }
 function render(){
   if(section==='back'){model.render();return}
   if(section==='inputs'){samples.render();return}
   const words=normalize(find.value).split(' ').filter(Boolean);
   const source=section==='source';
   matches=lists[section].filter(d=>(!build.value||build.value===d.build)&&
     (!source||!proof.value||(proof.value==='study'?!!d.study:(proof.value==='found')===!!d.stops.length))&&
     words.every(w=>d.terms.includes(w)));
   const total=matches.length,linked=matches.filter(d=>d.stops.length).length;
   const visits=matches.reduce((n,d)=>n+d.stops.length,0);
   const summary=source?linked+' of '+total+' with captures':
     total+(section==='walk'?(total===1?' path':' paths'):(total===1?' story':' stories'))+' · '+visits+' stops';
   text('#paths-stats',summary);
   items.replaceChildren(...matches.map(renderEntry));
   if(section==='walk'&&!words.length){
     const picker=tourPicker();
     if(picker)items.prepend(picker);
   }
   if(!matches.length)items.append(create('p','No matches. Try another search or filter.'));
   $('#paths-export').disabled=!matches.length;
   items.scrollTop=0;
 }
 function switchTo(mode,reset=true){
   if(mode==='back'&&!model)mode='walk';
   if(mode==='inputs'&&!samples)mode='walk';
   section=mode;
   $('.path-controls').hidden=mode==='back'||mode==='inputs';
   items.classList.toggle('back-panel',mode==='back');
   const allowed=[...new Set((lists[mode]||[]).map(d=>d.build))];
   const old=build.value;
   build.replaceChildren(new Option('All builds',''),...allowed.map(b=>new Option(versions[b],b)));
   build.hidden=mode==='books';
   if(reset){find.value='';proof.value=''}
   if(allowed.includes(old))build.value=old;
   proof.hidden=mode!=='source';
   find.placeholder=mode==='source'?'Find a destination':mode==='books'?'Find a story or chapter':'Find a screen or path';
   for(const button of tabs.children)button.setAttribute('aria-pressed',String(button.dataset.section===mode));
   text('#paths-help',scopes[mode]);
   render();
 }
 function openPaths(mode){
   stop();
   if($('#index').classList.contains('open'))toggleList(false);
   if(mode)build.value='';
   switchTo(mode||section,!!mode);
   if(!dialog.open)dialog.showModal();
 }
 for(const button of tabs.children)button.onclick=()=>switchTo(button.dataset.section);
 $('#paths-open').onclick=()=>openPaths();
 build.onchange=proof.onchange=find.oninput=render;
 $('#paths-export').onclick=()=>{
   if(section==='back'){model.export();return}
   if(section==='inputs'){samples.export();return}
   download(matches.map(({stops,terms,...details})=>({...details,stops:stops.map(r=>({
     id:r.id,title:r.title,subtitle:r.subtitle,direct:r.direct,steps:r.steps,
     capture:'AppPath-Views.html#'+r.id,
     ...(r.direct?{live:'AppPath-Glass.html'+r.url}:{start:'AppPath-Glass.html'+r.url}),
   }))})),'AppPath-'+section+'.json');
 };
 function restore(section){
   if(hash[section]==='inputs')samples?.select(section==='well-inputs'?'wells':section==='card-inputs'?'picks':'search');
   if(Object.hasOwn(hash,section))openPaths(hash[section]);
 }
 addEventListener('hashchange',()=>restore(location.hash.slice(1)));
 dialog.addEventListener('close',saveURL);
 restore(entrySection);
})();
