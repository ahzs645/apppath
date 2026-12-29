// Keep the visibility rules identical when recording, reopening and verifying.
// This function is also passed to Playwright as a standalone page function.
export function pgState(){
  const sheet=Array.from(document.querySelectorAll('[data-detent]')).filter(e=>e.getClientRects().length).at(-1);
  const r=sheet?.getBoundingClientRect();
  const onScreen=node=>{
    const rect=node.getBoundingClientRect();
    if(!rect.width || !rect.height || rect.bottom<0 || rect.top>=innerHeight || rect.left>=innerWidth || rect.right<=0)return false;
    const x=(Math.max(0,rect.left)+Math.min(innerWidth,rect.right))/2;
    const y=(Math.max(0,rect.top)+Math.min(innerHeight,rect.bottom))/2;
    return node.contains(document.elementFromPoint(x,y));
  };
  // Some native hosts keep a live iframe inside a height-zero wrapper
  // on other tabs. Such frames are mounted but never painted. Check
  // ancestors for clipping even if touch events belong to a host view.
  const painted=node=>{
    const box=node.getBoundingClientRect();
    let top=Math.max(0,box.top),bottom=Math.min(innerHeight,box.bottom);
    let left=Math.max(0,box.left),right=Math.min(innerWidth,box.right);
    for(let owner=node;owner;owner=owner.parentElement){
      const style=getComputedStyle(owner),rect=owner.getBoundingClientRect();
      if(style.visibility==='hidden'||style.opacity==='0')return false;
      if(style.overflowX!=='visible'){
        left=Math.max(left,rect.left);right=Math.min(right,rect.right);
      }
      if(style.overflowY!=='visible'){
        top=Math.max(top,rect.top);bottom=Math.min(bottom,rect.bottom);
      }
    }
    return right>left&&bottom>top;
  };
  const widgets=[...document.querySelectorAll('[data-widget]')];
  // The sort order and the two measures have the same IDs before and
  // after a tap. Keep only these public app summaries. A chart can also
  // have two sliders with the same identifier on the same sheet.
  const values={};
  for(const label of ['Sort by Name','Horizontal measure','Vertical measure']){
    const node=Array.from(document.querySelectorAll('[aria-label="'+label+'"]')).filter(painted).at(-1);
    if(node)values[label]=(node.innerText||node.getAttribute('aria-valuetext')||'').trim();
  }
  for(const name of ['wars-year','apply-study']){
    const node=Array.from(document.querySelectorAll('[data-testid="'+name+'"]')).filter(painted).at(-1);
    if(node)values[name]=node.innerText.trim();
  }
  // Well filters reuse the same controls. A trailing checkmark denotes
  // selection, and a hidden points control means a points-only map.
  const well=id=>document.querySelector('[data-testid="bcer-'+id+'"]');
  const heat=well('heat');
  if(heat&&painted(heat)){
    const checked=node=>!!node?.querySelector('[data-symbol=checkmark]');
    const orientation=well('orientation')?.innerText.trim();
    const production=well('production')?.innerText.trim();
    if(checked(heat)||orientation!=='Orientation · All wells'||production!=='Production · All wells'){
      values.wells={orientation,production,heat:checked(heat),points:!checked(heat)||checked(well('points'))};
    }
  }
  if(document.querySelector('[data-testid="wars-year"]')){
    for(const node of document.querySelectorAll('input[data-testid="chart-timeline"]'))
      if(painted(node))values['chart-'+node.max]=node.value;
  }
  return {
    values,
    font:document.documentElement.dataset.appFont,
    viewport:[innerWidth,innerHeight],
    glass:document.querySelectorAll('[data-ios-sampled=true],.ap-frost:not([hidden])').length,
    labels:document.querySelectorAll('canvas[data-uikit=UILabel]').length,
    controls:Array.from(document.querySelectorAll('[data-testid]')).filter(onScreen).map(node=>node.dataset.testid).slice(0,70),
    active:Array.from(document.querySelectorAll('[aria-checked=true],[aria-selected=true],[aria-expanded=true],[aria-pressed=true]'))
      .filter(onScreen).map(node=>node.dataset.testid || node.ariaLabel || node.innerText.slice(0,36)).filter(Boolean).slice(0,24),
    sheet:sheet && [sheet.dataset.detent,...[r.x,r.y,r.width,r.height].map(Math.round)],
    fallback:Array.from(document.querySelectorAll('[data-icon=Circle][data-symbol]'),e=>e.dataset.symbol).filter(x=>!x.startsWith('circle')),
    widgets:widgets.map(e=>e.dataset.widget),
    visibleWidgets:widgets.filter(painted).map(e=>e.dataset.widget)
  };
}
