// node --test scripts/apps/research/walk/pgmaps-edges.test.js
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {before,describe,test} from 'node:test';
import {checkEdges,pathMasks,replayEdges,selectCases} from './pgmaps-edges.js';
import {returnPlans,verifyPlan} from './pgmaps-returns.js';

test('visible controls count once, with Close, Back and Explore kept distinct',()=>{
  assert.throws(()=>returnPlans(['favourites']),/Unknown return group/);
  const maps=returnPlans(['maps','maps']);
  assert.equal(maps.length,1);
  const controls=key=>returnPlans([key])[0].steps.filter(row=>row.control).map(row=>[row.action,row.control]);
  assert.deepEqual(controls('maps'),[['popPage.0','Back'],['dismiss','Explore'],['dismiss','Explore']]);
  assert.deepEqual(controls('search'),[['back','Details'],['back','Search'],['back','Close']]);
  assert.deepEqual(controls('table'),[['back','Table'],['back','Close']]);
});

test('masks cover both the entry and the final action, including unknown operations',()=>{
  assert.deepEqual(pathMasks(['panel.maps','panel.settings','popPage.0']),[]);
  assert.deepEqual(pathMasks(['panel.saved','showFavourite','back']),['personal','fixture']);
  assert.deepEqual(pathMasks(['panel.search','record']),['edit','fixture']);
  assert.deepEqual(pathMasks(['sheet.packs','panel.downloads','dismiss']),['field','transfer']);
  assert.deepEqual(pathMasks(['openLinkedCatalogue','panel.detail','back']),['external','fixture']);
  assert.deepEqual(pathMasks(['panel.future','back']),['unreviewed']);
});

test('a matching Details screen with the wrong parent fails the replay',()=>{
  const nodes=[
    {id:'base',path:[],edges:{'panel.search':'search'}},
    {id:'search',path:['panel.search'],edges:{'panel.detail':'search/detail'}},
    {id:'search/detail',path:['panel.search','panel.detail'],edges:{}}
  ];
  const transition=(route,action)=>route?{...action,previous:{kind:'map',panel:'table'}}:action;
  assert.throws(()=>replayEdges({nodes},{transition}),/Wrong destination for search panel.detail/);
});

const root=process.env.PGMAPS_SOURCE||'.sources/mobile/pgmaps/apps/mobile/src';
describe('PGMaps Field at b861bd0',{skip:!existsSync(join(root,'navigation/routes.ts'))},()=>{
  let report;
  before(async()=>{report=await checkEdges(root)});

  test('browser plans agree with modeled destinations and exclude sensitive operations',()=>{
    const plans=returnPlans();
    const rows=verifyPlan(plans,report.cases);
    assert.equal(rows.length,11);
    assert.equal(rows.filter(row=>!row.masks.length).length,4);
    assert.throws(()=>verifyPlan([...plans,plans[0]],report.cases),/Duplicate return/);
    const sensitive={from:'base',action:'panel.downloads',to:'downloads'};
    assert.throws(()=>verifyPlan([{steps:[sensitive]}],report.cases),/Review operation/);
  });

  test('each changing transition gets one entry and action, including every missed return',()=>{
    assert.deepEqual(report.summary,{stacks:381,transitions:8045,shortest:380,additional:7665,
      returns:{back:373,popPage:48,dismiss:380}});
    const all=selectCases(report.cases,{all:true});
    assert.equal(new Set(all.map(({from,action,to})=>JSON.stringify([from,action,to]))).size,8045);
    assert.equal(all.filter(r=>r.onShortestPath).length,380);
    const returns=selectCases(all,{});
    assert.equal(returns.length,801);
    assert(returns.every(r=>!r.onShortestPath));
    assert(returns.filter(r=>r.action==='dismiss').every(r=>r.to==='base'));
    assert.equal(selectCases(all,{unmasked:true}).length,13);
    assert.throws(()=>selectCases(all,{from:'unknown'}),/Unknown PGMaps stack/);
  });

  test('details keep the entry-specific label and a second Back can retrace a tool',()=>{
    for(const [from,label,to] of [['search/detail','Search','search'],['table/detail','Table','table'],
      ['search/detail/tool','Details','search/detail']]){
      const rows=selectCases(report.cases,{from});
      const back=rows.find(r=>r.action==='back');
      assert.deepEqual(back.entry,from.split('/').map(name=>'panel.'+name));
      assert.equal(back.backLabel,label);
      assert.equal(back.to,to);
      assert.equal(rows.find(r=>r.action==='dismiss').to,'base');
      assert.deepEqual(selectCases(rows,{from,unmasked:true}),[]);
    }
  });

  test('page pops distinguish depth and action even when Back has the same destination',()=>{
    const rows=selectCases(report.cases,{from:'maps/downloads/downloadInfo'});
    assert.deepEqual(Object.fromEntries(rows.map(r=>[r.action,r.to])),{
      back:'maps/downloads',dismiss:'base','popPage.0':'maps','popPage.1':'maps/downloads'
    });
    assert(rows.every(r=>r.masks.includes('transfer')&&r.masks.includes('fixture')));
    const linked=selectCases(report.cases,{from:'maps/results'});
    assert.deepEqual(linked.find(r=>r.action==='popPage.0').entry,['openLinkedCatalogue']);
  });
});
