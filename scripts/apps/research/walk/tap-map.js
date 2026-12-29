// Overlay saved images. Live never receives a recorded touch.
function tapNavigator(edges,start,all=false){
 const overlay=$('#tap-points'),choices=$('#tap-choices'),links=$('#tap-links');
 const button=$('#taps'),back=$('#tap-retrace'),scope=$('#tap-all');
 scope.checked=all;
 let enabled=start,following=false,current;
 let plan,cursor=0;
 const stack=[];
 const trees=new Map(),routeButton=$('#trace');
 const remainingButton=$('#tap-remaining');
 const actionsByBuild=new Map();
 const groupKey=row=>row.app+'/'+row.build;
 for(const [id,list] of Object.entries(edges)){
   const key=groupKey(index.get(id));
   if(!actionsByBuild.has(key))actionsByBuild.set(key,[]);
   actionsByBuild.get(key).push(...list);
 }
 const unreviewed=action=>!seen.action.has(actionKey.get(action));
 function reviewCount(row){
   const list=actionsByBuild.get(groupKey(row))||[];
   return {total:list.length,left:list.filter(unreviewed).length};
 }
 function updateRemaining(){
   const {total,left}=reviewCount(active);
   remainingButton.hidden=!!plan?.goal||playing||!total||left===total;
   remainingButton.disabled=!left;
   remainingButton.textContent=left?'Play remaining · '+left+(left===1?' action':' actions'):
     'All '+total+' actions reviewed';
 }
 function remember(action){
   const key=actionKey.get(action);
   if(!key||seen.action.has(key))return;
   const image=$('#screen'),counter=rendered;
   // Credit a specific input only when its destination image loads. A
   // viewer restart, timeline seek or rewind never calls this function.
   const arrived=()=>{
     if(counter!==rendered||!image.naturalWidth||document.hidden||live||
        $('#paths').open||active.id!==action.to||!enabled)return;
     seen.action.add(key);
     saveHistory();
     updateRemaining();
   };
   if(image.complete)arrived();
   else image.addEventListener('load',arrived,{once:true});
 }
 const paths=new Map();
 for(const r of rows){
   if(r.app!=='PGMaps'||r.parent||!r.path)continue;
   if(!paths.has(r.path.first))paths.set(r.path.first,[]);
   paths.get(r.path.first)[r.path.order-1]=r.id;
 }
 // On phones the action list sits underneath the capture. Return to the
 // screen after an explicit selection without fighting a scroll during Play.
 function revealStage(){
   if(small.matches)$('#stage').scrollIntoView({block:'nearest',behavior:'instant'});
 }
 function toScreen(row){
   if(!row||row.captureOnly)return;
   const home=row.app==='TCGer'?({uikit:'uikit-home',project:'project-dashboard',release:'release-dashboard'})[row.build]:
     row.parent?row.parent+'--chapter-1':row.path?.first;
   if(!home||home===row.id)return;
   // A map test can start with an unrecorded scroll. Use the earliest
   // prior capture that actually reaches this one in the same session.
   for(const id of paths.get(home)||[home]){
     if(id===row.id)break;
     const first=index.get(id);
     if(!first||!edges[id]?.length||first.build!==row.build||first.app!==row.app)continue;
     if(!trees.has(id))trees.set(id,routeTree(edges,id));
     const result=trees.get(id)(row.id);
     if(result)return result;
   }
 }
 function trace(row,autoplay=false){
   const path=toScreen(row);
   if(!path)return false;
   stop();
   if(live)displayMode(false);
   if(path.ids.some(id=>!filtered.includes(index.get(id))))changeApp(row.app);
   stack.length=0;
   enabled=true;
   scope.checked=false;
   plan=path;
   cursor=0;
   go(path.root,true,true);
   if(autoplay){
     revealStage();
     toggle();
   }
   return true;
 }
 routeButton.onclick=()=>{
   if(plan?.goal){
     seek(plan.steps.length,false);
     show(false);
   }else trace(active,true);
 };
 const size=Object.values(edges).reduce((n,list)=>n+list.length,0);
 text('#tap-summary',size+' recorded actions connect captures. Choose Recorded actions under All views, then Actions. Follow a number or choose a search with Aa. Play visits all linked captures, including those outside your filter. Choose “Play every action in this build” to include separate paths and return actions. Live starts a separate session.');
 const describeInput=value=>value===' '?'Enter one space':'Type “'+value+'”';
 function explain(step){
   const where=step.name||('('+step.x+', '+step.y+')');
   switch(step.kind){
     case 'fill':case 'input':return describeInput(step.value)+(step.name?' in '+step.name:'');
     case 'blur':return 'Dismiss the keyboard';
     case 'key':return 'Press '+where;
     case 'center':return 'Scroll to '+where;
     case 'scroll':return 'Scroll '+(step.dx?step.dx>0?'right':'left':step.dy>0?'down':'up');
     case 'drag':return step.name?'Drag to '+where:'Drag from '+where+' to ('+step.x2+', '+step.y2+')';
     case 'release':return 'Release over '+where;
     case 'hold':return 'Hold '+where;
     default:return (step.hold?'Hold ':'Tap ')+where;
   }
 }
 $('#access option[value=taps]').hidden=!size;
 const show=(value,tour=false)=>{
   enabled=value;
   scope.checked=tour;
   plan=null;
   stack.length=0;
   if(filtered.length)timeline(position,filtered.length);
   render();
   saveURL();
 };
 scope.onchange=()=>{
   stop();
   plan=null;
   timeline(position,filtered.length);
   stack.length=0;
   back.hidden=true;
   status();
   updatePlay();
   saveURL();
 };
 function itinerary(){
   if(!scope.checked)return tapPlan(edges,active.id);
   const build=rows.filter(r=>r.build===active.build&&r.app===active.app).map(r=>r.id);
   return tapTour(edges,active.id,build);
 }
 remainingButton.onclick=()=>{
   if(!enabled||live||playing)return;
   const ids=rows.filter(r=>groupKey(r)===groupKey(active)).map(r=>r.id);
   const root=ids.find(id=>edges[id]?.some(unreviewed));
   if(!root)return updateRemaining();
   const rest=tapTour(edges,root,ids,unreviewed);
   if(!rest.total)return;
   if(rest.ids.some(id=>!filtered.includes(index.get(id))))changeApp(active.app);
   enabled=true;
   scope.checked=true;
   plan={...rest,remaining:true};
   stack.length=0;
   cursor=0;
   go(root,true,true);
   revealStage();
   $('#play').focus({preventScroll:true});
   toggle();
 };
 button.onclick=()=>{
   stop();
   if(live)displayMode(false);
   show(true);
 };
 back.onclick=()=>{
   if(stack.length&&!seek(-1,true))go(stack.pop(),true);
   revealStage();
 };
 function go(id,retrace=false,automatic=false){
   const row=index.get(id);
   if(!row||live||!enabled)return;
   if(!automatic){stop();plan=null;scope.checked=false}
   if(!retrace)stack.push(active.id);
   if(stack.length>Math.max(300,rows.length))stack.shift();
   following=true;
   try{
     if(filtered.includes(row))select(filtered.indexOf(row));
     else{
       // The target can be outside the group or the "unseen" filter.
       active=row;
       changeApp(row.app);
     }
   }finally{following=false}
   // Closing the drawer pauses playback. During automatic playback it
   // is already closed, including on a narrow phone.
   if(small.matches&&$('#index').classList.contains('open'))toggleList(false);
   if(!automatic)(overlay.querySelector('button:not([hidden]),select')||back).focus({preventScroll:true});
 }
 function begin(){
   if(!enabled||live)return false;
   if(plan?.goal){
     if(cursor===plan.steps.length)seek(0,false);
     return true;
   }
   if(!plan||cursor===plan.steps.length){
     const route=scope.checked&&plan?plan:itinerary();
     if(!route.steps.length)return false;
     if(route.ids.some(id=>!filtered.includes(index.get(id))))changeApp(active.app);
     plan=route;
     cursor=0;
     if(scope.checked){
       stack.length=0;
       if(active.id!==plan.root)go(plan.root,true,true);
     }
   }
   return true;
 }
 function seek(value,relative){
   if(!enabled||(!scope.checked&&!plan?.goal)||live)return false;
   stop();
   if(!plan&&!begin())return false;
   cursor=Math.max(0,Math.min(plan.steps.length,relative?cursor+value:value));
   stack.length=0;
   for(let i=0;i<cursor;i++){
     const step=plan.steps[i];
     if(step.restart)stack.length=0;
     else stack.push(step.from);
   }
   go(cursor?plan.steps[cursor-1].to:plan.root,true,true);
   return true;
 }
 function advance(){
   if(!enabled||!playing||live||!plan)return stop();
   const step=plan.steps[cursor];
   if(!step||step.from!==active.id)return stop();
   if(step.restart)stack.length=0;
   else if(step.rewind){
     if(stack.at(-1)!==step.to)return stop();
     stack.pop();
   }
   cursor++;
   go(step.to,step.rewind||step.restart,true);
   if(step.action)remember(step.action);
 }
 function status(){
   if(!enabled||!active)return;
   updateRemaining();
   const route=plan||itinerary();
   const step=plan?.steps[cursor];
   const count=route.ids.length;
   const countText=count+' linked captures';
   const visited=cursor&&plan?route.steps[cursor-1].visited:1;
   const finished=plan&&!step;
   $('#tap-download').hidden=count===1;
   const next=step?.restart?'New path · '+index.get(step.to).title:
     step?.rewind?'Rewind to '+index.get(step.to).title:
     step?.action?.input?describeInput(step.action.input)+' · '+index.get(step.to).title:
     step?.action?.steps?(step.action.label||index.get(step.to).title):
     step?(step.action.hold?'Hold ':'Tap ')+step.number+' · '+index.get(step.to).title:'';
   const tour=route.total!==undefined;
   if(tour||route.goal)timeline(plan?cursor:0,route.steps.length+1,true);
   text('#tap-hint',route.goal?'Route to '+index.get(route.goal).title+'. '+
     (finished?'':step?.action?.listOnly?'Choose the highlighted action below or use Play.':'Follow the highlighted control or use Play.'):
     tour?active.app+' · '+editions[active.build]+(route.remaining?
       '. Reviewing the remaining actions. A new path jumps to its starting screen.':
       '. Playback follows each recorded action once and jumps between separate paths.'):
     edges[active.id]?.some(p=>p.input)?'Choose a recorded search with Aa or follow a numbered action.':
     edges[active.id]?.length?'Choose a number to follow a recorded action.':
     'The recording ends here. Return to the previous capture or try this screen in Live.');
   const taken=cursor&&plan?route.steps[cursor-1].taken:0;
   text('#tap-route',route.goal?(finished?'Arrived at '+index.get(route.goal).title+'.':
     'View '+(cursor+1)+' of '+count+' · '+next):
     tour?(finished?'Finished · ':plan&&!playing?'Paused · ':'')+
      taken+' of '+route.total+' actions · '+visited+' of '+count+' views'+(next?'. '+next:''):
     finished?'Finished all '+countText+'.':step?
     (playing?'':'Paused · ')+visited+' of '+count+' seen. '+next:
     count===1?'':'Play visits all '+countText+' and rewinds between branches.');
   const mark=step?.number;
   for(const list of [overlay,links])
     for(const [i,el] of [...list.children].entries()){
       const typing=el.classList.contains('tap-input');
       el.classList.toggle('upcoming',typing?!!step?.action?.input:!!mark&&mark===i+1);
       if(typing)el.querySelector('select').value=step?.action?.input&&!route.goal?step.to:'';
     }
   back.classList.toggle('upcoming',!!step?.rewind);
 }
 $('#tap-download').onclick=()=>{
   stop();
   const route=plan||itinerary();
   const views=route.ids.map(id=>({id,title:index.get(id).title,link:'AppPath-Views.html#taps='+id,
     actions:route.goal||route.remaining?route.steps.filter(s=>s.from===id&&s.action).map(s=>s.action):edges[id]||[]}));
   download({start:route.root,views,playback:route.steps,
     note:route.remaining?'This tour includes the unreviewed actions at the time the tour began. Restarts jump to the next path.':
       route.goal?'A route follows the fewest recorded transitions. One transition may include several inputs.':
       scope.checked?'A restart begins another recorded path. An action with steps lists all the recorded inputs between captures.':
       'Rewind goes back in the capture history. It does not tap a control.'},
     'AppPath-linked-'+route.root+'.json');
 };
 function inputMenu(entries){
   const {x,y}=entries[0];
   const label=entries.length+' recorded searches';
   // All entries were made in the same empty, focused field. A single
   // menu keeps that point usable even when dozens of searches share it.
   for(const host of [overlay,links]){
     const marker=host===overlay;
     const box=create('div'),menu=create('select');
     box.className=marker?'tap-input tap-dot':'tap-input';
     if(marker){
       box.style.left=(100*x/active.width)+'%';
       box.style.top=(100*y/active.height)+'%';
     }
     const icon=create(marker?'span':'b','Aa');
     icon.setAttribute('aria-hidden','true');
     menu.setAttribute('aria-label','Choose a recorded search');
     menu.append(new Option(label,''));
     menu.options[0].disabled=true;
     for(const point of entries)menu.append(new Option(describeInput(point.input),point.to));
     menu.onchange=()=>{
       if(!menu.value)return;
       if(plan?.goal&&plan.steps[cursor]?.to===menu.value)seek(1,true);
       else go(menu.value);
       remember(entries.find(point=>point.to===menu.value));
       if(!marker)revealStage();
     };
     box.append(icon,menu);
     host.append(box);
   }
 }
 function render(){
   const next=edges[active.id]||[];
   if(!following&&current!==active.id){stack.length=0;plan=null}
   current=active.id;
   if((!next.length&&!stack.length)||live)enabled=false;
   const path=!live&&toScreen(active);
   routeButton.hidden=live||(!plan?.goal&&(!path||enabled));
   $('#tap-scope').hidden=!!plan?.goal;
   if(plan?.goal)routeButton.textContent='Exit route';
   else if(path)routeButton.textContent='Play from '+(active.app==='TCGer'?'Home':active.parent?'chapter 1':
     path.root===active.path.first?'the start':'view '+index.get(path.root).path.order)+
     ' · '+path.steps.length+(path.steps.length===1?' step':' steps');
   button.hidden=!next.length&&!enabled;
   button.setAttribute('aria-pressed',String(enabled));
   $('#capture').setAttribute('aria-pressed',String(!enabled&&!live));
   $('#stage').classList.toggle('has-taps',!button.hidden);
   choices.hidden=overlay.hidden=!enabled;
   overlay.replaceChildren();links.replaceChildren();
   updatePlay();
   if(!enabled)return;
   back.hidden=!stack.length;
   text('#source','Recorded in '+(['uikit','current'].includes(active.build)?'UIKitWeb':'SwiftAnywhere')+'. These links only change the image.');
   const occupied=[];
   for(const [i,point] of next.entries()){
     if(point.input)continue;
     const dest=index.get(point.to);
     const label=point.label&&normalize(point.label)!==normalize(dest.title)?point.label:'';
     const count=point.steps?.length;
     const name=(point.hold?'Hold · ':count>1?count+' inputs · ':'')+(label||dest.title);
     const caption=name+(label?' → '+dest.title:'');
     const action=event=>{
       if(plan?.goal&&plan.steps[cursor]?.action===point)seek(1,true);
       else go(point.to);
       remember(point);
       if(event.currentTarget===link)revealStage();
     };
     const mark=create('button',i+1),link=create('button');
     mark.type=link.type='button';
     mark.dataset.to=link.dataset.to=point.to;
     mark.className='tap-dot';
     if(!point.listOnly){
       mark.style.left=(100*point.x/active.width)+'%';
       mark.style.top=(100*point.y/active.height)+'%';
     }
     mark.title=caption;
     mark.setAttribute('aria-label',(i+1)+' · '+caption);
     // The action list also covers taps and holds at the same location.
     mark.hidden=point.listOnly||occupied.some(p=>Math.hypot(point.x-p.x,point.y-p.y)<30);
     if(!mark.hidden)occupied.push(point);
     const title=create('span',name);
     if(label)title.append(create('small',dest.title));
     link.append(create('b',i+1),title,create('span','→'));
     link.title=point.steps?point.steps.map(explain).join(' → '):point.hold?'Long press in the app':'Tap in the app';
     for(const control of [mark,link]){
       control.onpointerenter=control.onfocus=()=>{mark.classList.add('linked');link.classList.add('linked')};
       control.onpointerleave=control.onblur=()=>{mark.classList.remove('linked');link.classList.remove('linked')};
       control.onclick=action;
     }
     overlay.append(mark);
     if(count>1){
       const row=create('div'),more=create('details'),list=create('ol');
       for(let i=0;i<count;){
         const step=point.steps[i++];
         let repeats=1;
         if(step.kind==='key'){
           while(point.steps[i]?.kind==='key'&&point.steps[i].name===step.name){i++;repeats++}
         }
         list.append(create('li',explain(step)+(repeats>1?' × '+repeats:'')));
       }
       more.append(create('summary','Show inputs'),list);
       more.ontoggle=()=>{if(more.open)stop()};
       row.append(link,more);
       links.append(row);
     }else links.append(link);
   }
   const inputs=next.filter(p=>p.input);
   if(inputs.length)inputMenu(inputs);
   status();
 }
 return {render,show,begin,advance,status,seek,trace,reviewCount,active:()=>enabled,goal:()=>enabled&&plan?.goal,
   prefix:()=>enabled?(plan?.goal?'route=':scope.checked?'tour=':'taps='):'',
   playable:()=>!!plan?.goal||scope.checked||!!plan?.steps[cursor]||!!edges[active.id]?.length,done:()=>!!plan&&cursor>=plan.steps.length};
}
