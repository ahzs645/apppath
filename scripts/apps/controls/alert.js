import { beginEntrance, leave } from './motion.js';
// React Native Alert.alert is imperative and can be called outside React.
// Keep each request and its closures local to the phone that created it.
const queue=[];
let current;

export function presentAlert(title,message,actions,options){
  queue.push({title,message,options,buttons:actions?.length?[...actions]:[{text:'OK'}]});
  nextAlert();
}
function nextAlert(){
  if(current || !queue.length)return;
  const {title,message,buttons,options}=queue.shift();
  const dialog=current=document.createElement('dialog');
  dialog.className='ap-alert';
  dialog.dataset.iosMaterial='regular';
  if(options?.look)Object.assign(dialog.dataset,{look:options.look,iosSurface:'bare'});
  dialog.setAttribute('role','alertdialog');
  dialog.setAttribute('aria-modal','true');
  const addText=(name,value)=>{
    const el=document.createElement(name==='title'?'h2':'p');
    el.id='ap-alert-'+name;
    el.textContent=String(value);
    dialog.append(el);
    return el.id;
  };
  dialog.setAttribute('aria-labelledby',addText('title',title||message||'Alert'));
  if(title&&message)dialog.setAttribute('aria-describedby',addText('body',message));
  const actions=document.createElement('div');
  actions.className='ap-alert-actions';
  const cancel=buttons.find(b=>b.style==='cancel');
  const preferred=buttons.find(b=>b.isPreferred&&b.style!=='destructive')||
    (buttons.length===1?buttons[0]:buttons.length===2?buttons.find(b=>b!==cancel&&b.style!=='destructive'):null);
  const focus=cancel||preferred||buttons.find(b=>b.style!=='destructive');
  const returnTo=document.activeElement;
  const finishEntry=beginEntrance(dialog,'ap-alert-in');
  const close=button=>{
    if(dialog!==current)return;
    current=null;
    if(dialog.open)leave(dialog);
    finishEntry?.();
    if(dialog.open)dialog.close();
    dialog.remove();
    if(returnTo?.isConnected&&returnTo!==document.body&&!returnTo.matches('input,textarea'))returnTo.focus({preventScroll:true});
    try{
      if(button)button.onPress?.();
      else options?.onDismiss?.();
    }finally{
      queueMicrotask(nextAlert);
    }
  };
  const list=buttons.length===2&&cancel?[cancel,buttons.find(b=>b!==cancel)]:buttons;
  let initial;
  for(const button of list){
    const el=document.createElement('button');
    el.type='button';
    el.textContent=button.text||'OK';
    el.dataset.kind=button.style||'default';
    if(button===preferred)el.dataset.preferred='true';
    if(button===focus){el.autofocus=true;initial=el}
    el.onclick=()=>close(button);
    actions.append(el);
  }
  dialog.append(actions);
  dialog.addEventListener('cancel',event=>{
    event.preventDefault();
    if(cancel)close(cancel);
    else if(buttons.length===1&&preferred?.style!=='destructive'&&!preferred?.onPress)close(preferred);
    else if(options?.cancelable)close();
  });
  dialog.addEventListener('close',()=>close());
  document.body.append(dialog);
  if(!initial){dialog.tabIndex=-1;dialog.autofocus=true}
  dialog.showModal();
  // If either label would wrap, present the choices in a vertical list.
  // iOS keeps Cancel at the bottom in this presentation.
  const stack=buttons.length>2||options?.stacked||[...actions.children].some(b=>b.scrollWidth>b.clientWidth+1);
  if(stack){
    actions.dataset.stack='true';
    if(cancel)actions.append([...actions.children].find(b=>b.dataset.kind==='cancel'));
  }
  (initial||dialog).focus({preventScroll:true});
}
