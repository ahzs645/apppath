import React, {useLayoutEffect,useRef,useState} from 'react';

// The inline toolbar owns its leading item. A nested sheet starts a new
// stack and must never inherit the parent page's Back action.
export const BackAction=React.createContext(null);

export function PushedPage({onBack,underneath,children}){
  const node=useRef(null), slide=useRef(null), latest=useRef(onBack);
  const [dragging,setDragging]=useState(false);
  latest.current=onBack;
  useLayoutEffect(()=>{
    const refresh=()=>window.dispatchEvent(new Event('apppath-page'));
    refresh();
    return refresh;
  },[]);
  function down(e){
    if(!e.isPrimary || e.button!==0 || slide.current || !node.current)return;
    const width=node.current.getBoundingClientRect().width;
    if(!width)return;
    // WebKit may otherwise start a document selection and never deliver
    // the release to the pointer capture owner.
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    slide.current={id:e.pointerId,x:e.clientX,start:e.timeStamp,width};
  }
  function move(e){
    const drag=slide.current;
    if(e.pointerId!==drag?.id||drag.settling)return;
    const x=Math.max(0,Math.min(1,(e.clientX-drag.x)/drag.width));
    if(!drag.moving && x*drag.width<6)return;
    if(!drag.moving){
      drag.moving=true;
      setDragging(true);
    }
    drag.ratio=x;
    node.current.style.setProperty('--progress',String(x));
    window.dispatchEvent(new Event('apppath-page'));
  }
  async function finish(e,cancelled){
    const drag=slide.current;
    if(e.pointerId!==drag?.id||drag.settling)return;
    if(!drag.moving){slide.current=null;return;}
    drag.settling=true;
    const distance=drag.ratio*drag.width;
    const velocity=distance/Math.max(1,e.timeStamp-drag.start);
    const pop=!cancelled && (drag.ratio>=.45 || (drag.ratio>.13 && velocity>.65));
    const view=node.current;
    const front=view.querySelector('.pg-page-front');
    const before=getComputedStyle(front).transform;
    view.style.setProperty('--progress',pop?'1':'0');
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches && front.animate){
      const animation=front.animate([{transform:before},{transform:getComputedStyle(front).transform}],
        {duration:Math.max(80,230*Math.abs(Number(pop)-drag.ratio)),easing:'cubic-bezier(.2,.78,.2,1)'});
      await animation.finished.catch(()=>{});
    }
    if(!view.isConnected || slide.current!==drag)return;
    slide.current=null;
    setDragging(false);
    if(pop)latest.current();
    view.style.removeProperty('--progress');
    window.dispatchEvent(new Event('apppath-page'));
  }
  return <div ref={node} className="pg-page" data-ios-page="pushed" data-sliding={dragging}>
    {dragging && underneath && <div className="pg-page-under" aria-hidden="true" inert>
      <BackAction.Provider value={null}>{underneath}</BackAction.Provider>
    </div>}
    <div className="pg-page-front"><BackAction.Provider value={onBack}>{children}</BackAction.Provider></div>
    <div className="pg-page-edge" aria-hidden="true" onPointerDown={down} onPointerMove={move}
      onPointerUp={e=>finish(e,false)} onPointerCancel={e=>finish(e,true)}
      onLostPointerCapture={e=>finish(e,true)}/>
  </div>;
}
