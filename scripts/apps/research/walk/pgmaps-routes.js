// Opt-in, source-only model check. Import the app's real navigation reducer.
// No React runtime, browser, storage, location service or account is needed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';

const name=route=>!route?'base':route.kind==='record'?'record':route.kind==='field'?route.sheet:
  route.downloadId?'downloadInfo':route.favourite?'favourite':route.panel;

// The last panel is insufficient. Opening a detail from a table and opening
// it from search can produce different Back labels and different next steps.
function stack(route){
  const result=[];
  const seen=new Set();
  for(let current=route;current;current=current.previous){
    const key=name(current);
    assert(!seen.has(key),'Cycle in return path for '+key);
    seen.add(key);
    result.unshift(key);
  }
  return result;
}
const key=route=>stack(route).join('/')||'base';

export async function mapRoutes(root,names){
  const file=join(root,'navigation/routes.ts');
  const source=readFileSync(file,'utf8');
  const sourceHash=createHash('sha256').update(source).digest('hex');
  const producers=readFileSync(join(root,'navigation/useNavigation.ts'),'utf8');
  const producersHash=createHash('sha256').update(producers).digest('hex');
  const kinds=[...new Set([...producers.matchAll(/\bkind:\s*'([^']+)'/g)].map(m=>m[1]))].sort();
  assert.deepEqual(kinds,['back','dismiss','field','map','popPage','record','showDownload','showFavourite'],
    'Review the navigation event producers before regenerating this model');
  const panels=names(source,'Panel'),sheets=names(source,'FieldSheet');
  const {transition,pageHistory,pageContext,selectedTab,returnLabel}=await import(pathToFileURL(file));
  const targets=['base',...panels,...sheets,'record','downloadInfo','favourite'];
  assert.equal(new Set(targets).size,targets.length,'Route names need disambiguation');

  function actions(route){
    // This mirrors the event producers in navigation/useNavigation.ts. Only
    // the existence of the saved item, draft or download affects transition.
    const list=[
      ...panels.map(panel=>['panel.'+panel,{kind:'map',panel}]),
      ...sheets.map(sheet=>['sheet.'+sheet,{kind:'field',sheet}]),
      ['record',{kind:'record',target:{}}],
      ['openLinkedCatalogue',{kind:'map',panel:'results',previous:{kind:'map',panel:'maps'}}],
      ['showDownload',{kind:'showDownload',id:'example'}],
      ['showFavourite',{kind:'showFavourite',item:{}}],
    ];
    if(route)list.push(['dismiss',{kind:'dismiss',owner:route.kind}]);
    if(route?.kind==='map'){
      list.push(['back',{kind:'back',from:route}]);
      const pages=pageHistory(route,true)?.path||[];
      pages.forEach((_,depth)=>list.push(['popPage.'+depth,{kind:'popPage',from:route,depth}]));
    }
    return list;
  }

  const pending=[{route:null,path:[]}];
  const known=new Set(['base']);
  const nodes=[];
  const checks={back:0,staleBack:0,pop:0,stalePop:0,invalidPop:0,wrongSheet:0,wrongOwner:0,dismiss:0};
  let transitions=0,unchanged=0;
  // Breadth first search keeps a shortest sequence of reducer calls for
  // every distinct return stack. Transient IDs are intentionally collapsed.
  for(const {route,path} of pending){
    const id=key(route);
    const current=route?.kind==='map'?route:undefined;
    const context=pageContext(current);
    const projection=online=>{
      const history=pageHistory(current,online);
      return {history:history||null,mapTab:selectedTab(history,false),fieldTab:selectedTab(history,true)};
    };
    const edges={};
    for(const [label,event] of actions(route)){
      const next=transition(route,event);
      if(event.kind==='back'||event.kind==='popPage'){
        // A late native callback from an earlier visit must be ignored
        // even if its panel title and contents are identical.
        assert.equal(transition(route,{...event,from:{...route}}),route);
        if(event.kind==='back'){
          checks.staleBack++;
          assert.equal(next,route.previous??null);
          checks.back++;
        }else{
          checks.stalePop++;
          assert.notEqual(next,route);
          checks.pop++;
        }
      }
      if(event.kind==='dismiss'){
        assert.equal(next,null);
        checks.dismiss++;
      }
      const to=key(next);
      if(to===id){unchanged++;continue}
      edges[label]=to;
      transitions++;
      if(known.has(to))continue;
      known.add(to);
      pending.push({route:next,path:[...path,label]});
    }
    for(const owner of ['field','map','record'])if(owner!==route?.kind){
      assert.equal(transition(route,{kind:'dismiss',owner}),route);
      checks.wrongOwner++;
    }
    if(current){
      const boundary=pageHistory(current,true)?.path.length??0;
      for(const depth of [-1,0.5,boundary,boundary+1]){
        assert.equal(transition(current,{kind:'popPage',from:current,depth}),current);
        checks.invalidPop++;
      }
    }
    if(route?.kind==='field'){
      for(const sheet of sheets)if(sheet!==route.sheet){
        assert.equal(transition(route,{kind:'dismiss',owner:'field',sheet}),route);
        checks.wrongSheet++;
      }
    }
    nodes.push({
      id,path,top:name(route),back:current?name(current.previous):null,
      label:returnLabel(current)||null,
      context:{...context,favourite:!!context.favourite},
      local:projection(false),online:projection(true),edges
    });
  }
  const destinations=[...new Set(nodes.map(node=>node.top))].sort();
  assert.deepEqual(destinations,[...targets].sort());
  const returns=[];
  for(const node of nodes){
    if(!node.label)continue;
    if(!returns.some(r=>r.label===node.label&&r.top===node.top))
      returns.push({top:node.top,label:node.label,example:node.id});
  }
  const summary={
    stacks:nodes.length,destinations:destinations.length,transitions,unchanged,
    longestShortestPath:Math.max(...nodes.map(node=>node.path.length)),
    returnLabels:returns.length,checks
  };
  return {
    scope:'Navigation reducer only. A path shows accepted dispatches, including combinations that may have no visible control. Stacks are not screenshots. Record contents, item IDs and coordinates are collapsed. Page projections show both catalogue modes and both tab contexts.',
    input:'navigation/routes.ts',sourceHash,producers:'navigation/useNavigation.ts',producersHash,kinds,
    summary,destinations,returns,nodes
  };
}
