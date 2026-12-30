import React, {forwardRef, useImperativeHandle, useLayoutEffect, useRef} from 'react';
import {Animated, ScrollView} from 'react-native-web';
import { withHorizontalMomentum } from './scroll-momentum.jsx';

const Scroll=withHorizontalMomentum(ScrollView);
export const AppAnimatedScrollView=withHorizontalMomentum(Animated.ScrollView);

// React Native Web scrolls the content but does not send UIKit drag
// boundaries or horizontal rubber-band offsets. Provide the missing events
// only for vertical readers which explicitly request horizontal bounce.
// Chapter selection and the gesture threshold remain in the source app.
const ReaderScroll=forwardRef(function ReaderScroll(
  {onScrollBeginDrag,onScrollEndDrag,style,...props},ref
){
  const node=useRef(null);
  const handlers=useRef({});
  handlers.current={onScrollBeginDrag,onScrollEndDrag};
  useImperativeHandle(ref,()=>node.current);

  // RN Web reports changes in size via ResizeObserver, but a late image
  // can shift every following section without resizing any of them. Deliver
  // the missing position changes too, using the same parent-relative
  // coordinates as the native layout events. Otherwise the stored anchors
  // point into text from the previous chapter.
  const children=useRef([]);
  children.current=React.Children.toArray(props.children);
  useLayoutEffect(()=>{
    const inner=node.current?.getInnerViewNode?.();
    if (!inner) return;
    const positions=new WeakMap();
    const observer=new ResizeObserver(()=>{
      const items=children.current;
      if(inner.children.length!==items.length)return;
      const updates=[];
      for(const [i,element] of Array.from(inner.children).entries()){
        const item=items[i]?.props;
        if(!item?.onLayout || (item.testID && item.testID!==element.dataset.testid))continue;
        const x=element.offsetLeft, y=element.offsetTop;
        const before=positions.get(element);
        positions.set(element,{x,y});
        if(!before || (before.x===x && before.y===y))continue;
        const {left,top}=element.getBoundingClientRect();
        const layout={x,y,left,top,width:element.offsetWidth,height:element.offsetHeight};
        updates.push(()=>item.onLayout({nativeEvent:{layout,target:element},timeStamp:Date.now()}));
      }
      for(const update of updates)update();
    });
    const observe=()=>{
      observer.disconnect();
      observer.observe(inner);
      for(const child of inner.children)observer.observe(child);
    };
    observe();
    const structure=new MutationObserver(observe);
    structure.observe(inner,{childList:true});
    return ()=>{observer.disconnect();structure.disconnect()};
  },[]);
  useLayoutEffect(()=>{
    const el=node.current?.getScrollableNode?.() || node.current;
    if (!el?.addEventListener) return;
    let active=null;
    const makeEvent=(x=0,y=el.scrollTop)=>({
      nativeEvent:{
        contentOffset:{x,y},
        layoutMeasurement:{width:el.clientWidth,height:el.clientHeight},
        contentSize:{width:el.scrollWidth,height:el.scrollHeight}
      }
    });
    const begin=()=>handlers.current.onScrollBeginDrag?.(makeEvent());
    function down(e){
      if(!e.isPrimary || e.button!==0)return;
      // A horizontally scrolling gallery owns touches on its slides.
      for(let child=e.target;child && child!==el;child=child.parentElement){
        if(child.scrollWidth>child.clientWidth+1 && /auto|scroll/.test(getComputedStyle(child).overflowX))return;
      }
      active={id:e.pointerId,x:e.clientX,y:e.clientY,scroll:el.scrollTop};
    }
    function move(e){
      if(active?.id!==e.pointerId || active.dragging)return;
      const dx=Math.abs(e.clientX-active.x),dy=Math.abs(e.clientY-active.y);
      if(Math.max(dx,dy)<6)return;
      active.dragging=true;
      begin();
      if(dx>dy)el.setPointerCapture(e.pointerId);
    }
    function up(e){
      if(active?.id!==e.pointerId)return;
      const start=active;
      active=null;
      if(!start.dragging)return;
      const dx=start.x-e.clientX,dy=start.y-e.clientY;
      const across=Math.abs(dx)>Math.abs(dy);
      handlers.current.onScrollEndDrag?.(makeEvent(across?dx:0,across?start.scroll+dy:el.scrollTop));
    }
    function cancel(e){
      if(active?.id!==e.pointerId)return;
      // The browser takes ownership of native vertical scrolling here.
      if(!active.dragging)begin();
      active=null;
    }
    const wheel=e=>{if(e.deltaY)begin()};
    const key=e=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key))begin()};
    const listeners={pointerdown:down,pointermove:move,pointerup:up,pointercancel:cancel,wheel,keydown:key};
    for(const [name,fn] of Object.entries(listeners))el.addEventListener(name,fn,{passive:true});
    return ()=>{for(const [name,fn] of Object.entries(listeners))el.removeEventListener(name,fn);};
  },[]);
  return <ScrollView {...props} ref={node} style={[style,{touchAction:'pan-y pinch-zoom'}]} />;
});

export const AppScrollView=forwardRef(function AppScrollView(props,ref){
  const reader=props.alwaysBounceHorizontal && props.directionalLockEnabled && !props.horizontal;
  const Component=reader?ReaderScroll:Scroll;
  const dataSet = {
    ...props.dataSet,
    ...(props.showsHorizontalScrollIndicator === false && {apHideHorizontal:'true'}),
    ...(props.showsVerticalScrollIndicator === false && {apHideVertical:'true'}),
  };
  return <Component {...props} dataSet={dataSet} ref={ref} />;
});
