// node scripts/apps/research/walk/pgmaps-edges.js [--from table/detail] [--all] [--unmasked] [--json]
// Replay reducer events only. The shortest entry into a stack can require
// fixtures even when the final action is a harmless Back.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {names} from './pgmaps-inventory.js';
import {mapRoutes} from './pgmaps-routes.js';

const masks={
  'panel.maps':[], 'panel.search':[], 'panel.settings':[],
  'panel.results':['fixture'], 'panel.table':['fixture'], 'panel.matches':['fixture'],
  'panel.detail':['fixture'], 'panel.legend':['fixture'], 'panel.tool':['fixture'],
  'panel.saved':['personal'], showFavourite:['personal','fixture'],
  'panel.download':['transfer'], 'panel.downloads':['transfer'], showDownload:['transfer','fixture'],
  'sheet.add':['field','edit'], 'sheet.layers':['field'], 'sheet.measure':['field'],
  'sheet.packs':['field','transfer'], 'sheet.observations':['field','personal'],
  'sheet.library':['field','personal'], record:['edit','fixture'],
  openLinkedCatalogue:['external','fixture']
};
const returning=action=>action==='back'||action==='dismiss'?action:/^popPage\.\d+$/.test(action)?'popPage':null;
export function pathMasks(steps){
  return [...new Set(steps.flatMap(step=>returning(step)?[]:Object.hasOwn(masks,step)?masks[step]:['unreviewed']))];
}

// Recreate the producer calls with fresh objects. Back and popPage require
// the actual visit as their "from", even for a structurally identical route.
function event(step,route){
  const [kind,value]=step.split('.');
  switch(kind){
    case 'panel':return {kind:'map',panel:value};
    case 'sheet':return {kind:'field',sheet:value};
    case 'record':return {kind,target:{}};
    case 'openLinkedCatalogue':return {kind:'map',panel:'results',previous:{kind:'map',panel:'maps'}};
    case 'showFavourite':return {kind,item:{}};
    case 'showDownload':return {kind,id:'example'};
    case 'dismiss':return {kind,owner:route.kind};
    case 'popPage':return {kind,from:route,depth:Number(value)};
    case 'back':return {kind,from:route};
    default:throw Error('Unknown navigation action '+step);
  }
}

function stack(route){
  const parts=[];
  for(let r=route;r;r=r.previous){
    const name=r.favourite?'favourite':r.downloadId?'downloadInfo':r.panel??r.sheet??r.kind;
    assert(!parts.includes(name),'Cyclic return stack at '+name);
    parts.unshift(name);
  }
  return parts.join('/')||'base';
}

export function replayEdges(model,{transition,returnLabel}){
  const graph=new Map(model.nodes.map(n=>[n.id,n]));
  const shortest=new Set(),cases=[];
  const key=(from,action,to)=>JSON.stringify([from,action,to]);
  for(const node of graph.values()){
    let from='base';
    for(const action of node.path){
      const to=graph.get(from).edges[action];
      shortest.add(key(from,action,to));
      from=to;
    }
    assert.equal(from,node.id,'Broken entry to '+node.id);
  }
  const returns={back:0,popPage:0,dismiss:0};
  for(const {id:from,path:entry,edges,label} of graph.values()){
    for(const [action,to] of Object.entries(edges)){
      let route=null;
      for(const step of entry)route=transition(route,event(step,route));
      assert.equal(stack(route),from,'Wrong stack after '+entry.join(', '));
      const kind=returning(action);
      if(kind)returns[kind]++;
      const backLabel=kind==='back'?returnLabel(route)??null:null;
      if(kind==='back')assert.equal(backLabel,label,'Wrong Back label at '+from);
      const next=transition(route,event(action,route));
      assert.equal(stack(next),to,'Wrong destination for '+from+' '+action);
      assert(graph.has(to)&&to!==from);
      cases.push({entry,from,action,to,backLabel,onShortestPath:shortest.has(key(from,action,to)),
        masks:pathMasks([...entry,action])});
    }
  }
  assert.equal(cases.length,model.summary.transitions);
  const summary={stacks:graph.size,transitions:cases.length,shortest:shortest.size,
    additional:cases.length-shortest.size,returns};
  return {scope:'PGMaps navigation reducer only. No browser or device visits are measured.',
    sourceHash:model.sourceHash,producersHash:model.producersHash,summary,cases};
}

export async function checkEdges(root=process.env.PGMAPS_SOURCE||'.sources/mobile/pgmaps/apps/mobile/src'){
  const model=await mapRoutes(root,names);
  return replayEdges(model,await import(pathToFileURL(join(root,model.input))));
}

export function selectCases(cases,{from,all,unmasked}){
  if(from!==undefined&&!cases.some(row=>row.from===from))throw Error('Unknown PGMaps stack '+from);
  return cases.filter(row=>(from===undefined||row.from===from)&&(all||returning(row.action))&&
    (!unmasked||!row.masks.length));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const flag={type:'boolean'};
  const {values}=parseArgs({options:{from:{type:'string'},all:flag,unmasked:flag,json:flag}});
  const result=await checkEdges();
  result.cases=selectCases(result.cases,values);
  if(values.json)console.log(JSON.stringify(result));
  else{
    const {stacks,transitions,shortest,additional,returns}=result.summary;
    console.log(result.scope);
    console.log(stacks,'stacks ·',transitions,'transitions ·',shortest,'on shortest paths ·',additional,'additional');
    console.log(returns.back+returns.popPage+returns.dismiss,'returns ·',returns.back,'Back ·',
      returns.popPage,'page pops ·',returns.dismiss,'dismissals');
    const rows=values.from?result.cases:result.cases.slice(0,10);
    console.log('Showing',rows.length,'of',result.cases.length,'selected checks. Use --json for the full selection.');
    for(const {entry,from,action,to,backLabel,masks} of rows){
      const label=backLabel?action+' ('+backLabel+')':action;
      const target=masks.length?to+' ['+masks.join(', ')+']':to;
      console.log(['base',...entry].join(' → '),'|',from,'→',label,'→',target);
    }
  }
}
