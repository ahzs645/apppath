// node --test scripts/apps/research/walk/pgmaps.test.js
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {names} from './pgmaps-inventory.js';
import {auditChoices,nextChoices,testSites} from './pgmaps-source.js';
import {mapRoutes} from './pgmaps-routes.js';
import {playbackFor} from './pgmaps-playback.js';

test('finds literal JSX controls and keeps computed families separate',()=>{
  const text=`// testID="comment"
    const body=<>
      <Button testID={(browse ? 'project-feature-' : 'pick-') + i} onPress={open}/>
      <Menu testID={x ? 'first' : y ? 'second' : undefined} title="Mode" options={values}/>
      <OptionalMenu testID="fixed" title="Optional" />
      <Label testID={token} />
      <Text>{'testID="string"'}</Text>
    </>`;
  const sites=[],menus=[];
  testSites(text,(site,ids)=>sites.push([site.line,site.component,[...ids],site.handlers]),
    menu=>menus.push([menu.kind,menu.labels]));
  assert.deepEqual(sites,[
    [3,'Button',['project-feature-*','pick-*'],['onPress']],
    [4,'Menu',['first','second'],undefined],
    [5,'OptionalMenu',['fixed'],undefined],
    [6,'Label',['*'],undefined]
  ]);
  assert.deepEqual(menus,[['choices',['Mode']],['choices',['Optional']]]);
});

test('legend replay waits for the right map and never replays a saved-item edit',()=>{
  const marker='#[aria-label^="Transit. "]:visible';
  const flows=new Map([['key-transit',{marker}],['saved-list',{}]]);
  const visit=(id,target)=>({captures:[{
    screen:{id,url:'?page=mode-transit&focus=1'},
    playback:{marker:'@visible',actions:[{action:'tap',target}]}
  }]});
  const replay=playbackFor({
    'key-transit':visit('extra-transit','@open-legend'),
    'saved-list':visit('extra-favourite','@save-map')
  },flows);
  assert.deepEqual(replay['extra-transit'].actions,[
    {action:'center',target:'#[aria-label^="Transit. "]'},
    {action:'tap',target:'@open-legend'}
  ]);
  assert(replay['extra-favourite'].manual);
  assert.deepEqual(replay['extra-favourite'].actions,[]);
});

test('visible choices track the selected option separately for each host',()=>{
  const screen=(id,selected)=>({screen:{id},choices:{
    segments:[{id:'mode',label:'Mode',items:['First','Second'].map(label=>({label,selected:selected===label}))}],
    pickers:[{id:'source',label:'Data',caption:'All'}]
  }});
  const report=auditChoices({
    transit:{captures:[screen('a','First'),screen('b','Second'),{screen:{id:'c'},choice:{testID:'source'}}]},
    parks:{captures:[screen('d','First')]}
  });
  assert.equal(report.samples,3);
  assert.deepEqual(report.pickers.map(p=>[p.flow,p.opened]),[['transit',true],['parks',false]]);
  assert.deepEqual(report.segments.map(s=>s.items[1].selectedIn),[['b'],[]]);
});

const root=process.env.PGMAPS_SOURCE||'.sources/mobile/pgmaps/apps/mobile/src';
test('the real reducer graph is closed and every recorded shortest path reaches its node',{
  skip:!existsSync(join(root,'navigation/routes.ts'))
},async()=>{
  const result=await mapRoutes(root,names);
  const graph=new Map(result.nodes.map(node=>[node.id,node]));
  assert.equal(result.nodes.length,graph.size);
  let count=0;
  for(const node of result.nodes){
    let current=graph.get('base');
    for(const step of node.path)current=graph.get(current.edges[step]);
    assert.equal(current,node);
    for(const next of Object.values(node.edges)){
      assert(graph.has(next));
      assert.notEqual(next,node.id);
      assert(graph.get(next).path.length<=node.path.length+1);
      count++;
    }
  }
  assert.equal(result.summary.transitions,count);
  assert.equal(graph.get('search/detail').label,'Search');
  assert.equal(graph.get('table/detail').label,'Table');
  assert.equal(graph.get('table/detail/tool').label,'Details');
  assert.equal(graph.get('maps/results').edges.back,'maps');
  assert.equal(graph.get('maps/results').online.history.root,'maps');
  assert.equal(graph.get('maps/results').local.history,null);
  assert(result.summary.checks.staleBack>0);
  assert(result.summary.checks.stalePop>0);
  assert(result.summary.checks.invalidPop>0);
  assert(result.summary.checks.wrongOwner>0);
});

test('the next choices list uses the shortest example and excludes disabled and already selected rows',()=>{
  const screen=(id,steps,checked)=>({screen:{id,steps:Array(steps)},choice:{
    label:'Mode',items:['A','B','C','D'].map((label,index)=>({
      index,label,disabled:label==='C',selected:checked===label
    })),focusedRows:3
  }});
  const report=nextChoices({
    first:{captures:[screen('long',5,'A'),screen('short',2,'B')]},
    other:{captures:[screen('other',1,'D')]}
  });
  assert.deepEqual(report.byKind,{picker:0,segment:0,radio:3});
  assert.deepEqual(report.targets.map(t=>[t.example,t.option.label]),[
    ['other','A'],['other','B'],['short','D']
  ]);
});

test('queue distinguishes a tap from a confirmed selection in the same host',()=>{
  const sample=id=>({screen:{id,steps:['Open menu']},choice:{label:'Selection',
    items:[{index:0,label:'A',selected:true},{index:1,label:'B'}]},
    choices:{segments:[],pickers:[{caption:'Size 8'}]}});
  const menu={action:'tap',role:'menuitemradio',menu:'Selection',option:'B'};
  const queue=nextChoices({
    first:{events:[menu,{...menu,menu:'Other'}],captures:[sample('one')]},
    second:{captures:[sample('two')]}
  }).targets;
  assert.deepEqual(queue.filter(c=>c.kind==='radio').map(c=>[c.flow,c.matchedTaps]),
    [['second',undefined],['first',1]]);
  assert.equal(queue[0].caption,'Size 8');
});

test('a parcel starts on its own layer before touching the map',()=>{
  const flows=new Map([['parcels',{marker:'#[aria-label^="ParcelMap. "]:visible'}]]);
  const point={action:'point',x:169,y:501};
  const replay=playbackFor({parcels:{captures:[{
    screen:{id:'extra-parcel',url:'?page=mode-parcelmap&focus=1'},
    playback:{marker:'@save-map',actions:[point]}
  }]}},flows);
  assert.deepEqual(replay['extra-parcel'].actions,[
    {action:'center',target:'#[aria-label^="ParcelMap. "]'},point
  ]);
});
