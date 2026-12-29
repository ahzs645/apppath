// Sent to the phone as a standalone page function. Keep the same target
// vocabulary as launch-map.js. A control may have more than one useful
// alias, but a target must resolve to exactly one rendered node.
export function visibleHits(){
  const controls='button,[role=button],[role=menuitem],[role=menuitemradio],[role=radio],[role=switch],[role=tab]';
  const blocked='[hidden],[aria-hidden=true],[aria-disabled=true],[disabled],[inert],a[href],.ap-picker-dismiss';
  const normalize=text=>text?.trim().replace(/\s+/g,' ');
  const aliases=new Map(),bounds=new Map();
  function register(token,node){
    if(!token||token.length>168||!node.getClientRects().length||node.closest('[hidden],[aria-hidden=true]'))return;
    // Reject ambiguous targets even when the launcher could fall back to
    // choosing the last identically named option in document order.
    aliases.set(token,aliases.has(token)?null:node);
  }
  for(const node of document.querySelectorAll('[data-testid],[aria-label]')){
    if(node.dataset.testid)register('@'+node.dataset.testid,node);
    if(node.ariaLabel)register('!'+node.ariaLabel,node);
    if(node.matches('button.ap-picker')){
      for(const attr of ['data-testid','aria-label']){
        if(node.getAttribute(attr))
          register('#button.ap-picker['+attr+'='+JSON.stringify(node.getAttribute(attr))+']',node);
      }
    }
  }
  for(const selector of [
    'dialog[open] [role=menuitemradio]:last-child',
    '[aria-haspopup=dialog][aria-label^="Publication types in "]',
    '[aria-haspopup=dialog][aria-label="Map information"]'
  ])for(const node of document.querySelectorAll(selector))register('#'+selector,node);
  const text=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  for(let node;node=text.nextNode();){
    if(!node.data.trim()||node.parentElement.closest('script,style,svg,noscript,canvas'))continue;
    const label=normalize(node.data);
    if(label.length<=84&&!/^[!?@#]/.test(label))register(label,node.parentElement);
  }
  function inspect(control){
    if(control.closest(blocked)||control.matches(':disabled'))return;
    if(!control.checkVisibility({opacityProperty:true,visibilityProperty:true}))return;
    const box=control.getBoundingClientRect();
    if(box.width<6||box.height<6)return;
    const x=Math.floor(box.left+box.width/2),y=Math.floor(box.top+box.height/2);
    if(x<0||y<0||x>=innerWidth||y>=innerHeight)return;
    // Clipped list rows, covered sheets and buttons obscured by a dialog
    // can all have nonzero boxes. Only the frontmost button can receive a tap.
    if(document.elementFromPoint(x,y)?.closest(controls)!==control)return;
    const name=normalize(control.ariaLabel||control.innerText?.split('\n')[0]||control.dataset.testid);
    const bounds=[Math.max(0,Math.floor(box.left)),Math.max(0,Math.floor(box.top)),
      Math.min(innerWidth,Math.ceil(box.right)),Math.min(innerHeight,Math.ceil(box.bottom))];
    return {x,y,bounds,...(name&&name.length<=48?{label:name}:{})};
  }
  const hits=[];
  for(const [target,node] of aliases){
    const control=node?.closest(controls);
    if(!control)continue;
    if(!bounds.has(control))bounds.set(control,inspect(control));
    const point=bounds.get(control);
    if(point)hits.push({target,...point});
  }
  return hits;
}

// A moving control is a poor target in a still image. Require both samples
// bracketing the actual screenshot to agree on geometry and identity.
export function stableHits(before,after){
  const found=new Map(after.map(hit=>[hit.target,hit]));
  return before.filter(hit=>{
    const other=found.get(hit.target);
    return other&&other.x===hit.x&&other.y===hit.y&&other.label===hit.label&&
      hit.bounds.every((v,i)=>v===other.bounds[i]);
  });
}
