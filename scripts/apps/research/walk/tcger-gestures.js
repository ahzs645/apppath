// Send the same touch sequence as the example launcher. A browser may
// spend over 500 ms painting the pressed card before Playwright can send a
// second mouse event. Start moving in the same turn as pointerdown. An
// intentional 750 ms hold still follows the separate tap-and-hold path.
// Keep this self-contained for Playwright's frame.evaluate.
export async function dragTouch({x,y,x2,y2},host=globalThis.__scHost){
  const {canvas,device}=host,rect=canvas.getBoundingClientRect();
  const Event=canvas.ownerDocument.defaultView.PointerEvent;
  const emit=(phase,d)=>canvas.dispatchEvent(new Event('pointer'+phase,{
    pointerId:811,pointerType:'touch',isPrimary:true,button:0,
    buttons:phase==='down'||phase==='move'?1:0,bubbles:true,cancelable:true,
    clientX:rect.left+rect.width*(x+d*(x2-x))/device.width,
    clientY:rect.top+rect.height*(y+d*(y2-y))/device.height,
  }));
  emit('down',0);
  try{
    emit('move',.16);
    for(const d of [.44,.72,1]){
      await new Promise(resolve=>setTimeout(resolve,18));
      emit('move',d);
    }
    emit('up',1);
  }catch(error){
    emit('cancel',1);
    throw error;
  }
}
