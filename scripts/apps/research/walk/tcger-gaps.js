// Read the pin-specific navigation evidence. Never execute a discovered
// action. A missing capture is a review candidate, not a new page count.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {complete} from './tcger-inventory.js';

const describe=a=>a.kind==='tap'?
  (a.hold?'Hold ':'Tap ')+(a.label||a.icon||'at '+a.x+', '+a.y):a.kind;
const named=a=>a.kind==='tap'&&!!a.label;

export function intermediateStates(sessions,accept=complete){
  const recorded=Object.entries(sessions).filter(([,s])=>accept(s));
  const seen=new Set(recorded.flatMap(([,s])=>s.stops.map(x=>x.state)));
  const gaps=new Map();
  for(const [flow,s] of recorded){
    const events=s.events.filter(e=>e.action.kind!=='settle');
    for(let i=1;i<events.length;i++){
      const before=events[i-1],after=events[i];
      // The next input's origin is the measured state after animation,
      // even when its signature differs from the first paint.
      const key=after.from;
      const state=s.nodes[key];
      if(!state||key===before.from||seen.has(key))continue;
      const bothNamed=named(before.action)&&named(after.action);
      const path={flow,entered:describe(before.action),next:describe(after.action),bothNamed};
      const g=gaps.get(key)??{key,modal:state.modal,keyboard:!!state.keyboard,titles:state.titles,
        bothNamed:false,examples:[]};
      if(bothNamed)g.bothNamed=true;
      g.examples.push(path);
      gaps.set(key,g);
    }
  }
  const score=g=>4*Number(g.modal)+2*Number(g.bothNamed)+Number(!g.keyboard);
  const review=Array.from(gaps.values()).sort((a,b)=>score(b)-score(a)||a.key.localeCompare(b.key));
  const sheets=review.filter(g=>g.modal);
  return {sessions:recorded.length,captured:seen.size,intermediate:review.length,
    sheets:sheets.length,namedSheets:sheets.filter(g=>g.bothNamed).length,review};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const path=resolve(process.env.TCGER_OUT||resolve(process.env.WALK_OUT||'dist/new/walk','tcger'));
  const checks=JSON.parse(readFileSync(resolve(path,'checks.json'),'utf8'));
  const report=Object.fromEntries(Object.entries(checks).map(([build,s])=>[build,intermediateStates(s.sessions)]));
  if(process.argv.includes('--json'))console.log(JSON.stringify(report,null,2));
  else for(const [build,{sessions,captured,intermediate,sheets,namedSheets,review}] of Object.entries(report)){
    console.log(build,{sessions,captured,intermediate,sheets,namedSheets});
    for(const gap of review.filter(g=>g.modal&&g.bothNamed)){
      const {flow,entered,next}=gap.examples.find(e=>e.bothNamed);
      console.log('  ',flow,gap.key.slice(0,8),entered,'→',gap.titles.join(' / '),'→',next);
    }
  }
}
