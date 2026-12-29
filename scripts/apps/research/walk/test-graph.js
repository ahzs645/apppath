// These tests are independent of the app sources, fonts and private review data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import registry from './launches.cjs';
import compiler from './compile-swift.cjs';
import {sheetFrame} from './tcger-sheet.js';

const {compile}=compiler;
const {digest,pgActions}=registry;
const id='project-edit';
function session(){
  return {
    ok:true,nodes:{
      entry:{titles:['Dashboard','9:41'],captures:[]},
      detail:{titles:['Collection'],captures:[]},
      editor:{titles:['Edit'],captures:[id]},
      exit:{captures:[]}
    },
    events:[
      {from:'entry',to:'detail',action:{kind:'tap',x:100,y:221}},
      {from:'detail',to:'detail',action:{kind:'settle'}},
      {from:'detail',to:'editor',action:{kind:'tap',x:350,y:74}},
      {from:'editor',to:'exit',action:{kind:'tap',x:31,y:82}}
    ],
    stops:[{id,state:'editor',after:3}],
    captures:[{id,expected:['Edit'],absent:['Dashboard']}]
  };
}
const routes=run=>compile({project:{sessions:{flow:run}}},'project');
test('Swift walkthroughs stop at the observed action, before dismissal',()=>{
  const plan=routes(session())[id];
  assert.deepEqual(plan.actions.map(a=>[a.kind,a.titles]),[
    ['tap',['Dashboard']],['tap',['Collection']]
  ]);
  assert.deepEqual(plan.expected,['Edit']);
  assert.deepEqual(plan.absent,['Dashboard']);
  for(const key of ['errors','pageErrors','blocked']){
    assert.deepEqual(routes({...session(),[key]:['Not available']}),{});
  }
  assert.deepEqual(routes({...session(),ok:false}),{});
});
test('Reject broken predecessors, incorrect stops and replay outside the device',()=>{
  for(const mutation of [
    r=>{r.events[2].from='entry'},
    r=>{r.events[2].to='exit'},
    r=>{r.stops[0].after=1},
    r=>{r.stops[0].after=0},
    r=>{r.nodes.editor.captures=[]},
    r=>{r.events[0].action.x=402},
    r=>{r.events[0].action={kind:'drag',x:0,y:23,x2:200,y2:890}},
    r=>{r.events[0].action={kind:'input',value:'https://example.org/'}},
    r=>{r.events[0].action={kind:'key',name:'Meta+l'}},
    r=>{r.events[0].action={kind:'unknown'}},
  ]){
    const run=session();mutation(run);assert.throws(()=>routes(run),String(mutation));
  }
});

const clip={op:'clip',path:{r:23,rect:[0,62,402,812]}};
const title={op:'text',x:10,y:89,lines:[{s:'Products',x:0,y:0,w:89}]};
const map=(...ops)=>sheetFrame({ops,width:402,height:874});
const move=(x,y)=>({op:'transform',m:[1,0,0,1,x,y]});
test('Report translations, ancestor clipping, alpha and the front sheet',()=>{
  assert.equal(map(title),null);
  assert.equal(map(clip,title).settled,true);
  assert.deepEqual(map(clip,title).text,['Products']);
  const hidden=map(move(0,812),clip,title);
  assert(!hidden.visible&&!hidden.settled);
  assert.deepEqual(hidden.text,[]);
  assert(!map({op:'layer',a:0},clip,title).visible);
  assert(!map({op:'clip',path:{rect:[0,0,402,50]}},clip,title).visible);
  assert(!map(move(10,0),clip,title).settled);
  const stacked=map(clip,title,{op:'save'},move(0,18),clip,title,{op:'restore'});
  assert(stacked.visible&&!stacked.settled);
  const nested=map({op:'save'},move(0,900),{op:'restore'},clip,title);
  assert(nested.settled);
  assert.deepEqual(nested.text,['Products']);
});

test('The same PGMaps control can lead to different checked states',()=>{
  const name='extra-legend';
  const path={url:'?page=explore&focus=1',actions:[{action:'tap',target:'@toggle-legend'}],marker:'@legend-layer-Parks'};
  const first=pgActions(name,path,{active:['legend-layer-Parks']});
  const second=pgActions(name,path,{active:[]});
  assert.notEqual(digest(first),digest(second));
  assert.notEqual(digest(first),digest(pgActions(name,path,{active:['legend-layer-Parks'],values:{Name:'Ascending'}})));
  assert.equal(pgActions(name,{...path,manual:true}),undefined);
  assert.equal(pgActions(name,{...path,marker:null}),undefined);
  for(const url of ['?page=map&focus=1&jump=evil','https://example.net/', '?page=map&chapter=0&focus=1']){
    assert.throws(()=>pgActions(name,{...path,url}));
  }
  for(const action of [{action:'tap'},{action:'point',x:-1,y:0},{action:'pan',x:1,y:1},
      {action:'press',target:'@test',value:'F2'},{action:'navigate'}]){
    assert.throws(()=>pgActions(name,{...path,actions:[action]}));
  }
});

test('Local air observations apply only to recorded station GETs, with cancellation',async()=>{
  const archive=readFileSync(new URL('../air-history.js',import.meta.url),'utf8');
  const calls=[];
  const window={fetch:async url=>{calls.push(String(url));return new Response('network')}};
  runInNewContext(archive,{window,Request,Response});
  let reads=0;
  window.installAirArchive(async()=>{
    reads++;
    return {files:{PG:'date,value\n2026-05-01,2'},lastPST:'2026-05-01',source:'local test'};
  });
  const url='https://www.env.gov.bc.ca/epd/bcairquality/aqo/csv/Hourly_Raw_Air_Data/Station/PG.csv';
  const result=await window.fetch(new Request(url));
  assert.equal(await result.text(),'date,value\n2026-05-01,2');
  assert.equal(result.headers.get('X-AppPath-Snapshot-PST'),'2026-05-01');
  assert.equal(await (await window.fetch(url)).text(),'date,value\n2026-05-01,2');
  assert.equal(reads,1);
  await assert.rejects(window.fetch(url,{signal:AbortSignal.abort()}));
  assert.equal(calls.length,0);
  for(const [u,opts] of [[url.replace('PG.csv','Other.csv')],[url+'?other'],[url,{method:'POST'}],[url.replace('www.env.gov.bc.ca','example.net')]]){
    assert.equal(await (await window.fetch(u,opts)).text(),'network');
  }
  assert.equal(calls.length,4);
});
