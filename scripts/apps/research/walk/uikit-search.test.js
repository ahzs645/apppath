// node --test scripts/apps/research/walk/uikit-search.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {all,clear,destinations,enumerate,fixture,home,noResults,results,signature,checkTap,keyboardRimErrors} from './uikit-search-model.js';

const source=readFileSync(new URL('../../ios/App.swift',import.meta.url),'utf8');
const data=fixture(source);
const model=enumerate(source);

test('each field substring, empty query and no-match case belongs to exactly one group',()=>{
  const inputs=new Set();
  for(const c of model.cases){
    assert.equal(c.queries[0],c.query);
    for(const query of c.queries){
      const outputs=results(data,query);
      assert.deepEqual(outputs,c.rows);
      const labels=[...query?[clear]:[],...outputs.map(r=>r.name),...outputs.length?[]:[noResults]];
      assert.equal(signature(query,labels),c.key);
      assert(!inputs.has(query));
      inputs.add(query);
    }
  }
  assert.deepEqual([model.fields,model.substrings,inputs.size],[18,363,365]);
  assert.equal(new Set(model.cases.map(c=>c.key)).size,34);
  assert.equal(model.cases.filter(c=>c.baseline).length,5);
  assert.equal(model.cases.filter(c=>c.rows.length===2).length,19);
});

test('matching one binder by name can mix with card matches in another',()=>{
  const output=q=>results(data,q).map(r=>r.summary);
  assert.deepEqual(output(''),['8 copies','4 copies']);
  assert.deepEqual(output(' '),['8 copies','North Star']);
  assert.deepEqual(output('TRADE'),['4 copies']);
  assert.deepEqual(output('th'),['Thunder','North Star']);
  assert.deepEqual(output('comet'),[]);
  assert.deepEqual(output('POKE\u0301'),output('poké'));
  assert.deepEqual(output('poké'),['Sunburst, Thunder, Forest, Tide, Flame']);
  assert.deepEqual(output('m'),['Sunburst, Thunder, Forest, Tide, Flame','Twilight, North Star, Tempest']);
  assert.deepEqual(output('pokemon'),[]);
});

test('Clear may restore the first row last in the accessibility tree',()=>{
  const list=model.cases.find(c=>c.id===all);
  const [first,trade]=list.rows.map(r=>r.name);
  const labels=[trade,first];
  const point=(name,y)=>({name,y});
  assert.equal(signature('',labels,[point(trade,361),point(first,260)]),list.key);
  assert.notEqual(signature('',labels,[point(trade,260),point(first,361)]),list.key);
  assert.equal(signature('',labels,[point(trade,260),point(first,260)]),null);
  assert.equal(signature('',labels,[point(trade,260)]),null);
  assert.deepEqual(labels,[trade,first]);
});

test('button appearances and distinct result names have different totals',()=>{
  const actions=model.cases.flatMap(c=>destinations(c));
  const rows=actions.filter(a=>a.kind==='result');
  assert.equal(rows.length,52);
  assert.equal(new Set(rows.map(a=>a.name)).size,21);
  assert.equal(actions.filter(a=>a.to===home).length,34);
  assert.equal(actions.filter(a=>a.to===all).length,33);
  assert.equal(actions.length,119);
  assert.equal(model.cases.find(c=>c.query===' ').id,'uikit-search-case-space');
  assert.throws(()=>fixture(source.replace('binder.name.lowercased()', 'binder.name')));
});

test('a button at the same point can lead to different binders',()=>{
  const byId=new Map(model.cases.map(c=>[c.id,c]));
  const first=byId.get('uikit-search-case-th'),trade=byId.get('uikit-search-card');
  const tap=c=>({from:c.id,to:c.rows[0].target,name:c.rows[0].name,x:201,y:260,hit:'CANVAS',
    reachable:true,disabled:false,touch:{x:201,y:260,tag:'CANVAS',trusted:true,pointer:'touch'}});
  checkTap(tap(first),byId);
  checkTap(tap(trade),byId);
  for(const change of [{from:trade.id},{to:trade.rows[0].target},{hit:'INPUT'},
    {x:220},{reachable:false},{disabled:true},{touch:{...tap(first).touch,trusted:false}}]){
    assert.throws(()=>checkTap({...tap(first),...change},byId));
  }
});

test('keyboard antialiasing cannot excuse a changed card, key, or alpha',()=>{
  const image=()=>({width:402,height:874,channels:4,depth:8,data:new Uint8Array(402*874*4)});
  const reference=image(),current=image();
  const pixel=(x,y,rgb)=>current.data.set(rgb,4*(x+y*402));
  const popover={x:83,y:537,width:312,height:58};
  pixel(83,549,[2,4,3]);
  assert.equal(keyboardRimErrors(reference,current,popover),1);
  assert.equal(keyboardRimErrors(reference,current),Infinity);
  for(const [x,y,rgb] of [[59,150,[1,1,1]],[85,564,[1,1,1]],[144,565,[1,1,1]],[394,581,[5,1,0]]]){
    pixel(x,y,rgb);
    assert.equal(keyboardRimErrors(reference,current,popover),Infinity);
    pixel(x,y,[0,0,0,0]);
  }
  pixel(83,549,[0,0,0,0]);
  pixel(17,546,[8,8,8]);
  assert.equal(keyboardRimErrors(reference,current),1);
  for(const [x,y,rgb] of [[18,546,[9,9,9]],[19,546,[4,3,4]],[20,546,[0,0,0,1]],
    [20,260,[1,1,1]],[201,546,[1,1,1]],[201,700,[1,1,1]]]){
    pixel(x,y,rgb);
    assert.equal(keyboardRimErrors(reference,current),Infinity);
    pixel(x,y,[0,0,0,0]);
  }
  for(let x=0;x<17;x++)pixel(x,547,[1,1,1]);
  assert.equal(keyboardRimErrors(reference,current),Infinity);
});
