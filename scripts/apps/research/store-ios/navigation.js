// SwiftAnywhere's default chrome targets iOS 27. A submitted iOS 26
// project uses larger edge margins and accent-coloured bar actions.
// Operate on the runtime's display list, leaving all text and values,
// modal state, editable fields and action dispatch with Swift.
export function releaseNavigation(list,device){
  let targets=[];
  if(!list?.ops || device.width!==440 || device.height!==956)return {list,targets};
  const width=device.width, source=list.ops,ops=source.slice();
  const accent='#0088ff';
  const isGlyph=op=>op?.op==='image'&&op.src?.startsWith('symbol:');
  const length=op=>op?.op==='text'?op.lines[0]?.w:op?.w;
  function button(op,center,dy=0){
    const x=center-length(op)/2;
    if(!isGlyph(op))return {...op,x,y:op.y+dy,paint:op.paint==='rgba(0,0,0,1)'?accent:op.paint};
    const large=op.src.includes('rectangle.stack')||op.src.includes('rectangle.and.text');
    const ratio=large?1.32:op.src.startsWith('symbol:plus@')?1.05:1.15;
    return {...op,src:op.src.replace('@regular@','@semibold@'),
      x:center-op.w*ratio/2,y:op.y+dy-(ratio-1)*op.h/2,w:op.w*ratio,h:op.h*ratio,tint:accent};
  }
  function plate(op,rect){
    return {...op,rect,g:{...op.g,ia:-18,ih:10,fill:[.53,0,.57,9],
      face:[.48,1.02,1.2,1,1,1,.64],kcb:-.08,
      shadow:{o:.22,r:16,fa:.3,ox:0,oy:5},ring:{...op.g.ring,o:.01}}};
  }
  // Earlier OS versions used a 20 point magnifier in a 44 point field.
  // Keep the active editor, insertion point and selection in Swift's
  // coordinate space. Only the inactive placeholder needs a tighter gap.
  function glassIcon(op,dx=0,dy=0){
    return {...op,x:op.x+dx,y:op.y+dy+1,w:20,h:20,tint:'#171719'};
  }
  function clip(op,left,top,right){
    const [x,y,w,h]=op.path.rect;
    return {...op,path:{rect:[x+left,y+top,w-left-right,h]}};
  }
  // Register hit adjustments only for a topmost navigation bar. Swift
  // paints a search drawer and closing restores after that bar. Any
  // subsequent sheet or menu must receive the unmodified pointer.
  function exposed(first){
    let j=first;
    if(source[j]?.op==='glass' && source[j].rect[1]===132 && source[j+1]?.src?.startsWith('symbol:magnifyingglass')){
      j+=2;
      if(source[j]?.op==='save' && source[j+1]?.op==='clip' && source[j+2]?.op==='text' && source[j+3]?.op==='restore')j+=4;
    }
    for(;j<source.length;j++)if(source[j].op!=='restore' && source[j].op!=='endLayer')return false;
    return true;
  }
  for (let i=0;i<ops.length;i++){
    const op=source[i];
    if(op.op==='text' && op.x===16 && op.y>106 && op.y<150 && op.font?.includes(' 34px ')){
      ops[i]={...op,x:20};
      continue;
    }
    const capsule=op.path?.capsule;
    if(op.op==='fill'&&capsule?.[0]===20 && capsule[2]===width-40 && capsule[3]===44 &&
      source[i+1]?.src?.startsWith('symbol:magnifyingglass')){
      ops[i]={...op,paint:'rgba(118,118,128,.12)'};
      ops[i+1]=glassIcon(source[i+1]);
      const placeholder=source[i+4];
      if(placeholder?.op==='text'&&placeholder.paint==='rgba(60,60,67,0.3)' && source[i+3]?.path?.rect){
        ops[i+3]=clip(source[i+3],-2.33,0,0);
        ops[i+4]={...placeholder,x:placeholder.x-2.33,paint:'rgba(60,60,67,.60)'};
      }
    }
    if(op.op==='fill' && capsule?.[3]>34 && capsule[3]<36 && source[i+2]?.op==='text'){
      const glyph=source[i+1],caption=source[i+2];
      const sort=glyph?.src?.startsWith('symbol:arrow.up.arrow.down@');
      if(sort || glyph?.src?.startsWith('symbol:plus@')){
        const [x,y,w]=capsule;
        // The compact plus capsule keeps its trailing text inset. Its
        // leading edge moves in with the icon. The sort menu grows right.
        const dx=sort?2:0;
        ops[i]={...op,path:{capsule:[x+(sort?0:4),y,w+(sort?2:-4),34.33]}};
        ops[i+1]=sort?{...glyph,x:glyph.x+1,y:glyph.y-.5}:{...glyph,x:glyph.x+4,y:glyph.y+1,w:18.33,h:18.33};
        ops[i+2]={...caption,x:caption.x+dx,y:caption.y-.33};
      }
    }
    if(op.op!=='glass'||op.rect[3]!==44)continue;
    const [x,y,w,h]=op.rect;
    // Large-title navigation can have buttons on either or both sides.
    if(y===62 && w===44 && (x===16||x===width-60)){
      const dx=x===16?4:-4;
      ops[i]=plate(op,[x+dx,y,w,h]);
      for(let j=i+1;j<=i+4;j++){
        const image=source[j];
        if(isGlyph(image)&&Math.abs(image.x+image.w/2-x-w/2)<1 && Math.abs(image.y+image.h/2-y-h/2)<1)
          ops[j]=button(image,x+dx+w/2);
      }
    }
    // If another surface covers the page, forget its old tap regions.
    if(y===78 && x===16)targets=[];
    const next=source[i+1];
    if(x===16 && y===78 && next?.op==='glass' && next.rect[1]===y &&
      source[i+2]?.op==='text' && isGlyph(source[i+3]) && source[i+4]?.op==='text' &&
      source[i+5]?.op==='text' && isGlyph(source[i+6])){
      const items=source.slice(i+3,i+7);
      const sizes=items.map((b,j)=>b.op==='text'?length(b)+36:j===0?42:38);
      const total=sizes.reduce((a,b)=>a+b,0), start=width-20-total;
      if(start<x+w+18)continue;
      const leading=source[i+2];
      ops[i]=plate(op,[20,y+4,w,h]);
      ops[i+1]=plate(next,[start,y+4,total,h]);
      ops[i+2]=button(leading,leading.x+length(leading)/2+4,4);
      const visible=exposed(i+7);
      const register=(left,span,item)=>{
        if(!visible)return;
        targets.push({x:left,y:y+4,w:span,h,tx:item.x+length(item)/2,ty:y+h/2});
      };
      register(20,w,leading);
      let pos=start;
      for(let j=0;j<items.length;j++){
        ops[i+3+j]=button(items[j],pos+sizes[j]/2+(j===items.length-1?1:0),4);
        register(pos,sizes[j],items[j]);
        pos+=sizes[j];
      }
    }else if(x===16 && y===78){
      // Secondary sheets, selection, edit mode and the binder page viewer
      // share the same margins. Preserve disabled and destructive colours.
      const pair=next?.op==='glass' && next.rect[1]===y && next.rect[0]+next.rect[2]>=width-16.1;
      const leftIndex=i+(pair?2:1);
      const a=source[leftIndex],b=source[leftIndex+1];
      if(a?.op==='text' && a.x<x+w && (!pair || b?.op==='text' && b.x>next.rect[0])){
        ops[i]=plate(op,[20,y+4,w,h]);
        ops[leftIndex]=button(a,a.x+length(a)/2+4,4);
        if(pair){
          const right=next.rect;
          ops[i+1]=plate(next,[right[0]-4,y+4,right[2],h]);
          ops[leftIndex+1]=button(b,b.x+length(b)/2-4,4);
        }
        const titleIndex=leftIndex+(pair?2:1);
        const title=source[titleIndex];
        if(title?.op==='text' && Math.abs(title.x+length(title)/2-width/2)<1)
          ops[titleIndex]={...title,y:title.y+4};
      }
    }
    if(x===16 && y===132 && w===width-32 && next?.src?.startsWith('symbol:magnifyingglass')){
      ops[i]=plate(op,[20,y+5,width-40,h]);
      ops[i+1]=glassIcon(next,4,5);
      for(let j=i+2;j<i+8;j++){
        const part=source[j];
        if(!part||part.op==='restore')break;
        if(part.op==='clip' && part.path?.rect){
          ops[j]=clip(part,2,5,4);
        }
        if(part.op==='text')ops[j]={...part,x:part.x+2.25,y:part.y+5,
          paint:['rgba(143,143,148,1)','rgba(60,60,67,0.6)'].includes(part.paint)?'rgba(0,0,0,.56)':part.paint};
      }
    }
  }
  return {list:{...list,ops},targets};
}
