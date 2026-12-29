// Reconcile the complete sweep against current source, captures and trusted gestures.
import assert from 'node:assert/strict';
import {readFileSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {decode} from 'fast-png';
import {all,home,inputName,signature,enumerate,screen,destinations,hash,checkTap,keyboardRimErrors} from './uikit-search-model.js';

const root=fileURLToPath(new URL('../../../../dist/new/walk/',import.meta.url));
const dir=join(root,'uikit-search');
const read=name=>JSON.parse(readFileSync(join(dir,name+'.json')));
const source=readFileSync(new URL('../../ios/App.swift',import.meta.url),'utf8');
const model=enumerate(source);
assert.deepEqual(read('cases'),model);
const capture=read('checks');
const initial=readFileSync(join(root,'uikit/checks.json'));
const base=JSON.parse(initial);
assert.equal(capture.baseline,hash(initial));
assert.equal(capture.sourceSHA256,model.sourceSHA256);
assert.deepEqual([capture.failures,capture.errors,capture.blocked],[[],[],[]]);
assert.equal(capture.visits.length,model.lists);
assert.equal(capture.gates.length,4);
assert.deepEqual(read('screens'),model.cases.map(screen));

const byId=new Map(model.cases.map(c=>[c.id,c]));
const refs=new Map(base.visits.map(v=>[v.id,v]));
const visits=new Map(capture.visits.map(v=>[v.id,v]));
const checked=new Set(),names=new Set(),digests=new Set();
const screens=[],evidence={},links=[],baselineRepeatsExcluded=[],baselineKeyboardRims={};
const sameLabels=(a,b)=>assert.deepEqual([...a].sort(),[...b].sort());

function checkImage(path,visit){
  const png=readFileSync(join(path,visit.id+'.png'));
  assert.equal(hash(png),visit.digest);
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[402,874]);
  return png;
}
for(const id of [home,'uikit-first','uikit-trade',all]){
  const v=refs.get(id);
  checkImage(join(root,'uikit'),v);
  assert.equal(v.font,'sf-pro');
  evidence[id]={digest:v.digest,labels:v.labels,selected:v.selected,keyboard:v.keyboard,actions:v.actions};
}

let at,starts=0;
const typed=new Map();
for(const e of capture.events){
  if(e.kind==='start'){
    assert.equal(e.to,home);
    starts++;
  }else{
    assert.equal(e.from,at,'The trace is discontinuous');
    if(e.kind==='fill'){
      assert.equal(e.from,all);
      assert.equal(e.name,inputName);
      assert.equal(byId.get(e.to).query,e.value);
      assert(e.value.length&&e.value.length<=48&&e.to!==all);
      typed.set(e.to,e.value);
    }else{
      assert.equal(e.kind,'tap');
      assert.equal(e.target,checked.size);
      const t=capture.targets[e.target];
      checkTap(t,byId);
      assert.deepEqual([t.from,t.to],[e.from,e.to]);
      checked.add(e.target);
    }
  }
  at=e.to;
}
assert.equal(at,home);
assert.equal(checked.size,capture.targets.length);
for(const c of model.cases){
  const v=visits.get(c.id);
  assert(v&&v.font==='sf-pro'&&v.sf&&v.focused&&v.keyboard==='abc'&&v.selected===null);
  assert.equal(v.query,c.query);
  assert.equal(v.width,402);
  assert.deepEqual(v.canvas,[804,1748]);
  sameLabels(v.actions,[inputName,...destinations(c).map(a=>a.name)]);
  for(const action of v.actions)assert(v.tree.includes(action),c.id+' missing '+action);
  assert.equal(signature(v.query,v.labels,v.hits),c.key);
  assert.equal(capture.events[v.eventCount-1]?.to,c.id);
  assert.deepEqual(v.resultLabels,c.rows.map(r=>r.name));
  assert.deepEqual(v.paintErrors,[]);
  assert(!digests.has(v.digest));
  digests.add(v.digest);
  const image=checkImage(dir,v);
  if(c.baseline){
    const ref=refs.get(c.id);
    const previous=checkImage(join(root,'uikit'),ref);
    sameLabels(v.labels,ref.labels);
    sameLabels(v.actions,ref.actions);
    assert.equal(ref.query,v.query);
    assert.equal(ref.keyboard,v.keyboard);
    assert.equal(ref.selected,v.selected);
    if(ref.digest!==v.digest){
      const errors=keyboardRimErrors(decode(image),decode(previous));
      if(Number.isFinite(errors))baselineKeyboardRims[c.id]=errors;
      else baselineRepeatsExcluded.push(c.id);
    }
  }else{
    assert(!refs.has(c.id));
    screens.push(screen(c));
  }
  // Keep the original five baseline images in the viewer.
  evidence[c.id]={digest:c.baseline?refs.get(c.id).digest:v.digest,labels:v.labels,actions:v.actions,
    query:c.query,selected:v.selected,keyboard:v.keyboard,back:home,resultLabels:v.resultLabels};
  for(const a of destinations(c)){
    const records=capture.links.filter(l=>l.from===c.id&&l.name===a.name);
    assert.equal(records.length,1,c.id+' '+a.name);
    const [l]=records;
    const t=capture.targets[l.target];
    assert(checked.has(l.target));
    assert.deepEqual([l.from,l.to,l.label,l.kind],[c.id,a.to,a.label,a.kind]);
    assert.deepEqual([t.from,t.to,t.name,t.x,t.y],[l.from,l.to,l.name,l.x,l.y]);
    const [hit]=v.hits.filter(h=>h.name===l.name&&h.reachable&&!h.disabled);
    assert(hit&&Math.hypot(hit.x-l.x,hit.y-l.y)<=1);
    if(a.kind==='result'){
      names.add(a.name);
      const back=capture.targets[l.target+1];
      assert.deepEqual([back.from,back.name,back.to],[a.to,'‹ Back',home]);
    }
    if(!baselineRepeatsExcluded.includes(c.id))links.push({from:l.from,to:l.to,label:l.label,x:l.x,y:l.y});
  }
}
const count=kind=>capture.links.filter(l=>l.kind===kind).length;
assert.deepEqual([model.lists,screens.length,model.labels,names.size,model.rows,count('result'),
  count('clear'),count('cancel'),capture.links.length],[34,29,21,21,52,52,33,34,119]);
const prior=new Set(base.targets.filter(t=>t.reachable&&!t.disabled).map(t=>t.name));
// Only add the exact input proved by this transition. The position is
// the already focused field. It is not another tap in the app.
const fields=visits.get(all).hits.filter(h=>h.name===inputName&&h.hit==='INPUT'&&h.reachable&&!h.disabled);
assert.equal(fields.length,1);
assert.equal(typed.size,model.lists-1);
const fills=[];
if(!baselineRepeatsExcluded.includes(all)){
  for(const [to,input] of typed){
    if(baselineRepeatsExcluded.includes(to))continue;
    assert.equal(evidence[to].query,input);
    const {x,y}=fields[0];
    fills.push({from:all,to,input,x,y});
  }
}
const summary={lists:model.lists,extra:screens.length,substrings:model.substrings,resultLabels:names.size,
  newResultLabels:[...names].filter(name=>!prior.has(name)).length,results:count('result'),
  clear:count('clear'),cancel:count('cancel'),traceStarts:starts,verifiedTouches:checked.size,
  exportedLinks:links.length,exportedInputs:fills.length,baselineRepeatsExcluded,baselineKeyboardRims};
const file=join(dir,'verified.json');
const audit={baseline:capture.baseline,sourceSHA256:model.sourceSHA256,screens,evidence,links,fills,summary};
writeFileSync(file+'.next',JSON.stringify(audit,null,2)+'\n',{mode:0o600});
renameSync(file+'.next',file);
console.log(summary);
