const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,mkdirSync,writeFileSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {destinations}=require('./destinations.cjs');

test('several sample inputs retain one destination per build and cannot earn an app match',t=>{
  const dir=mkdtempSync(join(tmpdir(),'apppath-destinations-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  mkdirSync(join(dir,'static'));
  const component='ScannerMatchPickerView';
  const example=(build,id)=>({app:'TCGer',kind:'Isolated',component,build,id});
  const items=[example('project','match'),example('project','removed'),example('release','release-removed')];
  const inventory={
    captures:{match:{},removed:{},walk:{}},
    destinations:[{id:component,captures:['match','removed','walk'],origins:[{role:'sheet',site:'Views/Foo.swift:28'}]}]
  };
  writeFileSync(join(dir,'static/comparison.json'),JSON.stringify({builds:{release:inventory,project:inventory}}));
  const [release,project]=destinations(items,dir);
  assert.deepEqual(release.studies,['release-removed']);
  assert.deepEqual(project.studies,['match','removed']);
  assert.equal(project.study,'match');
  assert.deepEqual(project.captures,[]);
  assert.deepEqual(release.captures,[]);
  assert.equal(project.site,'Foo.swift:28');
  items.push({app:'TCGer',kind:'Interaction',build:'project',id:'walk'});
  const updated=destinations(items,dir);
  assert.equal(updated.length,2);
  assert.deepEqual(updated[1].captures,['walk']);
  assert.deepEqual(updated[1].studies,['match','removed']);
  assert.deepEqual(updated[0].captures,[]);
});
