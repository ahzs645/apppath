// Combine read-only snapshots from independent browser workers. Always
// publish into a new directory, and only after the usual audit passes.
import assert from 'node:assert/strict';
import {copyFileSync,constants,existsSync,mkdirSync,mkdtempSync,readFileSync,renameSync} from 'node:fs';
import {basename,dirname,join,resolve} from 'node:path';

export function combineRuns(runs,known){
  const selected=new Map();
  for(const {dir,walks} of runs){
    for(const [key,walk] of Object.entries(walks)){
      assert(known.has(key),'Unknown flow '+key);
      assert(Array.isArray(walk?.captures),'No captures array for '+key);
      const old=selected.get(key);
      // A failed revisit never supersedes a completed one. Preserve the
      // longest incomplete trace if no worker finished the flow.
      if(old&&walk.error&&(!old.walk.error||old.walk.captures.length>=walk.captures.length))continue;
      selected.set(key,{dir,walk});
    }
  }
  const files=new Map(),walks={};
  for(const [key,{dir,walk}] of selected){
    for(const {screen} of walk.captures){
      assert.match(screen.id,/^extra-[a-z0-9-]+$/);
      assert.equal(screen.image,screen.id+'.png');
      assert(!files.has(screen.image),'Multiple flows own '+screen.image);
      files.set(screen.image,join(dir,screen.image));
    }
    walks[key]=walk;
  }
  return {walks,files};
}

export function mergeWalks(out,dirs,known,verify){
  assert(dirs.length,'Pass the directories of the worker runs after --merge');
  const destination=resolve(out);
  assert(!existsSync(destination),'Choose a new WALK_PG_OUT for the merged results');
  const runs=dirs.map(dir=>({dir,walks:JSON.parse(readFileSync(join(dir,'walk.json'),'utf8'))}));
  const {walks,files}=combineRuns(runs,known);
  mkdirSync(dirname(destination),{recursive:true});
  const scratch=mkdtempSync(join(dirname(destination),'.'+basename(destination)+'-'));
  for(const [image,from] of files)
    copyFileSync(from,join(scratch,image),constants.COPYFILE_FICLONE|constants.COPYFILE_EXCL);
  const model=dirs.map(d=>join(d,'route-model.json')).findLast(p=>existsSync(p));
  if(model)copyFileSync(model,join(scratch,'route-model.json'));
  // The audit verifies each screenshot's bytes against its original SHA-256,
  // dimensions, font, loaded map state, marker, and replay boundaries.
  verify(scratch,walks);
  renameSync(scratch,destination);
  return {flows:Object.keys(walks).length,captures:files.size,output:out};
}
