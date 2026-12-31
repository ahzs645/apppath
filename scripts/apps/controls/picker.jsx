import React,{useId,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {dismissOnEscape} from './escape.js';
import {beginEntrance,leave} from './motion.js';
import {growMenu,shrinkMenu} from './morph.js';

// The portal avoids the sheet's clipped, scrolling content area.
export function ChoiceMenu({choices,selected,pick,label,testID,disabled,caption}){
  const [open,setOpen]=useState(false);
  const anchor=useRef();
  const id=useId();
  const current=choices.findIndex(item=>item.value===selected);
  return <>
    <button ref={anchor} type="button" className="ap-picker" data-testid={testID}
      aria-haspopup="menu" aria-expanded={open} aria-label={label||undefined}
      aria-describedby={label?id+'-value':undefined} aria-controls={open?id:undefined}
      disabled={disabled} onClick={()=>setOpen(true)}
      onKeyDown={e=>{if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();setOpen(true)}}}>
      <span id={id+'-value'}>{caption}</span>
      <svg aria-hidden="true" width="11" height="17" viewBox="0 0 11 17">
        <path d="M1.5 6.3 5.5 2.3l4 4m-8 4.4 4 4 4-4" fill="none" stroke="currentColor"
          strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </button>
    {open&&<AnchoredMenu anchor={anchor} id={id} current={current} close={()=>setOpen(false)}
      label={label||String(caption)}>
      {choices.map((choice,i)=><button type="button" key={i}
        role="menuitemradio" aria-checked={i===current} disabled={choice.disabled}
        onClick={()=>{setOpen(false);pick?.(choice.value)}}>
        <svg aria-hidden="true" width="17" height="18" viewBox="0 0 17 18">
          {i===current&&<path d="m2.5 9.75 4.2 4.1L14.8 3.8" fill="none" stroke="currentColor"
            strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"/>}
        </svg>
        {choice.label}
      </button>)}
    </AnchoredMenu>}
  </>;
}

// A standard action menu has the same hit testing, glass and keyboard
// behavior as a picker. Only pickers expose mutually exclusive choices.
export function AnchoredMenu({anchor,id,label,current=0,close,children,actions=false,popover=false,floor=false}){
  const dialog=useRef(),menu=useRef();
  const touched=useRef(false);
  function preventOpeningClick(event){
    // A long press mounts a new top layer while the finger is down.
    // Chromium can target its compatibility click at the item or dismiss
    // button now under that finger. Only a fresh touch can select one.
    // Keep keyboard, accessibility and programmatic activation available.
    const e=event.nativeEvent;
    if(!touched.current&&e.detail>0&&
       (e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents)){
      event.preventDefault();
      event.stopPropagation();
    }
  }
  useLayoutEffect(()=>{
    const outer=dialog.current,panel=menu.current;
    const button=popover?anchor.current.querySelector('[role=button]')||anchor.current:anchor.current;
    const rows=panel.querySelectorAll('button,[role=button]');
    // A menu of a glass button takes the place of that glass, or of the capsule
    // that several buttons share.
    const glass=actions&&(button.closest('[data-bar-group]')||button.closest('[data-ios-material=regular][data-bar-item]'));
    function position(){
      const area=button.getBoundingClientRect();
      const edge=12;
      const page=getComputedStyle(document.documentElement);
      const top=(parseFloat(page.getPropertyValue('--ap-top'))||10)+6;
      const end=innerHeight-(parseFloat(page.getPropertyValue('--ap-bottom'))||12)-6;
      if(popover){
        if(floor){
          panel.style.removeProperty('--ap-floor-room');
          panel.style.removeProperty('max-height');
        }
        const middle=area.left+area.width/2;
        const below=end-area.bottom-13,above=area.top-top-13;
        const down=below>=panel.scrollHeight||below>=above;
        const room=Math.max(1,down?below:above);
        const height=Math.min(panel.scrollHeight,room);
        const y=down?area.bottom+13:area.top-height-13;
        const inset=floor ? 10 : edge;
        const x=Math.max(inset,Math.min(innerWidth-inset-panel.offsetWidth,middle-panel.offsetWidth/2));
        if(floor)panel.style.setProperty('--ap-floor-room',room+'px');
        panel.dataset.side=down?'bottom':'top';
        panel.style.setProperty('--ap-arrow',Math.max(28,Math.min(panel.offsetWidth-28,middle-x))+'px');
        Object.assign(panel.style,{left:x+'px',top:y+'px',maxHeight:room+'px',
          transformOrigin:(middle-x)+'px '+(down?'0%':'100%')});
        return;
      }
      const height=Math.min(panel.scrollHeight,end-top);
      if(glass){
        const {left,right,top:over,bottom:under}=glass.getBoundingClientRect();
        const x=left+right>innerWidth?right-panel.offsetWidth:left;
        const y=over+height<=end?over:Math.max(top,under-height);
        Object.assign(panel.style,{left:Math.max(edge,Math.min(innerWidth-edge-panel.offsetWidth,x))+'px',
          top:y+'px',maxHeight:(end-y)+'px'});
        return;
      }
      const below=end-area.bottom-6,above=area.top-top-6;
      const y=below>=height?area.bottom+6:above>=height?area.top-height-6:
        Math.min(end-height,Math.max(top,area.top-(current+.5)*44));
      const x=Math.min(innerWidth-edge-panel.offsetWidth,Math.max(edge,area.left));
      Object.assign(panel.style,{left:x+'px',top:y+'px',maxHeight:(end-top)+'px',
        transformOrigin:(area.left+area.width/2-x)+'px '+(area.top-y)+'px'});
    }
    const finishEntry=glass?undefined:beginEntrance(panel,'ap-choice-in');
    outer.showModal();
    position();
    const grown=glass&&growMenu(outer,panel,glass);
    const focus=popover?panel.querySelector('[aria-pressed=true]')||rows[0]:
      rows[current]&&!rows[current].disabled?rows[current]:panel.querySelector('button:enabled');
    focus?.focus({preventScroll:true});
    if(floor)focus?.scrollIntoView({block:'nearest'});
    if(!popover&&focus)panel.scrollTop=Math.max(0,focus.offsetTop-(panel.clientHeight-focus.offsetHeight)/2);
    window.addEventListener('resize',position);
    return ()=>{
      if(outer.open){if(glass)shrinkMenu(panel,glass,grown);else leave(outer,panel)}
      finishEntry?.();
      window.removeEventListener('resize',position);
      outer.close();
      if(button?.isConnected)button.focus({preventScroll:true});
    };
  },[anchor,current,popover,floor,actions]);
  function keys(e){
    if(e.key==='Escape'){dismissOnEscape(e);close();return}
    const rows=[...menu.current.querySelectorAll('button:enabled,[role=button]:not([aria-disabled=true])')];
    if(!rows.length)return;
    const i=rows.indexOf(document.activeElement);
    const target={ArrowUp:i-1,ArrowDown:i+1,Home:0,End:rows.length-1}[e.key];
    if(target!=null){
      e.preventDefault();
      rows[(target+rows.length)%rows.length].focus();
    }
  }
  return createPortal(
    <dialog ref={dialog} className="ap-choice-host" aria-label={label}
      onPointerDownCapture={()=>{touched.current=true}}
      onTouchStartCapture={()=>{touched.current=true}}
      onClickCapture={preventOpeningClick}
      onCancel={e=>{e.preventDefault();close()}} onKeyDown={keys}
      onClick={e=>{e.stopPropagation();if(e.target===dialog.current)close()}}>
      <button className="ap-picker-dismiss" aria-label="Dismiss sheet" type="button" tabIndex={-1}
        onClick={close}/>
      <div ref={menu} id={id} className={'ap-choice-list'+(actions?' ap-action-list':popover?' ap-popover':'')}
        role={popover?'group':'menu'}
        data-ios-material="regular" data-ios-surface={floor?'floor':undefined} aria-label={label}>
        {popover?<div className="ap-popover-content">{children}</div>:children}
      </div>
    </dialog>,document.body);
}
