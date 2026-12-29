// Source evidence belongs to the exact app build, not to a screen title.
// Include only names, the declaring file/line and reviewed capture IDs.
const fs=require('node:fs');
const path=require('node:path');
const read=(root,name)=>{
  const file=path.join(root,name+'.json');
  return fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null;
};

function destinations(rows,root=process.env.WALK_OUT||'dist/new/walk'){
  const ids=new Map(rows.map(r=>[r.id,r]));
  const groups=read(root,'pgmaps/navigation')?.groups||{};
  const source=read(root,'static/comparison')?.builds||{};
  const result=[];
  for(const [family,items] of Object.entries(groups)){
    for(const {id,baseline} of items){
      const row=ids.get(id);
      const matched=baseline&&row?.app==='PGMaps'&&row.build==='current';
      result.push({id,build:'current',family,captures:matched?[id]:[]});
    }
  }
  for(const build of ['release','project']){
    const inventory=source[build];
    if(!inventory)continue;
    for(const {id,captures,origins,reviewContext} of inventory.destinations){
      const found=captures.filter(key=>{
        const r=ids.get(key);
        return r?.build===build&&r.app==='TCGer'&&r.kind==='Interaction'&&inventory.captures[key];
      });
      const roles=[...new Set(origins.map(o=>o.role))];
      // Several fixtures can exercise one Swift view. Keep each image while
      // counting the declaration once and leaving the real walk unchanged.
      const studies=rows.filter(r=>r.build===build&&r.kind==='Isolated'&&r.component===id).map(r=>r.id);
      // Do not include paths from the build computer or any raw source.
      const site=origins.find(o=>o.site?.includes('.swift:'))?.site?.split('/').pop();
      result.push({id,build,captures:found,family:roles.join(', '),site,
        ...(studies.length?{study:studies[0],studies}:{}),
        ...(!found.length&&reviewContext?{reviewContext}:{})});
    }
  }
  return result;
}
module.exports={destinations};
