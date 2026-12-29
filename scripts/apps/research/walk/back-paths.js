// Dispatch only graph edges read from the source-model audit. The image
// is a link to a separate screen, never evidence that a chain ran live.
function backPaths(model,panel,openCapture){
 if(!model?.states?.length)return null;
 const {states,summary}=model;
 const sample=key=>byId(key==='base'?'explore':key);
 const label=key=>key==='tool'?'Map tool':sample(key)?.title||key;
 const describe=node=>node.id.split('/').map(label).join(' › ');
 const start=states.findIndex(n=>n.id==='search/detail');
 let position=start>=0?start:0;
 const button=(caption,action,css)=>{
   const b=create('button',caption);
   b.className=css;
   b.onclick=action;
   return b;
 };
 const stepName=(name,index)=>{
   if(name==='showFavourite')return 'Open favourite';
   if(name==='showDownload')return 'Open download';
   if(name==='openLinkedCatalogue')return 'Open linked catalogue';
   if(name.startsWith('popPage.'))return 'Return to '+label(states[index].top);
   if(name==='record')return 'Start a new point';
   return label(states[index].top);
 };
 function go(to){
   if(!states[to])return;
   position=to;
   render();
 }
 function render(){
   const current=states[position],edges=current.next;
   const row=sample(current.top);
   const control=create('div');
   control.className='back-control';
   const back=button('←',()=>go(position-1),'back-button');
   back.setAttribute('aria-label','Previous route');
   back.disabled=!position;
   const forward=button('→',()=>go(position+1),'back-button');
   forward.setAttribute('aria-label','Next route');
   forward.disabled=position===states.length-1;
   const select=create('select');
   select.id='back-choice';
   select.setAttribute('aria-label','PGMaps return path');
   select.replaceChildren(...states.map((n,i)=>new Option((i+1)+' · '+describe(n),String(i))));
   select.value=String(position);
   select.onchange=()=>go(Number(select.value));
   control.append(back,select,forward);
   const content=create('div');
   content.className='back-content';
   const details=create('div');
   details.className='back-details';
   const now=create('h3',label(current.top));
   now.id='back-now';
   const returnIndex=edges.back??edges.dismiss;
   const description=create('p',returnIndex===undefined?'You are at the root map.':
     (edges.back===undefined?'Dismissing this sheet opens ':'Back opens ')+label(states[returnIndex].top)+'.');
   details.append(now,description);
   const actions=create('div');
   actions.className='back-actions';
   for(const [name,title] of [['back','Back'],['dismiss','Dismiss']]){
     if(edges[name]===undefined)continue;
     const b=button(title,()=>go(edges[name]),'back-button');
     b.dataset.action=name;
     actions.append(b);
   }
   details.append(actions,create('h4','Shortest path from Explore'));
   const steps=create('div');
   steps.className='path-chain';
   const add=(caption,i,target)=>{
     const b=button('',()=>go(target),'back-step');
     b.disabled=target===position;
     b.append(create('span',i+1),create('b',caption));
     steps.append(b);
   };
   let next=0;
   add('Explore',0,0);
   current.steps.forEach((kind,i)=>{
     next=states[next].next[kind];
     add(stepName(kind,next),i+1,next);
   });
   details.append(steps,create('h4','Try a navigation action'));
   const list=create('div');
   list.className='back-options';
   for(const [name,to] of Object.entries(edges)){
     if(['back','dismiss'].includes(name))continue;
     const b=button(stepName(name,to),()=>go(to),'back-option');
     b.dataset.action=name;
     b.title=describe(states[to]);
     list.append(b);
   }
   details.append(list);
   if(row){
     const capture=button('',()=>openCapture(row),'back-image');
     const img=create('img');
     img.alt='';
     img.src=source(row.id);
     capture.dataset.view=row.id;
     capture.append(img,create('span','View '+row.title+' ↗'));
     content.append(capture);
   }
   content.append(details);
   text('#paths-stats',summary.stacks+' routes · '+summary.destinations+' destinations');
   $('#paths-export').disabled=false;
   panel.replaceChildren(control,content);
   panel.scrollTop=0;
 }
 return {render,export:()=>download({
   scope:'PGMaps navigation reducer. Dispatches are model transitions, not verified visits.',
   sourceHash:model.sourceHash,summary,
   states:states.map(({id,steps,top,next})=>({
     id,steps,top,preview:sample(top)?.id,
     actions:Object.fromEntries(Object.entries(next).map(([key,target])=>[key,states[target].id])),
   })),
 },'AppPath-PGMaps-routes.json')};
}
