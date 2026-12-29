import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,existsSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {combineRuns,mergeWalks} from './pg-merge.js';

const known=new Set(['places','settings']);
const run=(dir,id='a',error=false)=>({dir,walks:{
  places:{error,captures:[{screen:{id:'extra-'+id,image:'extra-'+id+'.png'}}]},
}});
test('newest verified flow wins, and a failed run never removes its proof',()=>{
  const {walks,files}=combineRuns([run('A'),run('B','b'),run('C','c',true)],known);
  assert.equal(walks.places.error,false);
  assert.deepEqual([...files],[['extra-b.png',join('B','extra-b.png')]]);
  assert.throws(()=>combineRuns([run('A')],new Set()),/Unknown flow/);
  assert.throws(()=>combineRuns([run('A','../bad')],known));
  const duplicate=run('B');
  duplicate.walks.settings=duplicate.walks.places;
  assert.throws(()=>combineRuns([run('A'),duplicate],known),/Multiple flows/);
});
test('publish only after verification and keep the worker files independent',t=>{
  const dir=mkdtempSync(join(tmpdir(),'pg-merge-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const out=join(dir,'out'),file='extra-a.png';
  writeFileSync(join(dir,'walk.json'),JSON.stringify(run(dir).walks));
  writeFileSync(join(dir,file),'first');
  assert.throws(()=>mergeWalks(out,[dir],known,()=>{throw Error('Bad pixels')}),/Bad pixels/);
  assert.equal(existsSync(out),false);
  mergeWalks(out,[dir],known,(temp,records)=>{
    assert.equal(readFileSync(join(temp,file),'utf8'),'first');
    assert.deepEqual(records,run(dir).walks);
  });
  writeFileSync(join(dir,file),'second');
  assert.equal(readFileSync(join(out,file),'utf8'),'first');
  assert.throws(()=>mergeWalks(out,[dir],known,()=>{}),/new WALK_PG_OUT/);
});
