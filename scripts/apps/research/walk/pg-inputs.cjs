// Turn one uninterrupted PGMaps interaction into an offline capture link.
// The runner counts actual events separately from the shortest set of launch
// commands. In particular, the launch route omits earlier menu exploration.
const bounded=t=>typeof t==='string'&&t.trim()&&t.length<=96&&!/[\x00-\x1f]/.test(t);
const point=e=>Number.isFinite(e?.x)&&Number.isFinite(e?.y)&&e.x>=0&&e.y>=0&&e.x<402&&e.y<874;
const title=e=>e?.label||e?.option||(/^[^@#?!]/.test(e?.target||'')?e.target:undefined);

function pressed(a,event){
  if(!point(event)||!event.target)return;
  const hits=a.hits?.filter(h=>h.target===event.target);
  if(hits?.length!==1||!point(hits[0]))return;
  const [hit]=hits;
  if(hit.bounds){
    const [l,t,r,b]=hit.bounds;
    if(![l,t,r,b].every(Number.isFinite)||event.x<l||event.x>r||event.y<t||event.y>b)return;
  }else if(Math.abs(hit.y-event.y)>22||Math.abs(hit.x-event.x)>32)return;
  return hit;
}

function pickerSwitch(a,b,inputs,end){
  // Each menu is independently captured. Follow the keyboard walk, Escape
  // and the next opening click. The click belongs to the restored sheet,
  // so it must never become a marker on the menu that still covers it.
  const from=a.choice?.label,to=b.choice?.label;
  if(!bounded(from)||!bounded(to)||!a.choice.items?.length||!b.choice.items?.length)return;
  const last=inputs.at(-1),close=inputs.at(-2);
  if(last?.action!=='tap'||!point(last)||last.label!==to||
     end.at(-1)?.action!=='tap'||!last.target||end.at(-1)?.target!==last.target||
     close?.action!=='press'||close.key!=='Escape'||close.menu!==from)return;
  const keys=inputs.slice(0,-2);
  // pgmaps-choices checks focus for every enabled row, then checks both
  // ends, the preserved selection and the restored trigger after Escape.
  const count=a.choice.items.filter(item=>!item.disabled).length;
  if(!count||!a.choice.keyboard||!a.choice.restored||count!==a.choice.focusedRows||
      close.option!==a.choice.selected||keys.length!==count+3)return;
  const expected=[...Array(count).fill('ArrowDown'),'Home','ArrowUp','End'];
  if(keys.some((e,i)=>e.action!=='press'||e.key!==expected[i]))return;
  const steps=[...keys,close].map(e=>({kind:'key',name:e.key}));
  steps.push({kind:'tap',name:to,x:last.x,y:last.y});
  return {steps,label:'Close '+from+' and open '+to};
}

function mapSequence(a,b,events){
  if(!a?.screen?.url||a.screen.url!==b?.screen?.url||a.playback?.manual||b.playback?.manual||
     !Number.isSafeInteger(a.eventCount)||!Number.isSafeInteger(b.eventCount)||a.eventCount<0||
     b.eventCount<=a.eventCount||b.eventCount>events.length||b.eventCount-a.eventCount>40)return;
  const start=a.playback?.actions,end=b.playback?.actions;
  if(!Array.isArray(start)||!Array.isArray(end))return;
  const inputs=events.slice(a.eventCount,b.eventCount);
  if(inputs[0]?.action==='press')return pickerSwitch(a,b,inputs,end);
  if(end.length<=start.length||end.length-start.length>40||
     JSON.stringify(start)!==JSON.stringify(end.slice(0,start.length)))return;
  const commands=end.slice(start.length);
  let first;
  if(inputs[0]?.action==='tap'){
    first=pressed(a,inputs[0]);
    if(!first||commands[0].action!=='tap')return;
  }else if(inputs[0]?.action!=='fill')return;
  // Preserve the strict single-tap test even when processing batches.
  if(commands.length===1){
    if(first&&inputs.length===1&&first.target===commands[0].target)return first;
    return;
  }
  const steps=[];
  let n=0;
  for(const cmd of commands){
    if(cmd.action==='blur'){
      if(steps.at(-1)?.kind!=='input'||inputs[n-1]?.id===undefined||cmd.target!=='@'+inputs[n-1].id)return;
      steps.push({kind:'blur'});
      continue;
    }
    if(cmd.action==='center'){
      // A scroll instruction is not a tap. Only label an independently
      // recorded scroll when its destination can be named without CSS.
      if(!steps.length||!bounded(cmd.target)||!/^[a-zA-Z0-9@ ._?-]+$/.test(cmd.target))return;
      const name=cmd.target.replace(/^@answer-/,'').replace(/^[@?]/,'').replaceAll('-',' ');
      if(!name.trim())return;
      steps.push({kind:'center',name});
      continue;
    }
    const event=inputs[n++];
    if(!event||cmd.action!==event.action)return;
    if(cmd.action==='tap'){
      if(!cmd.target||event.target!==cmd.target||!point(event))return;
      const name=(n===1?first?.label:null)||title(event);
      if(!bounded(name))return;
      steps.push({kind:'tap',name,x:event.x,y:event.y});
    }else if(cmd.action==='expand'&&event.key==='End'){
      steps.push({kind:'key',name:'End on the sheet handle'});
    }else if(cmd.action==='fill'&&event.id&&cmd.target==='@'+event.id&&
             /^answer-[a-z0-9-]+$/.test(event.id)&&/^[A-Za-z0-9 .-]{1,24}$/.test(cmd.value)&&
             typeof cmd.value==='string'&&bounded(event.label)){
      steps.push({kind:'input',value:cmd.value,name:event.label});
    }else return;
  }
  if(n!==inputs.length||!steps.length||!['tap','input'].includes(steps[0].kind))return;
  return {steps,...(first?{x:first.x,y:first.y}:{})};
}
module.exports={mapSequence};
