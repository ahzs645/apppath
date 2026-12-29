import React,{useLayoutEffect,useRef,useState} from 'react';

// Optional Linux host. The active label, geometry and image all come
// back from isim after the original Swift tab delegate has run.
export function SimulatorTabs({tabs,selectedTab,onSelectionChange}){
  const [state,setState]=useState(null);
  const [failed,setFailed]=useState(false);
  const [pending,setPending]=useState(false);
  const list=useRef(null);
  const active=useRef(true);
  const input=useRef({tabs,selectedTab,onSelectionChange});
  input.current={tabs,selectedTab,onSelectionChange};
  const channel=window.localMapTabs;
  async function show(id,notify=false){
    if(!id || !active.current)return;
    const requested=input.current.tabs.find(t=>t.id===id);
    if(!requested)return;
    setPending(true);
    try{
      const frame=await channel.select(requested.title,notify);
      if(!active.current)return;
      const actual=input.current.tabs.find(t=>t.title===frame.selection);
      if(!actual || frame.targets.length!==tabs.length || actual.id!==id)
        throw Error('Unexpected selection from Swift');
      setFailed(false);
      setState(frame);
      if(notify){
        input.current.onSelectionChange({nativeEvent:{tab:actual.id}});
      }else if(input.current.selectedTab!==id){
        return show(input.current.selectedTab);
      }
    }catch{
      if(active.current)setFailed(true);
    }finally{
      if(active.current)setPending(false);
    }
  }
  useLayoutEffect(()=>{
    active.current=true;
    return ()=>{active.current=false};
  },[]);
  useLayoutEffect(()=>{
    if(!pending && tabs.find(t=>t.title===state?.selection)?.id!==selectedTab)show(selectedTab);
  },[selectedTab]);
  if(failed)return <div className="pg-tab-host"><button type="button" className="device-status" onClick={()=>show(selectedTab)}>Reconnect tabs</button></div>;
  if(!state)return <div className="pg-tab-host"><span className="device-status" role="status">Starting the Swift tab bar…</span></div>;
  const first=state.targets[0],last=state.targets.at(-1);
  const x=first.x-4,y=first.y-4,w=last.x+last.w-x+4,h=first.h+8;
  function key(event,index){
    const count=tabs.length;
    const next={Home:0,End:count-1,ArrowRight:(index+1)%count,ArrowLeft:(index+count-1)%count}[event.key];
    if(next===undefined||pending)return;
    event.preventDefault();
    list.current.querySelectorAll('button')[next].focus();
    show(tabs[next].id,true);
  }
  return <div className="pg-tab-host">
    <div className="pg-tabs device-tabs" ref={list} role="tablist" aria-label="Map sections"
         aria-busy={pending} data-control="isim" data-observed={state.selection}
         data-testid="glass-tabs" data-frame={state.number} style={{width:w,height:h}}>
      <img className="device-crop" draggable={false} style={{left:-x,top:-y}} alt="" aria-hidden="true"
        src={'data:image/png;base64,'+state.frame}/>
      {state.targets.map((target,i)=>{
        const item=tabs.find(tab=>tab.title===target.label);
        if(!item)return null;
        const selected=item.id===selectedTab;
        return <button type="button" key={item.id} role="tab" aria-label={item.title} title={item.title}
          aria-selected={selected} tabIndex={selected?0:-1} aria-disabled={pending}
          data-testid={(selected?'current-':'tab-')+item.id}
          style={{left:target.x-x,top:target.y-y,width:target.w,height:target.h}}
          onKeyDown={e=>key(e,i)} onClick={()=>{if(!pending)show(item.id,true)}}/>;
      })}
    </div>
  </div>;
}
