// SwiftAnywhere 0.1 Toggle.swift draws a 63×28 track and a 37×24 knob.
// Read the knob position so a changing tint, a press or a previous frame
// cannot be mistaken for the requested value.
export function visibleSwitch(state,label){
  const rows=state.texts.filter(([text,x,y,w,i])=>text===label&&i>=state.front&&
    x>=0&&x+w<state.device[0]&&y>=130&&y<=state.device[1]-110);
  if(rows.length!==1)return;
  const [,x,y,w]=rows[0];
  const fills=state.decorations.map(a=>a[0]).filter(Array.isArray);
  const tracks=fills.filter(([left,top,width,height])=>
    width===63&&height===28&&left>=x+w&&Math.abs(top+14-y)<15);
  if(tracks.length!==1)return;
  const [left,top]=tracks[0];
  const knob=fills.find(([xx,yy,width,height])=>width===37&&height===24&&
    Math.abs(yy-(top+2))<.5&&xx>=left&&xx<left+26);
  if(!knob)return;
  const offset=knob[0]-left;
  if(Math.abs(offset-2)>.5&&Math.abs(offset-24)>.5)return;
  return {x:Math.round(left+31.5),y:Math.round(top+14),on:offset>13};
}

export async function setSwitch({stats,tap,wait},label,on){
  let switchRow;
  for(let i=0;i<10&&!switchRow;i++){
    if(i)await wait(150);
    switchRow=visibleSwitch(await stats(),label);
  }
  if(!switchRow)throw Error('Switch not visible: '+label);
  if(switchRow.on===on)throw Error('Unexpected initial switch state: '+label+' '+on);
  await tap(switchRow.x,switchRow.y,850);
  for(let i=0;i<15;i++){
    if(visibleSwitch(await stats(),label)?.on===on)return;
    await wait(140);
  }
  throw Error('Switch did not settle: '+label+' '+on);
}
