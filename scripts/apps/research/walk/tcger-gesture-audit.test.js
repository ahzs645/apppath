import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {encode} from 'fast-png';
import {gestureAudit} from './tcger-gesture-audit.js';

// Use a real, in-memory blank PNG. No app, workspace fixtures or device.
const size=[440,956];
const image=Buffer.from(encode({width:440,height:956,channels:1,data:new Uint8Array(440*956)}));
const hash=createHash('sha256').update(image).digest('hex');
const audit=(sessions,readImage=()=>image)=>gestureAudit('release',{sessions,size},readImage);
const tap={kind:'tap',x:70,y:904};
const scroll={kind:'scroll',x:205,y:468,dy:425};
const swipe={kind:'drag',x:134,y:527,x2:288,y2:527};
const dismiss={kind:'drag',x:220,y:90,x2:220,y2:886};
const settle={kind:'settle'};
const state=letter=>letter.repeat(24);

function session(events,stops){
  const s={ok:true,nodes:{},events:[],rows:[],captures:[],stops:[]};
  const add=key=>s.nodes[key]??={titles:[key===state('a')?'Dashboard':'Other'],captures:[]};
  for(const [start,action,end] of events){
    const from=state(start),to=state(end);
    add(from); add(to);
    s.events.push({from,action,to,changed:from!==to});
  }
  for(const [name,after] of stops){
    const id='release-'+name;
    const key=after?s.events[after-1].to:s.events[0].from;
    s.nodes[key].captures.push(id);
    s.stops.push({id,after,state:key});
    s.captures.push({id,hash,bytes:image.length,expected:['Label'],absent:[]});
    s.rows.push({id});
  }
  return s;
}

test('separate swipe directions and nested dismissals, preserving a witnessed return',()=>{
  const s=session([['a',tap,'b'],['b',swipe,'c'],['c',dismiss,'b'],
    ['b',{...swipe,x2:12},'d'],['d',dismiss,'e']],[['list',1],['actions',2]]);
  s.nodes[state('b')].modal=s.nodes[state('c')].modal=true;
  const {steps,paths,counts}=audit({binder:s});
  assert.deepEqual(steps.map(r=>r.action),['swipe:right','dismiss','swipe:left','swipe:down']);
  assert.deepEqual(steps[0].source,{via:'captured',id:'release-list'});
  assert.deepEqual(steps[0].result,{via:'captured',id:'release-actions'});
  assert.deepEqual(steps[1].result,{via:'previous',id:'release-list'});
  assert.equal(steps[1].returnedTo,'release-list');
  assert.deepEqual(paths.binder.slice(0,steps[1].step),['tap','swipe:right','dismiss']);
  assert.deepEqual(counts.kinds,{swipe:3,dismiss:1,key:0,input:0,scroll:0});
});

test('collapse settling before comparing states and never borrow the next input’s capture',()=>{
  const s=session([['a',scroll,'b'],['b',settle,'a'],['a',{...scroll,dy:-90},'a'],
    ['a',settle,'c'],['c',settle,'d'],['d',scroll,'e'],['e',tap,'f']],
    [['start',0],['settled',5],['later',7]]);
  const {counts,steps}=audit({reader:s});
  assert.equal(counts.unchanged,1);
  assert.equal(counts.changed,2);
  assert.equal(steps[0].changed,false);
  assert.equal(steps[0].returnedTo,undefined);
  assert.equal(steps[1].action,'scroll:up');
  assert.equal(steps[1].step,2);
  assert.equal(steps[1].to,state('d'));
  assert.equal(steps[1].result.id,'release-settled');
  assert.deepEqual(steps[2].result,{via:'traceOnly'});
});

test('use the shortest recorded prefix and retain both owners with separate image evidence',()=>{
  const long=session([['a',tap,'b'],['b',tap,'c'],['c',swipe,'d']],[['binder',2],['move',3]]);
  const short=session([['a',tap,'c'],['c',swipe,'d']],[['found',1]]);
  const {counts,steps,paths}=audit({long,short});
  assert.equal(counts.distinct,1);
  assert.equal(steps.length,2);
  assert.equal(steps[0].result.via,'captured');
  assert.deepEqual(steps[1].result,{via:'matching',id:'release-move'});
  assert.equal(steps[1].source.id,'release-found');
  assert.equal(steps[1].returnedTo,undefined);
  assert.deepEqual(steps.filter(r=>r.shortest).map(r=>r.session),['short']);
  assert.deepEqual(paths.short,['tap','swipe:right']);
});

test('keyboard and input summaries expose no typed values, labels, coordinates or commands',()=>{
  const secret='sensitive-draft-13579';
  const s=session([['a',{...tap,label:secret,hold:750},'b'],['b',{kind:'input',value:secret},'c'],
    ['c',{kind:'key',name:'Control+a'},'c'],['c',{kind:'key',name:'Escape'},'a']],
    [['home',0],['focus',1]]);
  s.nodes[state('c')].titles=[secret];
  s.captures[1].expected=[secret];
  s.rows[0].steps=[secret];
  const result=audit({query:s});
  assert.deepEqual(result.paths.query,['hold','input','key:Control+a','key:Escape']);
  assert.equal(result.steps.length,3);
  assert.equal(result.steps[2].returnedTo,'release-home');
  assert.doesNotMatch(JSON.stringify(result),/sensitive-draft|"(?:x|value|label|titles|holdMs)":/);
});

test('reject unsafe and disconnected prefixes, omit incomplete walks, and distrust stale images',()=>{
  const make=()=>session([['a',tap,'b'],['b',swipe,'c']],[['from',1],['to',2]]);
  const unsafe=make(),broken=make(),failed=make(),badKey=make(),outside=make(),stale=make();
  unsafe.events[0].action={kind:'launch-unreviewed'};
  broken.events[1].from=state('a');
  failed.blocked=['unreviewed'];
  badKey.events[0].action={kind:'key',name:'unreviewed'};
  outside.events[1].action={...swipe,x2:440};
  stale.captures[1].hash='0'.repeat(64);
  const result=audit({unsafe,broken,failed,badKey,outside,stale},id=>id==='release-from'?null:image);
  assert.equal(result.counts.sessions,1);
  assert.equal(result.counts.rejected,4);
  assert.equal(result.counts.images,0);
  assert.equal(result.steps[0].source.via,'traceOnly');
  assert.equal(result.steps[0].result.via,'traceOnly');
  assert.doesNotMatch(JSON.stringify(result),/unreviewed|release-from|release-to/);
});
