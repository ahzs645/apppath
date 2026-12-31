import React,{useRef,useState} from 'react';
import {Text} from 'react-native-web';
import {trackStretch} from './motion.js';

// Track the pointer on the original control at any phone zoom. Let
// vertical gestures scroll. Cancelling a drag leaves app data alone.
function useScrub(selected,count,commit,disabled){
  const drag=useRef(null);
  const skip=useRef(false);
  const [preview,setPreview]=useState(null);
  const pressed=event=>{
    if(disabled||!event.isPrimary||event.button!==0||drag.current)return;
    const el=event.currentTarget;
    const target=event.target.closest('button');
    if(!target||!el.contains(target))return;
    const {x,width}=el.getBoundingClientRect();
    if(!width)return;
    skip.current=false;
    target.setPointerCapture(event.pointerId);
    drag.current={id:event.pointerId,x,width,from:event.clientX,start:selected};
    setPreview(selected);
  };
  const move=event=>{
    const d=drag.current;
    if(!d||d.id!==event.pointerId||(!d.active&&Math.abs(event.clientX-d.from)<5))return;
    d.active=true;
    d.index=Math.max(0,Math.min(count-1,Math.floor((event.clientX-d.x)/d.width*count)));
    setPreview(d.index);
  };
  const finish=(event,cancel)=>{
    const d=drag.current;
    if(!d||d.id!==event.pointerId)return;
    drag.current=null;
    setPreview(null);
    if(!d.active)return;
    skip.current=true;
    if(!cancel&&!disabled&&selected===d.start&&d.index!==selected)commit(d.index);
  };
  const click=(event,index)=>{
    if(event.detail&&skip.current){
      skip.current=false;
      event.preventDefault();
      return;
    }
    if(!disabled&&index!==selected)commit(index);
  };
  return {active:preview??selected,held:preview!==null,click,events:{
    onPointerDown:pressed,onPointerMove:move,onPointerUp:event=>finish(event,false),
    onPointerCancel:event=>finish(event,true),onLostPointerCapture:event=>finish(event,true)
  }};
}
function Lens({held,node}){
  return <span ref={node} aria-hidden="true" className="pg-form-thumb" data-ios-material="lens" data-held={held}/>;
}
export function Toggle({label,accessibilityLabel,accessibilityHint,testID,value,onValueChange,disabled,ink,track,thumb}){
  const commit=index=>onValueChange?.(!!index);
  const {active,held,click,events}=useScrub(Number(!!value),2,commit,disabled);
  const control=<button type="button" role="switch" className="pg-toggle" data-on={!!active} data-testid={testID}
    aria-checked={!!value} aria-label={accessibilityLabel||label} aria-description={accessibilityHint} disabled={disabled}
    style={{...(track&&active&&{background:track}),...(thumb&&{'--control-thumb':thumb})}}
    {...events} onClick={event=>click(event,Number(!value))}
    onKeyDown={event=>{
      if(['ArrowLeft','ArrowRight'].includes(event.key)){
        event.preventDefault();
        const on=event.key==='ArrowRight';
        if(on!==value)commit(Number(on));
      }
    }}>
    <Lens held={held}/>
  </button>;
  if(!label)return control;
  return <div className="pg-toggle-row">
    <Text style={{fontSize:17,flex:1,color:ink}}>{label}</Text>
    {control}
  </div>;
}
export function Segments({choices,selected,pick,label,disabled,testID,ink}){
  const index=choices.findIndex(item=>item.value===selected);
  const commit=position=>pick?.(choices[position].value);
  const {active,held,click,events}=useScrub(index,choices.length,commit,disabled);
  if(!choices.length)return null;
  const keyDown=(event,i)=>{
    const next={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:choices.length-1}[event.key];
    if(next==null)return;
    event.preventDefault();
    const position=Math.max(0,Math.min(choices.length-1,next));
    const buttons=event.currentTarget.parentElement.querySelectorAll('button');
    buttons[position]?.focus({preventScroll:true});
    if(position!==index)commit(position);
  };
  return <div role="group" aria-label={label} className="pg-segments"
    data-testid={testID} aria-disabled={!!disabled}
    style={{'--segments':choices.length,'--position':active}} {...events}>
    {active>=0 && <Lens held={held}/>}
    {choices.map((item,i)=><button type="button" key={item.value} aria-pressed={index===i} data-active={i===active}
      onClick={event=>click(event,i)} onKeyDown={event=>keyDown(event,i)}
      disabled={disabled}>
      {typeof item.label==='string'||typeof item.label==='number'?<Text numberOfLines={1}
        style={{fontSize:13,fontWeight:i===active?'600':'500',color:ink,flexShrink:1,textAlign:'center'}}>{item.label}</Text>:item.label}
    </button>)}
  </div>;
}
export function Range({min,max,step,value,label,onValueChange,testID,disabled}){
  const [held,setHeld]=useState(false);
  const lens=useRef(null),stretch=useRef(null);
  const release=()=>{setHeld(false);stretch.current?.reset()};
  const fraction=max>min?Math.max(0,Math.min(1,(value-min)/(max-min))):0;
  return <div className="pg-range" aria-disabled={!!disabled} style={{'--fraction':fraction}}>
    <div className="pg-range-track" aria-hidden="true"/>
    <Lens held={held} node={lens}/>
    <input type="range" min={min} max={max} step={step} value={value}
      data-testid={testID} aria-label={label} disabled={disabled}
      onChange={event=>onValueChange?.(event.target.valueAsNumber)}
      onPointerDown={()=>setHeld(true)} onPointerUp={release}
      onPointerMove={event=>{
        if(held)(stretch.current??=trackStretch(lens.current)).move(event.clientX,event.timeStamp);
      }}
      onLostPointerCapture={release} onPointerCancel={release}
      onBlur={release} onKeyDown={()=>setHeld(true)} onKeyUp={()=>setHeld(false)}/>
  </div>;
}
