// Compile the tested SwiftAnywhere interactions for this revision. Use
// observed prefixes from a real launch, including modals and back actions.
// A matching front layer alone never proves that two stacks are identical.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {read,directory}=require('./launches.cjs');
const {prices}=require('./tcger-prices.cjs');
const builds=['release','project'];
const controls=new Set(['Enter','Escape','Backspace','Control+a','Tab']);
const kinds=new Set(['tap','input','key','scroll','drag']);
const native=new Set(['release-dashboard','project-dashboard','release-binder','release-collections','release-sets','release-wishlists']);
const clean = text=>typeof text==='string' && text.length<=180 && !/[\x00-\x08\x0B-\x1F]/.test(text);

function checkAction(mode,id,a){
 assert(builds.includes(mode),'Unknown app revision');
 const w=mode==='release'?440:402,h=mode==='release'?956:874;
 const point=(x,y)=>Number.isFinite(x)&&x>=0&&x<w&&Number.isFinite(y)&&y>=0&&y<h;
 const {kind,x,y}=a;
 assert(kinds.has(kind),id+' unexpected input '+kind);
 if(a.hold!==undefined)assert(kind==='tap'&&a.hold===750,id+' unsupported hold');
 if(kind==='tap'||kind==='drag'||kind==='scroll')assert(point(x,y),id+' outside device');
 if(kind==='drag')assert(point(a.x2,a.y2),id+' invalid drag');
 // The project settings list uses a five-screen scroll to return to the top.
 if(kind==='scroll')assert(Number.isFinite(a.dy)&&Math.abs(a.dy)<=5*h,id+' invalid scroll');
 if(kind==='key')assert(controls.has(a.name),id+' unsupported key '+a.name);
 if(kind==='input')assert(clean(a.value)&&!/(?:https?:|@)/i.test(a.value));
 if(a.label!==undefined)assert(clean(a.label));
 if(a.icon!==undefined)assert(clean(a.icon));
}

function compile(checks,mode){
 assert(builds.includes(mode),'Unknown app revision');
 const h=mode==='release'?956:874;
 const routes={};
 for(const [key,run] of Object.entries(checks[mode]?.sessions||{})){
   if(!run.ok || !run.nodes || run.blocked?.length || run.errors?.length || run.pageErrors?.length)continue;
   const stops=run.stops||[];
   for(const {id,state,after} of stops){
     assert(id.startsWith(mode+'-')&&/^[a-z0-9-]+$/.test(id));
     if(native.has(id))continue;
     assert(!routes[id]&&run.nodes[state]?.captures.includes(id)&&Number.isInteger(after)&&after>=0&&after<=run.events.length,id);
     const capture=run.captures.find(v=>v.id===id);
     assert(capture?.expected?.length>0,'Expected evidence for '+id);
     const {expected,absent=[],keyboard}=capture;
     assert([...expected,...absent].every(clean));
     const events=run.events.slice(0,after).filter(e=>e.action.kind!=='settle');
     for(const [index,step] of run.events.slice(0,after).entries()){
       assert(run.nodes[step.from]&&run.nodes[step.to],id+' missing state');
       if(index)assert.equal(run.events[index-1].to,step.from,id+' disconnected actions');
     }
     if(after)assert.equal(run.events[after-1].to,state,id+' incorrect destination');
     else if(run.events.length)assert.equal(run.events[0].from,state,id+' incorrect start');
     if(!events.length||events.length>65)continue;
     const actions=[];
     for(const {from,action:a} of events){
       const {kind,x,y}=a;
       checkAction(mode,id,a);
       // A leading tap on a tab resets the previous walk. In the review
       // this runs inside a fresh frame. Use the same tab at the same spot.
       if(actions.length===0&&kind==='tap'&&y>h-88&&x<88)continue;
       // Ignore time and price values. If there was a visible title at
       // this event, require an identifiable label in the current frame.
       const titles=(run.nodes[from]?.titles||[]).filter(t=>clean(t)&&t.length>2&&!/[$0-9]/.test(t));
       actions.push({...a,...(titles.length?{titles:titles.slice(0,4)}:{})});
     }
     const aliases=prices(id,[...expected,...absent]);
     if(actions.length)routes[id]={actions,expected,absent,keyboard:!!keyboard,...(aliases?{aliases}:{})};
   }
 }
 return routes;
}
if(require.main===module){
 const checks=read('tcger/checks');
 const routes={};
 for(const build of builds){
   routes[build]=compile(checks,build);
   const sizes=Object.values(routes[build]).map(r=>r.actions.length);
   console.log(build,sizes.length,'candidates,',Math.max(0,...sizes),'actions max');
 }
 const file=path.join(directory,'swift-routes.json');
 fs.writeFileSync(file+'.next',JSON.stringify(routes,null,2)+'\n',{mode:0o600});
 fs.renameSync(file+'.next',file);
}
module.exports={compile,checkAction};
