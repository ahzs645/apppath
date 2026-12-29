// Only expose the tested model transitions. Labels like "back" point to a
// stack, while a screenshot can identify only the top-level destination.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');

function routeModel(root=process.env.WALK_OUT||'dist/new/walk'){
  const file=path.join(root,'pgmaps','route-model.json');
  if(!fs.existsSync(file))return null;
  const {nodes,summary,sourceHash}=JSON.parse(fs.readFileSync(file,'utf8'));
  const lookup=new Map(nodes.map((n,i)=>[n.id,i]));
  assert.equal(nodes.length,summary.stacks);
  assert.equal(lookup.size,nodes.length);
  assert.equal(nodes[0].id,'base');
  let transitions=0;
  const states=nodes.map(n=>{
    assert.match(n.id,/^[a-zA-Z]+(?:\/[a-zA-Z]+)*$/);
    const next={};
    for(const [action,id] of Object.entries(n.edges)){
      assert.match(action,/^[a-zA-Z][a-zA-Z0-9.]*$/);
      assert(lookup.has(id),'Missing route '+id);
      next[action]=lookup.get(id);
      transitions++;
    }
    if(n.back)assert.equal(nodes[next.back]?.top,n.back);
    let current=nodes[0];
    for(const key of n.path)current=nodes[lookup.get(current.edges[key])];
    assert.equal(current?.id,n.id,'Broken route to '+n.id);
    return {id:n.id,top:n.top,steps:n.path,next};
  });
  assert.equal(transitions,summary.transitions);
  return {summary,states,sourceHash};
}

module.exports={routeModel};
