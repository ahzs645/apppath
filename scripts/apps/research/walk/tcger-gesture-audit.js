// Private evidence only. A path is a sequence of redacted action names,
// never device commands. paths[row.session].slice(0,row.step) is the
// observed prefix through this action. Use row.shortest to select one
// witnessed prefix per display transition. Keep all callers for replay.
import {createHash} from 'node:crypto';
import {complete} from './tcger-inventory.js';
import compiler from './compile-swift.cjs';

const pngHeader=Buffer.from('89504e470d0a1a0a','hex');
function verified(c,[w,h],image){
  return image?.length>=24&&image.length===c.bytes&&image.subarray(0,8).equals(pngHeader)&&
    image.readUInt32BE(16)===w&&image.readUInt32BE(20)===h&&
    createHash('sha256').update(image).digest('hex')===c.hash;
}

// Reject the whole path when a predecessor is absent or unsupported. A
// skipped input would invent a shorter prefix. Never log rejected values.
function connected(mode,session,s){
  if(!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(session)||!Array.isArray(s.events))return false;
  const states=[s.events[0]?.from||Object.keys(s.nodes)[0]];
  for(const {from,to,action,changed} of s.events){
    if(from!==states.at(-1)||!s.nodes[to]||changed!==(from!==to))return false;
    if(action?.kind!=='settle'){
      try{compiler.checkAction(mode,session,action)}catch{return false}
    }
    states.push(to);
  }
  return states.every(key=>/^[a-f0-9]{24}$/.test(key))&&s.stops.every(({id,state,after},i)=>
    Number.isInteger(after)&&states[after]===state&&s.nodes[state].captures?.includes(id)&&
    id===s.captures[i].id&&id===s.rows[i].id&&typeof id==='string'&&id.startsWith(mode+'-')&&
    /^(release|project)-[a-z0-9-]+$/.test(id));
}

// Only the runner's closeSheet gesture on an actual modal is classified
// as a dismissal attempt. A nested sheet can return to another modal.
function actionName(a,[w,h],modal){
  switch(a.kind){
    case 'tap': return a.hold?'hold':'tap';
    case 'input': return 'input';
    case 'key': return 'key:'+a.name;
    case 'scroll': return 'scroll:'+(a.dy>0?'down':a.dy<0?'up':'stationary');
    case 'drag': {
      if(modal&&a.x===Math.round(w/2)&&a.x2===a.x&&a.y===90&&a.y2===h-70)return 'dismiss';
      const dx=a.x2-a.x,dy=a.y2-a.y;
      if(!dx&&!dy)return 'swipe:stationary';
      return 'swipe:'+(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up');
    }
  }
}

export function gestureAudit(mode,{sessions,size},readImage){
  const valid=[],images=new Map(),paths={},steps=[],shortest=new Map();
  const counts={sessions:0,rejected:0,images:0,steps:0,distinct:0,changed:0,unchanged:0,
    kinds:{swipe:0,dismiss:0,input:0,key:0,scroll:0},
    results:{captured:0,previous:0,matching:0,traceOnly:0}};
  for(const [session,s] of Object.entries(sessions)){
    if(!complete(s))continue;
    if(!connected(mode,session,s)){
      counts.rejected++;
      continue;
    }
    valid.push([session,s]);
    for(const [i,stop] of s.stops.entries()){
      if(!verified(s.captures[i],size,readImage(stop.id)))continue;
      if(!images.has(stop.state))images.set(stop.state,[]);
      images.get(stop.state).push({session,id:stop.id,after:stop.after});
      counts.images++;
    }
  }
  counts.sessions=valid.length;
  // A PNG at exactly this stop is stronger than one from an earlier
  // visit or another route with an identical foreground signature.
  const imageAt=(session,state,after)=>{
    const matches=images.get(state)||[];
    const direct=matches.find(c=>c.session===session&&c.after===after);
    const prior=matches.findLast(c=>c.session===session&&c.after<after);
    const id=(direct||prior||matches[0])?.id;
    const via=direct?'captured':prior?'previous':id?'matching':'traceOnly';
    return {via,...(id?{id}:{})};
  };
  for(const [session,{events,nodes}] of valid){
    const path=[],visited=new Set();
    for(let i=0;i<events.length;i++){
      const {from,action}=events[i];
      if(action.kind==='settle')continue;
      visited.add(from);
      const name=actionName(action,size,nodes[from].modal);
      path.push(name);
      if(action.kind==='tap')continue;
      // Fold animation frames into the last observation before the next
      // input. Do not attribute a later screenshot to this step.
      let end=i+1;
      while(events[end]?.action.kind==='settle')end++;
      const to=events[end-1].to,changed=from!==to;
      const source=imageAt(session,from,i),result=imageAt(session,to,end);
      const row={session,step:path.length,action:name,from,to,changed,source,result};
      // Reaching an earlier input state is a return even if its only
      // screenshot belongs to a sibling session (often Dashboard).
      if(changed&&result.id&&visited.has(to))row.returnedTo=result.id;
      steps.push(row);
      counts.kinds[name.split(':')[0]]++;
      counts[changed?'changed':'unchanged']++;
      counts.results[result.via]++;
      const key=[from,name,to].join('/');
      const best=shortest.get(key);
      if(!best||row.step<best.step||
          (row.step===best.step&&result.via==='captured'&&best.result.via!=='captured'))
        shortest.set(key,row);
    }
    if(steps.at(-1)?.session===session)paths[session]=path.slice(0,steps.at(-1).step);
  }
  for(const row of shortest.values())row.shortest=true;
  counts.steps=steps.length;
  counts.distinct=shortest.size;
  return {counts,paths,steps};
}
