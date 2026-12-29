// Independent cross-check against the app's own feature and Maestro index.
// This reads pinned, locally available Git objects. It never checks them
// out, launches Maestro, loads a live account, or executes source commands.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,existsSync,mkdirSync,renameSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {complete} from './tcger-inventory.js';

const root=resolve(process.env.TCGER_OUT||resolve(process.env.WALK_OUT||'dist/new/walk','tcger'));
const review=resolve(process.env.TCGER_DEBUG_DIR||resolve(root,'review'));
const repo=resolve(process.env.TCGER_PROJECT||'.sources/mobile/tcger');
const pin='33e53f52b67bf8fec9c873a4473b85427585f510';
const object=file=>{
  assert(/^mobile-parity\/(?:features\.json|maestro\/(?:flows|ios)\/[a-z-]+\.yaml)$/.test(file));
  return execFileSync('git',['-C',repo,'show',pin+':'+file],{encoding:'utf8',
    env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:'none'}});
};
const source=JSON.parse(object('mobile-parity/features.json'));
assert.equal(source.schemaVersion,3);
const checks=JSON.parse(readFileSync(resolve(root,'checks.json'),'utf8'));
const evidence=new Map();
const selectors={direct:new Map(),ancestor:new Map()};
const addSelector=(index,name,id)=>{
  if(!name)return;
  if(!index.has(name))index.set(name,new Set());
  index.get(name).add(id);
};
for(const [name,s] of Object.entries(checks.project.sessions)){
  if(!complete(s))continue;
  for(const [i,c] of s.captures.entries()){
    const {id,hash}=c,stop=s.stops[i];
    if(!/^project-[a-z0-9-]+$/.test(id)||id!==stop.id||
      !s.nodes?.[stop.state]?.captures?.includes(id))continue;
    const image=resolve(root,id+'.png');
    if(!existsSync(image)||createHash('sha256').update(readFileSync(image)).digest('hex')!==hash)continue;
    const prefix=s.events.slice(0,stop.after);
    evidence.set(id,{id,hash,session:name,state:stop.state,inputs:prefix.filter(e=>e.action.kind==='input')
      .map(e=>e.action.value),markers:c.expected});
    const file=resolve(review,'controls',id+'.json');
    if(!existsSync(file))continue;
    const data=JSON.parse(readFileSync(file,'utf8'));
    if(data.id!==id||data.hash!==hash||data.state!==stop.state||c.sheet&&!data.overlays)continue;
    for(const item of data.controls||[]){
      addSelector(selectors.direct,item.identifier,id);
      for(const name of item.ancestorIdentifiers||[])addSelector(selectors.ancestor,name,id);
    }
  }
}
// A feature can have several independent tests. A Settings image alone
// does not show that the user selected and restored a currency.
const probes={
  'home-dashboard':[['dashboard','Dashboard']],
  'collections-browse':[['collections','Search binders']],
  'collections-create':[['binder-created','Card Show',['Card Show']]],
  'cards-search':[['search','Search Cards']],
  'wishlists-browse':[['wishlists','Want List']],
  'wishlists-create':[['wishlist-created','Card Expo',['Card Expo']]],
  'settings-browse':[['settings','Customize Tab Bar']],
  'grading-workspace':[['grading-grade','Worth grading under',['50','100','1']]],
  'settings-currency':[['currency-cad','CAD',['canadian']],['currency-search-usd','United States Dollar',['canadian','usd']]],
  'collection-price-badges':[['binder-priced','Favorite'],['binder-priced-list','Condition: NM'],['binder-hidden','Favorite']],
  'search-market-prices':[],
};
const statuses={},flows=[],prerequisites={},serverOnly=[];
for(const f of source.features){
  const {ios}=f;
  statuses[ios.status]=(statuses[ios.status]||0)+1;
  for(const key of ios.requires||[])(prerequisites[key]??=[]).push(f.id);
  if(ios.modes?.length===1&&ios.modes[0]==='server')serverOnly.push(f.id);
  const paths=[...(f.flow?['mobile-parity/'+f.flow]:[]),
    ...(ios.tests||[]).filter(t=>t.runner==='maestro').map(t=>t.path)];
  for(const path of paths){
    const yaml=object(path);
    const id=yaml.match(/^\s*featureId:\s*"([^"]+)"/m)?.[1];
    assert.equal(id,f.id,'Reviewed flow points to a different feature');
    const key=path.split('/').at(-1).slice(0,-5);
    const required=probes[key]||[];
    const matched=[];
    for(const [screen,marker,inputs=[]] of required){
      const e=evidence.get('project-'+screen);
      if(!e||!e.markers.some(m=>m.startsWith(marker)))continue;
      if(!inputs.every((value,index)=>e.inputs[index]===value))continue;
      if(key==='settings-currency'&&checks.project.sessions[e.session]?.currencyRestored!=='USD')continue;
      matched.push({id:e.id,digest:e.hash,state:e.state,session:e.session});
    }
    const live=/\blive-network\b/.test(yaml);
    const status=live?'live-network-required':
      required.length&&matched.length===required.length?'browser-evidence':'unverified';
    flows.push({id,key,path,status,matched,
      nativeSelectors:[...new Set([...yaml.matchAll(/^\s*id:\s*"([^"]+)"/gm)].map(m=>m[1]))]});
  }
}
const summary={features:source.features.length,controls:source.controls.length,declaredIOS:statuses,
  serverOnly:serverOnly.length,authenticated:(prerequisites['authenticated-server']||[]).length,
  sharedFlows:flows.filter(f=>f.path.includes('/flows/')).length,
  iosFlows:flows.filter(f=>f.path.includes('/ios/')).length,
  withBrowserEvidence:flows.filter(f=>f.status==='browser-evidence').length};
// Matching test names elsewhere in the app is independent of reaching
// a flow's expected outcome. Do not use this inventory to claim a pass.
const requested=[...new Set(flows.flatMap(f=>f.nativeSelectors))].sort();
const selectorInventory=Object.fromEntries(requested.map(id=>[id,{
  direct:[...(selectors.direct.get(id)||[])],ancestor:[...(selectors.ancestor.get(id)||[])],
}]));
summary.requestedSelectors=requested.length;
summary.directSelectors=requested.filter(id=>selectors.direct.has(id)).length;
summary.ancestorSelectors=requested.filter(id=>selectors.ancestor.has(id)).length;
const report={pin,summary,flows,selectorInventory,serverOnly,prerequisites,
  scope:'The source lists product features, including services. Browser evidence concerns the recorded UI outcome only. Neither Maestro nor native iOS ran here.',
  partial:source.features.filter(f=>f.ios.status==='partial').map(f=>f.id)};
mkdirSync(review,{recursive:true,mode:0o700});
const output=resolve(review,'parity.json');
writeFileSync(output+'.next',JSON.stringify(report,null,2)+'\n',{mode:0o600});
renameSync(output+'.next',output);
console.log(JSON.stringify(summary));
for(const f of flows)console.log(f.key,f.status,...f.matched.map(m=>m.id));
