// Project only observed UIKitWeb paths into the private viewer. The image
// check rules out an inherited input when the source fixture has changed.
const assert=require('node:assert/strict');
const {readFileSync,writeFileSync,renameSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const {read,directory}=require('./launches.cjs');
const {identify,label}=require('./uikit-navigation.cjs');
const sha=data=>createHash('sha256').update(data).digest('hex');

function compile(graph,ui,picture){
 const reference=new Map(ui.visits.map(v=>[v.id,v]));
 const actions=new Set(ui.targets.filter(t=>t.reachable&&!t.disabled).map(t=>t.name));
 const items=Object.values(graph.nodes);
 const root=items.find(node=>!node.path.length);
 assert.equal(root?.id,'uikit-home');
 assert.equal(new Set(items.map(node=>node.id)).size,items.length);
 const result={screens:[],evidence:{},links:[]};
 function verify(edge){
   const {from,to,action}=edge;
   const start=graph.nodes[from],end=graph.nodes[to];
   assert(start&&end&&start.key===from&&end.key===to&&from!==to);
   assert(actions.has(action.name)&&start.hits.some(a=>a.name===action.name&&a.x===action.x&&a.y===action.y));
   assert(action.x>=0&&action.y>=0&&action.x<402&&action.y<874);
   if(action.name==='Cancel'||action.name==='‹ Back')assert.equal(start.back,end.id);
   assert.equal(action.name==='Show pricing',start.pricing!==end.pricing);
   return {start,end};
 }
 const observed=new Set();
 for(const edge of graph.edges){
   const {start,end}=verify(edge);
   const key=JSON.stringify([start.key,edge.action.name]);
   assert(!observed.has(key),'Conflicting action at '+start.id);
   observed.add(key);
   // Check every arrival, including alternate routes to a known view.
   // A "Cancel" check on its own cannot detect two swapped pickers.
   const check=end.selected==='Settings'?String(end.pricing):undefined;
   const inferred=identify({...end,check},start);
   assert.equal(inferred.id,end.id,'Wrong arrival from '+start.id);
   assert.equal(inferred.back,end.back);
   assert.equal(inferred.pricing,end.pricing);
 }
 for(const node of items.sort((a,b)=>a.path.length-b.path.length)){
   const {id,match,digest,path,selected,title,back,labels,keyboard,material,font,sf}=node;
   assert.match(id,/^uikit-[a-z-]+$/);
   assert(sf&&font==='sf-pro'&&(!selected||material)&&keyboard===null);
   let source=root.key;
   const route=[];
   for(const edge of path){
     assert.equal(edge.from,source);
     const {end}=verify(edge);
     assert(graph.edges.some(e=>e.from===source&&e.action.name===edge.action.name&&e.to===edge.to));
     route.push({name:edge.action.name,tab:end.selected,marker:end.labels[1],pricing:end.pricing});
     source=edge.to;
   }
   assert.equal(source,node.key);
   if(path.some(e=>!result.evidence[graph.nodes[e.from].id]))continue;
   assert.equal(sha(picture(id)),digest);
   if(reference.has(id)){
     if(match?.id!==id||match.digest!==reference.get(id).digest||!(match.errors>=0&&match.errors<=96))continue;
     assert.deepEqual(labels,reference.get(id).labels);
     assert.equal(selected,reference.get(id).selected);
   }else{
     assert(title&&path.length&&path.length<=8&&back&&labels.length>2&&labels[0]==='SwiftUI content');
     assert.match(id,/^uikit-(?:add-to-(?:details|first|trade)(?:-collections)?(?:-pricing-off)?|(?:first|trade)-collections(?:-pricing-off)?|(?:trade|create|search)-pricing-off)$/);
     const steps=['Home',...route.map(s=>label(s.name))];
     const note='This path remembers the original tab and binder. Prices are '+(node.pricing?'visible.':'hidden.');
     result.screens.push({id,title,image:id+'.png',build:'uikit',app:'TCGer',url:'?tcger=uikit&focus=1',
       group:'Navigation',steps,note});
   }
   result.evidence[id]={labels,selected,keyboard,back,route,digest:match?.digest||digest};
 }
 for(const edge of graph.edges){
   const {start,end}=verify(edge);
   if(!result.evidence[start.id]||!result.evidence[end.id])continue;
   const {x,y,name}=edge.action;
   result.links.push({from:start.id,to:end.id,x,y,label:label(name)});
 }
 result.summary={observed:items.length,verified:Object.keys(result.evidence).length,extra:result.screens.length,
   changes:result.links.length,returns:result.links.filter(e=>['Cancel','Back'].includes(e.label)).length,
   remaining:graph.remaining.length,failures:graph.failures.length,boundary:graph.summary?.boundary??null};
 return result;
}
module.exports={compile};
if(require.main===module){
 const graph=read('uikit-navigation/graph');
 const base=readFileSync(join(directory,'uikit/checks.json'));
 const dir=join(directory,'uikit-navigation'),file=join(dir,'verified.json');
 assert.equal(sha(base),graph.baseline);
 const result=compile(graph,JSON.parse(base),id=>readFileSync(join(dir,id+'.png')));
 console.log(result.summary);
 writeFileSync(file+'.next',JSON.stringify(result,null,2)+'\n',{mode:0o600});
 renameSync(file+'.next',file);
}
