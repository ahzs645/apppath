// Read-only control inventory. Run after tcger.js --controls. Keep these
// private files under review, separate from any live launch manifests.
// --gestures-only needs only checks.json and the matching PNGs. Set
// TCGER_DEBUG_DIR to choose an isolated directory for gestures.json.
import {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {complete} from './tcger-inventory.js';
import {controlAudit} from './tcger-controls.js';
import {gestureAudit} from './tcger-gesture-audit.js';

const root=resolve(process.env.TCGER_OUT||resolve(process.env.WALK_OUT||'dist/new/walk','tcger'));
const review=resolve(process.env.TCGER_DEBUG_DIR||resolve(root,'review'));
const folder=resolve(review,'controls');
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const checks=read(resolve(root,'checks.json'));
const gesturesOnly=process.argv.includes('--gestures-only');
const sourceFile=resolve(root,'../static/comparison.json');
const source=!gesturesOnly&&existsSync(sourceFile)?read(sourceFile)?.builds:null;
const report={},gestures={};
for(const [mode,build] of Object.entries(checks)){
  gestures[mode]=gestureAudit(mode,build,id=>{
    const png=resolve(root,id+'.png');
    return existsSync(png)?readFileSync(png):null;
  });
  if(gesturesOnly){
    console.log(mode,JSON.stringify(gestures[mode].counts));
    continue;
  }
  const {sessions}=build;
  const good=Object.values(sessions).filter(complete);
  const outgoing=new Map();
  for(const {events} of good)for(const e of events){
    if(e.action.kind!=='tap')continue;
    if(!outgoing.has(e.from))outgoing.set(e.from,[]);
    outgoing.get(e.from).push(e);
  }
  const counts={screens:0,rows:0,observations:0,changed:0,unchanged:0,untried:0,namedTypes:0,unscoped:0,
    longPress:{changed:0,unchanged:0,untried:0}};
  const screens={};
  const mounted=new Map(),uikit=new Map();
  const direct=new Set(),ancestors=new Set();
  for(const {captures,stops} of good)for(const [i,{id,hash}] of captures.entries()){
    if(!/^(project|release)-[a-z0-9-]+$/.test(id))continue;
    const file=resolve(folder,id+'.json'),png=resolve(root,id+'.png');
    if(!existsSync(file)||!existsSync(png))continue;
    const data=read(file);
    if(data.id!==id||data.hash!==hash||data.state!==stops[i]?.state)continue;
    if(createHash('sha256').update(readFileSync(png)).digest('hex')!==hash)continue;
    const unscoped=!!(captures[i].sheet&&!data.overlays);
    if(unscoped)counts.unscoped++;
    const controls=unscoped?[]:controlAudit(data.controls,outgoing.get(data.state)||[]);
    for(const name of data.mounted||[]){
      if(!mounted.has(name))mounted.set(name,[]);
      mounted.get(name).push(id);
    }
    for(const name of data.uikit||[]){
      if(!uikit.has(name))uikit.set(name,[]);
      uikit.get(name).push(id);
    }
    screens[id]={state:data.state,roles:data.roles,controls,unscoped,
      ...(data.front?{front:data.front}:{}),...(data.uikit?{uikit:data.uikit}:{}),
      ...(data.typography?{typography:data.typography}:{})};
    counts.screens++;
    counts.rows+=data.rows;
    counts.observations+=controls.length;
    for(const target of controls){
      counts[target.status]++;
      counts.longPress[target.longPress]++;
      if(target.identifier)direct.add(target.identifier);
      for(const id of target.ancestorIdentifiers||[])ancestors.add(id);
    }
  }
  counts.namedTypes=mounted.size;
  counts.uikitTypes=uikit.size;
  counts.directIdentifiers=direct.size;
  counts.ancestorIdentifiers=ancestors.size;
  const samples=screens[mode+'-dashboard']?.typography?.samples;
  if(samples?.length){
    // tab-art.js paints inactive wide tab labels at a lighter weight
    // than the original layout. Keep tab and heading advances separate.
    const headings=samples.filter(s=>s.title!=='Collections');
    counts.headings=headings.length;
    counts.sfHeadings=headings.filter(s=>s.css.includes('SF Pro')).length;
    counts.headingMaxError=Math.max(0,...headings.map(s=>s.layoutError));
    counts.headingMinGenericDifference=headings.length?
      Math.min(...headings.map(s=>Math.abs(Math.round((s.measured-s.generic)*1000))/1000)):null;
    counts.collectionsLabelError=samples.find(s=>s.title==='Collections')?.layoutError;
  }
  // Only join exact identifiers. This is a source-review aid. The
  // destination counts in source-swift.py still need a verified match.
  const sourceCandidates={};
  for(const {id,captures=[]} of source?.[mode]?.destinations||[]){
    const present=mounted.get(id);
    if(!present)continue;
    const front=present.filter(key=>!screens[key].unscoped&&screens[key].front?.includes(id));
    // A stale static report may refer to an earlier rendering of the
    // same ID. Compare the observed state as well as the reviewed route.
    const matched=front.filter(key=>captures.includes(key)&&
      source[mode].captures?.[key]?.state===screens[key].state);
    sourceCandidates[id]={mounted:present,front,matched};
  }
  counts.foregroundCandidates=Object.values(sourceCandidates).filter(s=>s.front.length).length;
  counts.matchedCandidates=Object.values(sourceCandidates).filter(s=>s.matched.length).length;
  report[mode]={counts,screens,mounted:Object.fromEntries(mounted),uikit:Object.fromEntries(uikit),sourceCandidates};
  console.log(mode,JSON.stringify(counts));
}
if(!Object.values(gestures).some(r=>r.counts.sessions)){
  console.error('No complete, connected sessions for the gesture review.');
  process.exitCode=1;
}else{
  mkdirSync(review,{recursive:true,mode:0o700});
  const file=resolve(review,'gestures.json');
  writeFileSync(file+'.next',JSON.stringify(gestures)+'\n',{mode:0o600});
  renameSync(file+'.next',file);
}
if(!gesturesOnly&&!Object.values(report).some(r=>r.counts.screens)){
  console.error('No matching completed samples. Run tcger.js with --controls first.');
  process.exitCode=1;
}else if(!gesturesOnly){
  const file=resolve(review,'controls.json');
  writeFileSync(file+'.next',JSON.stringify(report,null,2)+'\n',{mode:0o600});
  renameSync(file+'.next',file);
}
