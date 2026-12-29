// Map observed states, including backwards edges and no-op actions.
// Weighted UI state comparisons in iCrawler and DroidBot's distinction
// between changed and unchanged actions informed this trace. SwiftAnywhere
// uses a display list, so browser DOM queries alone cannot identify a screen.
// https://people.ece.ubc.ca/amesbah/resources/papers/wcre12.pdf
// https://github.com/honeynet/droidbot/blob/master/droidbot/utg.py
// https://github.com/Lxvi101/SwiftAnywhere/blob/main/Runtime/web/renderer.js
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const digest=object=>createHash('sha256').update(JSON.stringify(object)).digest('hex').slice(0,24);

// Skip the clock and blink position. Preserve the selected tab, menus,
// search values, enabled controls, keyboard, and position in a long list.
// Avoid treating operations underneath a presented sheet as tap candidates.
function observation(s){
  const [w,h]=s.device;
  const cutoff=s.front||0;
  const limit=h-s.keyboard;
  const text=s.texts.filter(([t,x,y,width,i])=>t&&x<w&&x+width>0&&y>0&&y<limit&&i>=cutoff);
  const icon=s.icons.filter(([,x,y,i])=>x>=0&&y>0&&x<w&&y<limit&&i>=cutoff);
  const bar=Math.max(66,s.sheetY||0);
  const titles=text.filter(([,x,y])=>x>=15&&y>=bar&&y<bar+99).map(([t])=>t);
  const signature={
    text:text.map(a=>a.slice(0,4)),icon:icon.map(a=>a.slice(0,3)),keyboard:s.keyboard,
    entry:s.active,decorations:s.decorations,modal:cutoff!==0,
  };
  return {key:digest(signature),titles,items:text.length,icons:icon.length,keyboard:s.keyboard,modal:cutoff!==0,
    candidates:[...new Set(icon.flatMap(([src])=>src.startsWith('symbol:')?[src.slice(7)]:[]))]};
}

export const signature=state=>observation(state).key;

export function tracker(record,stats){
  let pending,at;
  const nodes=record.nodes={},events=record.events=[],stops=record.stops=[];
  const observe=async(s,id)=>{
    const {key,...node}=observation(s||await stats());
    nodes[key]??={...node,captures:[]};
    if(id&&!nodes[key].captures.includes(id))nodes[key].captures.push(id);
    if(pending){
      events.push({from:at,to:key,action:pending,changed:at!==key});
      pending=null;
    }else if(at&&at!==key){
      events.push({from:at,to:key,action:{kind:'settle'},changed:true});
    }
    at=key;
    if(id)stops.push({id,state:key,after:events.length});
    return key;
  };
  const begin=async(action)=>{
    await observe();
    pending=action;
  };
  return {observe,begin};
}

// Collect only witnessed edges. Never infer a route by connecting captures
// across a page reload or after a failed/abandoned interaction.
export function graph(health){
  const output={};
  for(const [mode,data] of Object.entries(health)){
    const {states,edges,groups,routes}=output[mode]={states:{},edges:[],groups:{},routes:{}};
    for(const [group,run] of Object.entries(data.sessions)){
      if(!run.nodes||!run.events)continue;
      for(const [key,node] of Object.entries(run.nodes)){
        const saved=states[key]??={...node,captures:[]};
        for(const id of node.captures)if(!saved.captures.includes(id))saved.captures.push(id);
      }
      groups[group]={start:run.events[0]?.from||Object.keys(run.nodes)[0],ok:run.ok===true};
      // Keep the observed action prefix at each stop, not the shortest
      // graph path. Identical front sheets can have different owners and
      // side effects. A path through a later state can lose those semantics.
      for(const {id,state,after} of run.stops||[]){
        assert(!routes[id]&&states[state].captures.includes(id),'Bad stop '+id);
        routes[id]={group,state,actions:run.events.slice(0,after)
          .map(e=>e.action).filter(a=>a.kind!=='settle')};
      }
      for(const {from,to,action,changed} of run.events){
        assert(states[from]&&states[to],'Incomplete transition in '+group);
        edges.push({group,from,to,action,changed});
      }
    }
    output[mode].summary={observations:Object.keys(states).length,events:edges.length,
      unchanged:edges.filter(e=>!e.changed).length,settling:edges.filter(e=>e.action.kind==='settle').length,
      captures:Object.values(states).flatMap(s=>s.captures).length,routes:Object.keys(routes).length,
      shared:Object.values(states).filter(s=>s.captures.length>1).map(s=>s.captures)};
  }
  return output;
}

// Derive candidates from painted labels in the current navigation state.
// Limit discovery to destinations with a known, non-destructive return path.
// Scrolling is bounded, including when the host omits offscreen cells.
export async function reveal({stats,scroll,wait},label,{y=360,above=172,below=730,max=10}={}){
  const seen=new Set();
  const position=s=>digest(s.texts.filter(a=>a[4]>=(s.front||0)).map(a=>a.slice(0,3)));
  let s=await stats();
  for(let i=0;i<=max;i++){
    const matches=s.texts.filter(([t,,,,index])=>t===label&&index>=(s.front||0));
    const row=matches.find(([,x,py])=>x>0&&py>=above&&py<=below);
    if(row)return row;
    const target=matches.at(-1);
    const key=position(s);
    if(seen.has(key)||i===max)break;
    seen.add(key);
    const delta=target?target[2]-y:425;
    await scroll(Math.min(595,Math.max(-595,delta)));
    // Let the browser commit an asynchronous wheel even on a busy host.
    // A stationary list stops the search only after a bounded second look.
    let previous=key;
    for(let paints=0;paints<12;paints++){
      s=await stats();
      const current=position(s);
      if(previous===current&&current!==key)break;
      previous=current;
      if(!wait)break;
      await wait(125);
    }
  }
  throw Error('Could not reveal '+label);
}
