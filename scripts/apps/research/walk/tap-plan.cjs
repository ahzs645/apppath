// Each new image is reached by one witnessed input. Pick its shortest
// recorded path and step back through the capture history between branches.
// A retrace is a viewer operation and never generates a touch in either app.
function tapPlan(edges,root){
 const queue=[root],tree=new Map([[root,[]]]);
 for(let i=0;i<queue.length;i++){
   const from=queue[i];
   for(const [n,action] of (edges[from]||[]).entries()){
     if(tree.has(action.to))continue;
     tree.set(action.to,[]);
     tree.get(from).push({from,to:action.to,number:n+1,action});
     queue.push(action.to);
   }
 }
 const stack=[{id:root,i:0}],steps=[];
 let visited=1;
 while(stack.length){
   const current=stack.at(-1);
   const next=tree.get(current.id)[current.i++];
   if(next){
     steps.push({...next,visited:++visited});
     stack.push({id:next.to,i:0});
   }else{
     stack.pop();
     if(stack.length)steps.push({from:current.id,to:stack.at(-1).id,rewind:true,visited});
   }
 }
 return {root,ids:queue,steps};
}
// First arrivals in the breadth-first tree give a shortest path by
// number of transitions. A transition may contain several inputs.
function routeTree(edges,root){
 const plan=tapPlan(edges,root);
 const arrivals=new Map(plan.steps.filter(s=>!s.rewind).map(s=>[s.to,s]));
 return goal=>{
   if(goal!==root&&!arrivals.has(goal))return null;
   const reverse=[];
   for(let id=goal;id!==root;){
     const step=arrivals.get(id);
     reverse.push(step);
     id=step.from;
   }
   const steps=reverse.reverse().map((s,i)=>({...s,visited:i+2,taken:i+1}));
   return {root,goal,steps,ids:[root,...steps.map(s=>s.to)]};
 };
}
// Cover every *action*, even parallel taps on the same pair of views.
// Balance each directed graph via a temporary vertex. Hierholzer's
// algorithm then yields trails between sources and sinks. An unmatched
// boundary is a viewer jump, never a fabricated interaction in the app.
function tapTour(edges,root,allowed,include){
 const hub=Symbol(),lists=new Map(),balance=new Map();
 const keys=[...allowed];
 for(const id of keys){lists.set(id,[]);balance.set(id,0)}
 if(!lists.has(root))throw Error('Unknown start for tap tour');
 for(const from of keys){
   for(const [n,action] of (edges[from]||[]).entries()){
     const to=action.to;
     if(!lists.has(to)||include&&!include(action,from,n))continue;
     lists.get(from).push({from,to,number:n+1,action});
     balance.set(from,balance.get(from)+1);
     balance.set(to,balance.get(to)-1);
   }
 }
 lists.set(hub,[]);
 for(const [id,b] of balance){
   for(let n=0;n<b;n++)lists.get(hub).push({from:hub,to:id});
   for(let n=0;n>b;n--)lists.get(id).push({from:id,to:hub});
 }
 for(const list of lists.values())list.reverse();
 const trails=[];
 for(const start of [hub,root,...keys]){
   if(!lists.get(start).length)continue;
   const todo=[{to:start}],reverse=[];
   while(todo.length){
     const next=lists.get(todo.at(-1).to).pop();
     if(next)todo.push(next);
     else reverse.push(todo.pop());
   }
   reverse.pop();
   let trail=[];
   for(const edge of reverse.reverse()){
     if(edge.from===hub)continue;
     if(edge.to===hub){if(trail.length)trails.push(trail);trail=[]}
     else trail.push(edge);
   }
   if(trail.length)trails.push(trail);
 }
 // Honor the selected starting screen. Split a trail only when it
 // starts elsewhere and the selected screen lies inside that trail.
 let first=trails.findIndex(group=>group[0].from===root);
 if(first<0)first=trails.findIndex(group=>group.some(e=>e.from===root));
 if(first>=0){
   const [group]=trails.splice(first,1);
   const offset=group.findIndex(e=>e.from===root);
   if(offset)trails.push(group.splice(0,offset));
   trails.unshift(group);
 }
 const seen=new Set([root]),steps=[];
 let here=root,taken=0;
 for(const group of trails){
   const to=group[0].from;
   if(here!==to){
     seen.add(to);
     steps.push({from:here,to,restart:true,visited:seen.size,taken});
   }
   for(const edge of group){
     seen.add(edge.to);
     steps.push({...edge,visited:seen.size,taken:++taken});
     here=edge.to;
   }
 }
 return {root,ids:[...seen],steps,total:taken};
}
if(typeof module!=='undefined')module.exports={tapPlan,tapTour,routeTree};
