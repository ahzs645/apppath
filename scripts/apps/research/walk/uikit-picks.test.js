// Browser-free regression tests for the sample-picker traversal.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,expected,statistics,screen,link,picker,pairs,checkRows,pickId} from './uikit-picks-model.js';

const source=readFileSync(new URL('../../ios/App.swift',import.meta.url),'utf8');
const baseline={id:picker,labels:[
  'Moon Twilight Magic Add','Star North Star Magic Add','Cloud Tempest Magic Add','Sun Sunburst Pokémon Add',
  'Bolt Fill Thunder Pokémon Add','Leaf Fill Forest Pokémon Add','Drop Fill Tide Pokémon Add','Flame Fill Flame Pokémon Add'
]};
const model=fixture(source,baseline);

test('all ordered choices, duplicates and both scroll positions are enumerated',()=>{
  assert.equal(new Set(pairs.map(pickId)).size,64);
  assert.deepEqual(pairs.slice(0,3),[[1,1],[1,8],[8,1]]);
  assert.equal(pairs.filter(([i,j])=>i===j).length,8);
  assert.equal(pairs.flat().filter(n=>n===8).length,16);
  assert.equal(new Set(pairs.map(p=>expected(model,p).labels.join('|'))).size,64);
  for(const p of pairs){
    const {rows,totals}=expected(model,p);
    assert.equal(totals.copies,14);
    assert.equal(totals.unique,p[0]===p[1]?9:10);
    assert.equal(rows.reduce((n,r)=>n+r.copies,0),2);
    assert.equal(screen(model,p).steps.filter(s=>s==='Scroll down').length,p.filter(n=>n===8).length);
  }
});

test('a repeated choice increases the count and total while retaining the unit price',()=>{
  const first=expected(model,[2]),both=expected(model,[2,2]);
  assert.equal(first.rows[0].copies,1);
  assert.deepEqual(both.rows,[{name:'North Star',tcg:'Magic',price:8.5,copies:2}]);
  assert.deepEqual(both.labels.slice(-6),['star.fill','North Star','$8.50','−','2','+']);
  assert.deepEqual(both.totals,{binders:3,unique:9,copies:14,value:146});
  assert.equal(statistics(expected(model,[8,2]).totals).at(-1),'Dollarsign Circle Fill EST. VALUE $152.50');
  assert.deepEqual(expected(model,[3,2]).rows.map(r=>r.name),['Tempest','North Star']);
  assert.throws(()=>expected(model,[0,1]));
  assert.throws(()=>expected(model,[1,2,3]));
});

test('fixture refuses a changed order, stock valuation or copy-increment rule',()=>{
  assert.throws(()=>fixture(source,{id:picker,labels:[...baseline.labels].reverse()}));
  assert.throws(()=>fixture(source.replace('price: 8.5','price: 9'),baseline));
  assert.throws(()=>fixture(source.replace('copies += 1','copies = 1'),baseline));
});

test('displayed order, unit prices and copies are independently checked',()=>{
  const aim=expected(model,[8,1]);
  const v={labels:aim.labels,actions:['‹ Back','Add card','−','+','−','+'],
    hits:[210,330].map(y=>({name:'+',y,reachable:true,disabled:false}))};
  checkRows(v,aim);
  for(const mutate of [
    v=>v.labels=expected(model,[1,8]).labels,v=>v.hits.reverse(),v=>v.hits[1].reachable=false,
    v=>v.labels[7]='$2.00',v=>v.labels[9]='2',v=>v.actions.pop()
  ]){
    const bad=structuredClone(v);
    mutate(bad);
    assert.throws(()=>checkRows(bad,aim));
  }
});

test('links require trusted touches and the measured scroll to Flame',()=>{
  const hit={x:201,y:80,reachable:true,disabled:false,hit:'CANVAS'};
  const tap=name=>({...hit,name,kind:'tap',touch:{tag:'CANVAS',type:'pointerdown',trusted:true,pointer:'touch',x:201,y:80}});
  const scroll={...hit,kind:'scroll',dx:0,dy:90,touch:{tag:'CANVAS',type:'wheel',trusted:true,dx:0,dy:90,x:201,y:80}};
  const targets=[tap('Add card'),scroll,tap(model.options[7])];
  const get=t=>link(model,pickId([4]),[4,8],t);
  assert.deepEqual(get(targets).steps.map(t=>t.kind),['tap','scroll','tap']);
  for(const mutate of [
    a=>a.splice(1,1),a=>a[0].touch.trusted=false,a=>a[1].touch.dy=120,
    a=>a[2].touch.y=109,a=>a[2].name=model.options[0],a=>a[2].touch.tag='BUTTON'
  ]){
    const bad=structuredClone(targets);
    mutate(bad);
    assert.throws(()=>get(bad));
  }
  assert.deepEqual(link(model,picker,[1],[tap(model.options[0])]),
    {from:picker,to:'uikit-pick-1',x:201,y:80,label:'Twilight'});
});
