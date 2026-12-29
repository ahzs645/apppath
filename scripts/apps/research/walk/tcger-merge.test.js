import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {merge,selectSessions} from './tcger-merge.js';
const order={project:['home','scan']};
const bytes=Buffer.from('test image');
const hash=createHash('sha256').update(bytes).digest('hex');
function run(dir,id='project-home'){
  const home={ok:true,missing:[],events:[],stops:[{id,state:'home',after:0}],
    nodes:{home:{titles:['Dashboard'],captures:[id]}},rows:[{id,build:'project',image:id+'.png'}],
    captures:[{id,bytes:bytes.length,hash,expected:['Dashboard'],absent:[]}]};
  return {dir,data:{project:{size:[402,874],font:'sf-pro',sessions:{home}}}};
}
test('a failed retry or missing icon cannot replace a complete session',()=>{
  const ok=run('original'),bad=run('try'),icons=run('icons');
  bad.data.project.sessions.home.errors=['partial'];
  icons.data.project.sessions.home.missing=['x'];
  const selected=selectSessions([ok,bad,icons],order);
  assert.equal(selected.files.get('project-home').dir,'original');
  assert.equal(selected.report.project.completed,1);
  assert.equal(selected.report.project.total,2);
  assert.equal(selectSessions([ok,run('second')],order).files.get('project-home').dir,'second');
  assert.throws(()=>selectSessions([bad],order),/No complete/);
});
test('rejects paths outside the run, conflicting records and mixed revisions',()=>{
  assert.throws(()=>selectSessions([run('x','../escape')],order));
  const item=run('x');
  item.data.project.sessions.scan=item.data.project.sessions.home;
  assert.throws(()=>selectSessions([item],order),/Conflicting capture/);
  item.data.project.size=[440,956];
  assert.throws(()=>selectSessions([item],order));
});
test('publish verified images together and omit controls from an older screenshot',t=>{
  const dir=mkdtempSync(join(tmpdir(),'tcger-merge-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const id='project-home',src=join(dir,'from'),target=join(dir,'to');
  mkdirSync(join(src,'review/controls'),{recursive:true});
  writeFileSync(join(src,'checks.json'),JSON.stringify(run(src).data));
  writeFileSync(join(src,'review/controls',id+'.json'),JSON.stringify({id,hash:'old'}));
  const png=join(src,id+'.png');
  writeFileSync(png,Buffer.alloc(bytes.length));
  assert.throws(()=>merge(target,[src],order),/Changed capture/);
  assert(!existsSync(target));
  writeFileSync(png,bytes);
  assert.equal(merge(target,[src],order).project.completed,1);
  assert.deepEqual(readFileSync(join(target,id+'.png')),bytes);
  assert(!existsSync(join(target,'review/controls',id+'.json')));
  assert.throws(()=>merge(target,[src],order),/new output/);
});
