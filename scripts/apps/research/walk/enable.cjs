// Enable only the launch passes that still describe the current recipes.
// A changed action sequence or entry URL needs a new browser pass.
const {launches,read,directory}=require('./launches.cjs');
const {writeFileSync,renameSync}=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const args=process.argv.slice(2);
assert(args.length,'Provide launch result directory names, e.g. chrome-uikit chrome-project');
const known=launches({probe:true}).known;
const tokens=new Map(known.map(({id,token})=>[id,token]));
const current=read('ready');
for(const key in current)if(tokens.get(key)!==current[key])delete current[key];
let ok=0,manual=0,stale=0;
for(const folder of args){
  assert(/^[a-zA-Z0-9_-]+$/.test(folder));
  const {items,engine}=read(folder+'/results');
  assert(['Chromium','WebKit'].includes(engine)&&items?.length,'No browser report for '+folder);
  for(const {id,token,passed} of items){
    if(!token||tokens.get(id)!==token){stale++;continue}
    if(passed){current[id]=token;ok++}
    else{delete current[id];manual++}
  }
}
const file=path.join(directory,'ready.json');
writeFileSync(file+'.next',JSON.stringify(Object.fromEntries(Object.entries(current).sort()),null,2)+'\n',{mode:0o600});
renameSync(file+'.next',file);
console.log({ok,manual,stale});
const remaining=launches({probe:false}).known.filter(k=>!k.active);
const byBuild={};
for(const item of remaining)(byBuild[item.build]??=[]).push(item.id);
for(const [build,ids] of Object.entries(byBuild))console.log(build,ids.length,'not enabled');
