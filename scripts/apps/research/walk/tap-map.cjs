// Connect two saved captures only when the walk witnessed the interaction.
// These links never send events to a running app.
const {read,directory}=require('./launches.cjs');
const {createHash}=require('node:crypto');
const {readFileSync,existsSync}=require('node:fs');
const {join}=require('node:path');
const {checkAction}=require('./compile-swift.cjs');
const {mapSequence}=require('./pg-inputs.cjs');

// A Swift signature describes only the visible layer. Identical search
// sheets can belong to Home or a wishlist. Keep the opening presenter
// and gesture through nested screens, keyboard updates and dismissals.
// Without a witnessed presentation only exact modal stops are usable.
function swiftStateKeys({nodes,events}){
  const owners=[];
  for(const [i,{from,to,action}] of events.entries()){
    if(!nodes[to]?.modal)continue;
    if(nodes[from]?.modal===false&&action?.kind==='tap'){
      owners[i+1]=[from,action.x,action.y,action.hold||0];
    }else if(nodes[from]?.modal&&events[i-1]?.to===from){
      owners[i+1]=owners[i];
    }
  }
  return (state,count)=>{
    if(!nodes[state]?.modal)return state;
    if(!owners[count]||events[count-1]?.to!==state)return null;
    return JSON.stringify([state,...owners[count]]);
  };
}

function swiftSequence(build,run,destination,at,valid){
  const {id:to,state,after}=destination;
  if(!valid.has(to)||!Number.isInteger(after)||after>run.events.length)return;
  let cursor=state;
  const steps=[];
  for(let i=after-1;i>=0;i--){
    const event=run.events[i];
    if(event.to!==cursor||!run.nodes[event.to]||!run.nodes[event.from])return;
    cursor=event.from;
    const a=event.action;
    if(a?.kind!=='settle'){
      // Use precisely the same input validation as the Live compiler,
      // then keep only the fields needed by the offline viewer.
      try{checkAction(build,to,a)}catch{return}
      const {kind,x,y,x2,y2,dy,name,label,icon,value,hold}=a;
      const clean={kind};
      for(const [key,v] of Object.entries({x,y,x2,y2,dy,name:name||label||icon,value,hold}))
        if(v!==undefined)clean[key]=v;
      steps.unshift(clean);
    }
    if(steps.length>40)return;
    const from=at(cursor,i);
    if(!from)continue;
    // The last input can dismiss a keyboard or finish a render without
    // changing the state signature. Keep that input with the preceding
    // transition unless this really was an earlier, separate capture.
    if(from===to&&!run.stops.some(t=>t.after===i)&&cursor===state)continue;
    // Stop at the nearest identifiable view. Do not skip a stale
    // capture, merge two presses into a single tap or infer a Back.
    if(!valid.has(from)||from===to||!steps.length)return;
    const {kind,x,y,x2,y2,dy,name,value}=steps[0];
    if(steps.length===1&&kind==='tap')return;
    let label;
    if(steps.length===1){
      if(kind==='scroll')label=dy>0?'Scroll down':'Scroll up';
      if(kind==='input')label='Enter “'+value+'”';
      if(kind==='key')label='Press '+name;
      if(kind==='drag')label='Drag '+(Math.abs(x2-x)>Math.abs(y2-y)?x2>x?'right':'left':y2>y?'down':'up');
    }
    return {from,to,steps,x,y,label};
  }
}

// Accept a sequence only when every intervening stop still has its
// original image and the previous stop really was the recorded origin.
function movements(session,baseline,ui,observe){
  if(!session?.ok||session.baseline!==baseline||session.error||session.errors?.length||
     session.moves?.length+1!==session.captures?.length)return [];
  const index=new Map((ui.visits||[]).map(row=>[row.id,row]));
  if(ui.errors?.length||ui.failures?.length||ui.blocked?.length)return [];
  const actions=new Set(['tap','fill','blur','hold','drag','release','scroll']);
  const results=[];
  for(const [i,stop] of session.captures.entries()){
    const target=index.get(stop.id);
    const maximum=target?.keyboard?(stop.id==='uikit-keyboard-accents'&&stop.alternates?48:16):96;
    if(!target||target.digest!==stop.digest||!Number.isInteger(stop.delta)||stop.delta<0||
       stop.delta>maximum||!stop.delta&&stop.observed!==stop.digest||
       observe(stop.id)!==stop.observed)return [];
    if(!i)continue;
    const move=session.moves[i-1],before=session.captures[i-1];
    if(move.from!==before.id||move.to!==stop.id||move.before!==before.digest||
       move.after!==stop.digest||!move.label||move.label.length>64||!move.steps?.length||
       move.steps.length>40)return [];
    for(const s of move.steps){
      if(!actions.has(s.kind)||!Number.isFinite(s.x)||!Number.isFinite(s.y)||
         s.x<0||s.x>=402||s.y<0||s.y>=874)return [];
      if(s.kind==='scroll'){
        if(!Number.isFinite(s.dx)||!Number.isFinite(s.dy)||!(s.dx||s.dy))return [];
      }else if(typeof s.name!=='string'||!s.name.trim()||s.name.length>128)return [];
      if(s.kind==='fill'&&(typeof s.value!=='string'||s.value.length>60))return [];
    }
    const {x,y,kind}=move.steps[0];
    // Text entered from the same empty field already has its own menu.
    if(move.steps.length===1&&kind==='fill')continue;
    results.push({...move,x,y,...(move.steps.length===1&&kind==='tap'?{steps:undefined}:{})});
  }
  return results;
}
function recordedMoves(ui){
  const sha=file=>existsSync(file)?createHash('sha256').update(readFileSync(file)).digest('hex'):null;
  const baseline=sha(join(directory,'uikit/checks.json'));
  if(!baseline)return [];
  return ['recent','tabs','accents','layouts','edition'].flatMap(name=>
    movements(read('uikit-transitions/'+name),baseline,ui,id=>
      sha(join(directory,'uikit-transitions',name+'-'+id+'.png'))));
}

function tapMap(rows,assets,swift=read('tcger/checks'),ui=read('uikit/checks'),
                graph=read('uikit-navigation/verified'),maps=read('pgmaps/walk'),chapterLinks=[]){
 const entries=new Map(rows.map(row=>[row.id,row]));
 const images=new Map(assets.map(({id,digest})=>[id,digest]));
 const matches=(id,hash)=>!!hash&&images.get(entries.get(id)?.asset)===hash;
 const points={};
 function add(from,to,action){
   const a=entries.get(from),b=entries.get(to);
   if(!a||!b||a.build!==b.build||a.app!==b.app||from===to)return;
   const field=['key','input'].includes(action.steps?.[0]?.kind);
   const x=Math.round(action.x),y=Math.round(action.y);
   if(!field&&!(x>=0&&y>=0&&x<a.width&&y<a.height))return;
   const hold=action.hold===750;
   if(action.hold&&!hold)return;
   const next=points[from]??=[];
   if(next.some(r=>r.to===to&&!!r.hold===hold&&r.input===action.input&&
      (field||Math.hypot(r.x-x,r.y-y)<8)&&JSON.stringify(r.steps)===JSON.stringify(action.steps)))return;
   const label=action.label?.trim();
   next.push({to,...(field?{listOnly:true}:{x,y}),...(hold?{hold:true}:{}),...(label&&label.length<=64?{label}:{}),
     ...(action.steps?{steps:action.steps}:{}),
     ...(action.input?{input:action.input}:{})});
 }
 for(const build of ['release','project']){
   const groups=Object.values(swift[build]?.sessions||{}).filter(s=>
     s.ok&&!s.errors?.length&&!s.blocked?.length&&!s.pageErrors?.length&&
     s.nodes&&s.events&&s.stops?.length&&s.captures?.length===s.stops.length)
     .map(s=>({s,stateKey:swiftStateKeys(s)}));
   // Resolve both ends of a borrowed transition within the same
   // presentation. Multiple capture IDs still require an exact stop.
   const saved=new Map(),valid=new Set();
   for(const {s,stateKey} of groups)for(const [i,{id,state,after}] of s.stops.entries()){
     const key=stateKey(state,after);
     if(key!==null){
       if(!saved.has(key))saved.set(key,new Set());
       saved.get(key).add(id);
     }
     if(s.captures[i].id===id&&s.nodes[state]?.captures?.includes(id)&&
        matches(id,s.captures[i].hash))valid.add(id);
   }
   for(const {s,stateKey} of groups){
     const at=(state,count)=>{
       const recorded=s.stops.filter(t=>t.after===count&&t.state===state);
       if(recorded.length===1)return recorded[0].id;
       const ids=saved.get(stateKey(state,count));
       return ids?.size===1?[...ids][0]:null;
     };
     for(const [i,e] of s.events.entries()){
       if(e.action?.kind!=='tap'||!e.changed||e.from===e.to)continue;
       const from=at(e.from,i),to=at(e.to,i+1);
       if(valid.has(from)&&valid.has(to))add(from,to,e.action);
     }
     for(const stop of s.stops){
       const transition=swiftSequence(build,s,stop,at,valid);
       if(transition)add(transition.from,transition.to,transition);
     }
   }
 }
 // UIKitWeb records each input's name, centre and visibility before the
 // action. These pairs follow uikit.js. Check the label and both images.
 const visits=new Map((ui.visits||[]).map(v=>[v.id,v]));
 function link(i,from,to,want){
   const event=ui.targets?.[i];
   if(!event?.reachable||event.disabled||event.name!==want)return;
   from='uikit-'+from;to='uikit-'+to;
   if(!matches(from,visits.get(from)?.digest)||!matches(to,visits.get(to)?.digest))return;
   const a=visits.get(from);
   if(!a.actions.includes(want)&&!['Settings','Collections','Home','Show pricing'].includes(want))return;
   const label=({0:'Binders',2:'Unique cards',4:'Total copies',6:'Estimated value',44:'Collections tab',
     76:'Weekend trades',80:'Twilight'})[i]||want.replace('‹ ','');
   add(from,to,{...event,label});
 }
 if(!ui.failures?.length&&!ui.errors?.length){
   ['Folder BINDERS 2','Rectangle Stack Fill UNIQUE CARDS 8','Square On Square TOTAL COPIES 12',
     'Dollarsign Circle Fill EST. VALUE $129.00'].forEach((label,i)=>link(2*i,'home','collections',label));
   link(1,'collections','home','Home');
   link(8,'recent','trade','Trade binder');
   link(10,'home','search','Search Cards');
   link(11,'search','search-typing','Search cards or binders');
   link(15,'first','quantity','+');
   link(16,'quantity','first','−');
   link(17,'first','home','‹ Back');
   link(20,'search-typing','home','Cancel');
   link(33,'settings','pricing-off','Show pricing');
   link(34,'pricing-off','home-pricing-off','Home');
   link(35,'home-pricing-off','details-pricing-off','First editions');
   link(36,'details-pricing-off','collections-pricing-off','Collections');
   link(41,'collections-pricing-off','pricing-off','Settings');
   link(42,'pricing-off','settings','Show pricing');
   link(43,'settings','home','Home');
   link(44,'home','collections','Collections');
   link(49,'collections','create','New Binder');
   link(50,'create','collections','Cancel');
   link(53,'create','create-name','Binder Name');
   link(74,'create-color','empty','Create');
   link(75,'empty','collections-empty','‹ Back');
   link(76,'collections-empty','empty','Weekend trades Forward Add 0 cards $0.00');
   link(77,'empty','samples','Add a sample card');
   link(78,'samples-scroll','empty','Cancel');
   link(80,'samples','added','Moon Twilight Magic Add');
   link(81,'added','recalculated','Home');
 }
 // A sheet can return to a different tab or binder. Match both the
 // verified state and image, never just the shared PNG.
 for(const {from,to,...action} of graph.links||[]){
   if(matches(from,graph.evidence[from]?.digest)&&matches(to,graph.evidence[to]?.digest))add(from,to,action);
 }
 // A curated search starts with the focused empty field. Never turn
 // arbitrary text or a guessed substring into a gallery transition.
 for(const {from,to,input,x,y} of graph.fills||[]){
   const a=graph.evidence[from],b=graph.evidence[to];
   if(from!=='uikit-search-typing'||!to?.startsWith('uikit-search-')||
      a?.query!==''||b?.query!==input||typeof input!=='string'||!input.length||input.length>48||
      a.keyboard!=='abc'||b.keyboard!=='abc')continue;
   if(matches(from,a.digest)&&matches(to,b.digest))add(from,to,{input,x,y});
 }
 for(const {from,to,before,after,...action} of graph.moves||[]){
   if(entries.get(from)?.build==='uikit'&&matches(from,before)&&matches(to,after))add(from,to,action);
 }
 for(const {captures,events,error} of Object.values(maps)){
   if(error||!events?.length||!captures?.length)continue;
   for(let i=1;i<captures.length;i++){
     const a=captures[i-1],b=captures[i],from=a.screen.id,to=b.screen.id;
     if(entries.get(from)?.app!=='PGMaps'||entries.get(from)?.build!=='current'||
        !matches(from,a.signature)||!matches(to,b.signature))continue;
     const step=mapSequence(a,b,events);
     if(step)add(from,to,step);
   }
 }
 for(const {from,to,before,after,...action} of chapterLinks){
   const a=entries.get(from),b=entries.get(to);
   if(a?.parent&&a.parent===b?.parent&&a.app==='PGMaps'&&matches(from,before)&&matches(to,after))
     add(from,to,action);
 }
 for(const group of Object.values(points))group.sort((a,b)=>Number(!!a.input)-Number(!!b.input)||
   Number(!!a.listOnly)-Number(!!b.listOnly)||a.y-b.y||a.x-b.x||a.to.localeCompare(b.to));
 return points;
}
function walkTaps({rows,assets,chapterLinks}){
 const paths=read('uikit-navigation/verified'),search=read('uikit-search/verified');
 const picks=read('uikit-picks/verified');
 const evidence={...paths.evidence};
 for(const bundle of [search,picks])for(const [id,source] of Object.entries(bundle.evidence||{})){
   if(evidence[id]&&source.digest!==evidence[id].digest)throw Error('Conflicting source capture '+id);
   evidence[id]=source;
 }
 const ui=read('uikit/checks');
 const graph={evidence,links:[...paths.links||[],...search.links||[],...picks.links||[]],fills:search.fills,moves:recordedMoves(ui)};
 return tapMap(rows,assets,read('tcger/checks'),ui,graph,read('pgmaps/walk'),chapterLinks);
}
module.exports={tapMap,walkTaps,movements};
