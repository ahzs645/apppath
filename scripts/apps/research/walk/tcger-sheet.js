// Full-height sheets and shorter, inset sheets emitted by SwiftAnywhere.
// A clip at [0, y, width, height-y] can belong to a sheet translated fully below
// the device, even when its children include the expected label. Inspect the
// transformed rectangle and alpha. Stacked sheets still require image review.
// Execute in the app frame or check a saved renderer list in Node.
export function sheetFrame(snapshot) {
  let ops,width,height;
  if(snapshot)({ops,width,height}=snapshot);
  else{
    const host=window.__scHost;
    ops=host.renderer?._backdropList?.ops||host.list?.ops||[];
    ({width,height}=host.device);
  }
  const clips=[], stack=[];
  let matrix=[1,0,0,1,0,0], alpha=1, box=[0,0,width,height], sheet;
  const point=(x,y)=>{
    const [a,b,c,d,e,f]=matrix;
    return [a*x+c*y+e,b*x+d*y+f];
  };
  // SwiftAnywhere Navigation/Presentation.swift draws alerts and centered
  // confirmation dialogs *after* restoring the underlying sheet clip.
  // The shadow pass draws the same shape before the backdrop and its rim.
  // A generic rounded, blurred panel is insufficient to claim a dialog.
  const isDialog=(op,index)=>{
    if(op.op!=='backdrop'||!op.path?.rect||!stack.length)return false;
    const [x,y,w,h]=op.path.rect;
    if(Math.abs(2*x+w-width)>1||y<=0||h<48||
      !(op.path.r===27&&w===240||op.path.r===35&&w===Math.min(320,width-82)))return false;
    const same=(item,kind)=>item?.op===kind&&Math.abs(item.path?.r-op.path.r)<1&&
      item.path.rect?.every((v,k)=>Math.abs(v-op.path.rect[k])<1);
    return ops[index-1]?.op==='restore'&&same(ops[index-2],'fill')&&same(ops[index+1],'stroke');
  };
  // Rescan presents a full-screen camera above the binder pages sheet.
  // Its camera clip is restored before the instructions and buttons are
  // drawn. The enclosing save and opaque fill own the whole presentation.
  const isCameraCover=(op,index)=>{
    const entire=r=>r?.[0]===0&&r[1]===0&&r[2]===width&&r[3]===height;
    if(sheet||!clips.length||op.op!=='fill'||!entire(op.path?.rect)||
       !/^rgba\(\s*\d+,\s*\d+,\s*\d+,\s*1\)$/.test(op.paint)||ops[index-1]?.op!=='save')return false;
    let next=index+1;
    while(ops[next]?.op==='save')next++;
    return ops[next]?.op==='clip'&&entire(ops[next].path?.rect)&&
      ops[next+1]?.op==='image'&&ops[next+1].src?.startsWith('surface:sc-camera-');
  };
  for(let index=0;index<ops.length;index++){
    const op=ops[index];
    if(op.op==='save'||op.op==='layer'){
      stack.push([matrix,alpha,box,sheet]);
      if(op.op==='layer')alpha*=op.a??1;
    }else if(op.op==='restore'||op.op==='endLayer'){
      if(stack.length)[matrix,alpha,box,sheet]=stack.pop();
    }else if(op.op==='transform'&&op.m){
      const [a,b,c,d,e,f]=matrix, [s,t,u,v,x,y]=op.m;
      matrix=[a*s+c*t,b*s+d*t,a*u+c*v,b*u+d*v,a*x+c*y+e,b*x+d*y+f];
    }else if(op.op==='alpha'){
      alpha*=op.a??1;
    }else if(op.op==='clip'&&op.path?.rect&&!op.evenOdd||isDialog(op,index)||isCameraCover(op,index)){
      const [x,y,w,h]=op.path.rect;
      const corners=[point(x,y),point(x+w,y),point(x,y+h),point(x+w,y+h)];
      const xs=corners.map(p=>p[0]), ys=corners.map(p=>p[1]);
      const rect=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
      box=[Math.max(box[0],rect[0]),Math.max(box[1],rect[1]),Math.min(box[2],rect[2]),Math.min(box[3],rect[3])];
      if(op.op==='backdrop'||op.op==='fill'||op.path.r&&(x===0||x===8)&&y>34&&w===width-2*x&&Math.abs(y+h+x-height)<1){
        const visible=alpha>0&&box[2]>box[0]&&box[3]>box[1];
        const settled=visible&&[x,y,x+w,y+h].every((value,k)=>Math.abs(rect[k]-value)<1&&
          (op.op!=='fill'||Math.abs(box[k]-value)<1));
        sheet={index,rect,visible,settled,labels:[]};
        clips.push(sheet);
      }else if(!sheet&&clips.at(-1)?.settled&&op.path.r&&w<width&&h>=32){
        // MenuPopupNode paints above the sheet as a sibling after both
        // restores. Its rounded backdrop and row clip use the same rect.
        // Do not accept arbitrary labels on an old parent or hidden popup.
        const platter=ops.slice(Math.max(0,index-6),index).find(item=>
          item.op==='backdrop'&&item.path?.r===op.path.r&&
          item.path.rect?.every((n,i)=>n===op.path.rect[i]));
        if(platter&&alpha>0&&[x,y,x+w,y+h].every((n,i)=>Math.abs(n-rect[i])<1))
          sheet=clips.at(-1);
      }
    }else if(sheet&&op.op==='text'&&alpha>0){
      for(const line of op.lines){
        const [x,y]=point(op.x+line.x,op.y+line.y);
        if(x<box[2]&&x+line.w>box[0]&&y>box[1]&&y<box[3])sheet.labels.push(line.s);
      }
    }
  }
  const top=clips.at(-1);
  if(!top)return null;
  return {index:top.index,visible:top.visible,settled:top.settled,
    rect:top.rect.map(Math.round),labels:top.labels.length,text:top.labels};
}
