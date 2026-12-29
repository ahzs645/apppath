// Combine whole sessions from offline test workers on the same pinned
// revisions. Preserve the exact state graph and steps of a single worker
// per group. A new attempt cannot erase a successful capture by failing.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import {basename,dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {graph} from './tcger-graph.js';
import {complete,inventory,needsRun} from './tcger-inventory.js';

const read=file=>JSON.parse(readFileSync(file,'utf8'));
export function selectSessions(runs,orders){
  const checks={},report={},files=new Map(),screens=[];
  for(const [mode,order] of Object.entries(orders)){
    const groups=new Map();
    let build;
    for(const {dir,data} of runs){
      const info=data[mode];
      if(!info)continue;
      assert.equal(info.font,'sf-pro');
      assert.deepEqual(info.size,mode==='release'?[440,956]:[402,874]);
      build=info;
      for(const [key,session] of Object.entries(info.sessions)){
        assert(order.includes(key),'Unknown session '+key);
        if(!complete(session))continue;
        const previous=groups.get(key);
        if(previous&&!needsRun(previous.session)&&needsRun(session))continue;
        groups.set(key,{session,dir});
      }
    }
    if(!build)continue;
    const sessions={};
    for(const name of order){
      const selected=groups.get(name);
      if(!selected)continue;
      const {session,dir}=selected;
      sessions[name]=session;
      session.captures.forEach(({id,hash,bytes},i)=>{
        const row=session.rows[i];
        assert.match(id,/^(release|project)-[a-z0-9]+(-[a-z0-9]+)*$/);
        assert(id.startsWith(mode+'-')&&!files.has(id),'Conflicting capture '+id);
        assert.equal(row.id,id);
        assert.equal(session.stops[i].id,id);
        assert.equal(row.build,mode);
        assert.equal(row.image,id+'.png');
        files.set(id,{dir,hash,bytes});
        screens.push(row);
      });
    }
    checks[mode]={...build,sessions};
    report[mode]=inventory(sessions,order);
  }
  assert(screens.length>0,'No complete sessions');
  return {checks,report,screens,files};
}

export function merge(out,dirs,orders){
  assert(dirs.length,'Pass one or more TCGer walk directories');
  const target=resolve(out);
  assert(!existsSync(target),'Choose a new output folder');
  const runs=dirs.map(dir=>({dir,data:read(join(dir,'checks.json'))}));
  const {checks,report,screens,files}=selectSessions(runs,orders);
  const observed=graph(checks);
  mkdirSync(dirname(target),{recursive:true});
  const scratch=mkdtempSync(join(dirname(target),'.'+basename(target)+'-'));
  const write=(file,object)=>writeFileSync(join(scratch,file),JSON.stringify(object,null,2)+'\n',{mode:0o600});
  mkdirSync(join(scratch,'review/controls'),{recursive:true});
  for(const [id,{dir,hash,bytes}] of files){
    const png=readFileSync(join(dir,id+'.png'));
    assert.equal(png.length,bytes,id);
    assert.equal(createHash('sha256').update(png).digest('hex'),hash,'Changed capture '+id);
    writeFileSync(join(scratch,id+'.png'),png,{mode:0o600});
    const control='review/controls/'+id+'.json';
    if(existsSync(join(dir,control))){
      const state=read(join(dir,control));
      if(state.id===id&&state.hash===hash)write(control,state);
    }
  }
  write('checks.json',checks);
  write('screens.json',screens);
  write('inventory.json',report);
  write('graph.json',observed);
  renameSync(scratch,target);
  return Object.fromEntries(Object.entries(report).map(([k,{completed,total,screens}])=>[k,{completed,total,screens}]));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [out,...dirs]=process.argv.slice(2);
  assert(out&&dirs.length,'Usage: node tcger-merge.js OUTPUT RUN [RUN ...]');
  const orders={};
  for(const key of ['release','project'])orders[key]=(await import('./tcger-'+key+'.js')).order;
  console.log(merge(out,dirs,orders));
}
