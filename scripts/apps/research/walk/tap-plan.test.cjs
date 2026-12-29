const test=require('node:test');
const assert=require('node:assert/strict');
const {tapPlan,tapTour,routeTree}=require('./tap-plan.cjs');

test('resuming keeps the original marker numbers and never replays a reviewed shortcut',()=>{
 const edges={home:[{to:'cards'},{to:'cards'},{to:'done'}],cards:[{to:'home'}],
   done:[{to:'other'}],other:[{to:'home'}]};
 const allowed=Object.keys(edges);
 const left=new Set([edges.home[1],edges.done[0],edges.other[0]]);
 const plan=tapTour(edges,'home',allowed,action=>left.has(action));
 assert.equal(plan.total,3);
 assert.equal(plan.steps[0].number,2);
 assert.equal(plan.steps[0].action,edges.home[1]);
 assert.deepEqual(new Set(plan.steps.filter(s=>!s.restart).map(s=>s.action)),left);
 assert.deepEqual(plan.steps.filter(s=>s.restart).map(s=>s.to),['done']);
 assert.deepEqual(tapTour(edges,'home',allowed,()=>false).steps,[]);
 assert.equal(tapTour(edges,'home',allowed).total,6);
});

function check(edges,start,want){
 const {ids,steps}=tapPlan(edges,start);
 assert.deepEqual(ids,want);
 assert.equal(steps.length,Math.max(0,want.length*2-2));
 const visited=new Set([start]),stack=[start];
 for(const step of steps){
   assert.equal(step.from,stack.at(-1));
   if(step.rewind){
     assert.equal(step.action,undefined);
     stack.pop();
   }else{
     assert.equal(step.action,edges[step.from][step.number-1]);
     assert.equal(step.action.to,step.to);
     assert(!visited.has(step.to));
     visited.add(step.to);
     stack.push(step.to);
   }
   assert.equal(step.to,stack.at(-1));
   assert.equal(step.visited,visited.size);
 }
 assert.deepEqual(stack,[start]);
 assert.deepEqual(visited,new Set(want));
 return steps;
}

test('cycles and several actions on one control preserve the shortest incoming path',()=>{
 const edges={home:[{to:'a'},{to:'a'},{to:'b',hold:true}],a:[{to:'home'},{to:'b'},{to:'sheet-a'}],
   b:[{to:'sheet-b'},{to:'home'}],'sheet-a':[{to:'a'}],'sheet-b':[{to:'b'}],other:[{to:'hidden'}]};
 const steps=check(edges,'home',['home','a','b','sheet-a','sheet-b']);
 assert(steps.some(s=>s.from==='home'&&s.to==='b'&&s.number===3&&s.action.hold));
 assert(!steps.some(s=>s.from==='a'&&s.to==='b'));
});

test('a single destination follows the fewest recorded transitions without a restart',()=>{
 const edges={home:[{to:'a'},{to:'b'},{to:'c'}],a:[{to:'b'},{to:'d'}],
   b:[{to:'home'},{to:'e',input:'twi'}],c:[{to:'b'}],d:[{to:'e'}]};
 const path=routeTree(edges,'home');
 assert.deepEqual(path('home').steps,[]);
 assert.equal(path('other'),null);
 const result=path('e');
 assert.deepEqual(result.ids,['home','b','e']);
 assert.deepEqual(result.steps.map(s=>s.action),[edges.home[1],edges.b[1]]);
 assert.deepEqual(result.steps.map(s=>[s.visited,s.taken,s.number]),[[2,1,2],[3,2,2]]);
 assert.equal(result.goal,'e');
});
test('a one-way path returns through history without fabricating tap actions',()=>{
 check({a:[{to:'b'}],b:[{to:'c'}]},'a',['a','b','c']);
 check({},'leaf',['leaf']);
});

test('all connected views remain reachable from each saved state',{skip:!process.env.WALK_OUT},()=>{
 const {taps,rows}=JSON.parse(require('node:fs').readFileSync(process.env.WALK_OUT+'/index.json'));
 const catalogue=new Map(rows.map(r=>[r.id,r]));
 for(const start of Object.keys(taps)){
   const seen=new Set([start]);
   for(const id of seen)for(const {to} of taps[id]||[]){
     assert.equal(catalogue.get(to).build,catalogue.get(start).build);
     seen.add(to);
   }
   check(taps,start,[...seen]);
 }
});

function checkAll(edges,start,allowed) {
 const plan=tapTour(edges,start,allowed);
 const accepted=new Set(allowed),seen=new Set([start]),actions=new Set();
 for(const from of allowed)for(const [i,e] of (edges[from]||[]).entries())
   if(accepted.has(e.to))actions.add(from+'/'+(i+1));
 assert.equal(plan.total,actions.size);
 let at=start,n=0,restarts=0;
 for(const [i,s] of plan.steps.entries()){
   assert.equal(at,s.from);
   assert(accepted.has(s.to));
   assert(!s.rewind);
   if(s.restart){
     assert(s.from!==s.to);
     assert(!s.number&&!s.action);
     assert(plan.steps[i+1]?.action);
     restarts++;
   }else{
     assert(actions.delete(at+'/'+s.number),'Unexpected or repeated action at '+at);
     assert.equal(s.action,edges[at][s.number-1]);
     assert.equal(s.to,s.action.to);
     n++;
   }
   at=s.to;
   seen.add(at);
   assert.equal(s.visited,seen.size);
   assert.equal(s.taken,n);
 }
 assert.equal(actions.size,0);
 assert.deepEqual(plan.ids,[...seen]);
 return {plan,restarts};
}

test('parallel gestures, separate paths and return taps play exactly once',()=>{
 const graph={a:[{to:'b'},{to:'b',hold:true}],b:[{to:'a'}],
   c:[{to:'d'},{to:'other-app'}],d:[{to:'c'}], x:[{to:'z'}],y:[{to:'z'}]};
 const keys=['a','b','c','d','x','y','z','unused'];
 const {plan,restarts}=checkAll(graph,'a',keys);
 assert.equal(plan.total,7);
 assert.equal(restarts,3);
 assert.deepEqual(new Set(plan.ids),new Set(keys.slice(0,-1)));
 assert.equal(plan.steps.filter(s=>s.action?.hold).length,1);
 assert.equal(checkAll(graph,'b',keys).restarts,4);
 assert.equal(checkAll({},'empty',['empty']).plan.steps.length,0);
});

test('all possible three-screen directed graphs work from each starting point',()=>{
 const names=[...'abc'];
 for(let mask=0;mask<64;mask++){
   let i=0;
   const edges=Object.fromEntries(names.map(id=>[id,names.filter(to=>to!==id&&(mask&(1<<i++))).map(to=>({to}))]));
   for(const root of names)checkAll(edges,root,names);
 }
});

test('each build plays every measured control in the assembled catalogue',{skip:!process.env.WALK_OUT},()=>{
 const {taps,rows}=JSON.parse(require('node:fs').readFileSync(process.env.WALK_OUT+'/index.json'));
 const builds=new Map();
 let total=0;
 for(const {id,app,build} of rows){
   const set=app+'/'+build;
   if(!builds.has(set))builds.set(set,[]);
   builds.get(set).push(id);
 }
 for(const keys of builds.values()){
   const root=keys.find(k=>taps[k]);
   if(!root)continue;
   const {plan}=checkAll(taps,root,keys);
   total+=plan.total;
   const points=new Set(keys.filter(k=>taps[k]?.length).flatMap(k=>[k,...taps[k].map(a=>a.to)]));
   assert.deepEqual(new Set(plan.ids),points);
 }
 assert.equal(total,Object.values(taps).flat().length);
});
