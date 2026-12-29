import * as typography from './typography.js';
import { installMaterials } from './material.js';
import { swiftTabs, tabBar } from './tabbar.js';
import { attachKeyboard } from './keyboard.js';

export { tabBar };
window.AppPathFont = typography;

function statusBar(time,listing=false) {
  const status = document.createElement('div');
  status.className='ap-status';
  status.setAttribute('aria-hidden','true');
  status.innerHTML='<div class="ap-clock"></div><span class="ap-island"></span><div class="ap-battery">'+
    '<svg viewBox="0 0 86 16" fill="currentColor"><g opacity=".25">'+
    (listing?[6,9,12,15].map((h,i)=>'<rect x="'+(i*5.55)+'" y="'+(15-h)+'" width="4.2" height="'+h+'" rx="1.2"/>').join(''):
    [2,8,14,20].map(x=>'<circle cx="'+x+'" cy="13.5" r="1.8"/>').join(''))+
    '</g><path d="M30 5.2a12.5 12.5 0 0 1 17 0m-14.1 3.3a8.5 8.5 0 0 1 11.2 0m-8.2 3.1a4 4 0 0 1 5.2 0" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/>'+
    '<path d="M35 11.8q3.5-3 7 0l-3.5 3.4Z"/><rect x="56.5" y="1" width="26.5" height="13.8" rx="4"/><path d="M84 5.5a2.8 2.8 0 0 1 0 4.9Z"/></svg></div>';
  const clock=status.firstElementChild;
  if(listing)status.querySelector('svg g').removeAttribute('opacity');
  const tick=()=>{
    const now=new Date();
    clock.textContent=time??((now.getHours()%12||12)+':'+String(now.getMinutes()).padStart(2,'0'));
  };
  tick();
  if(!time)setInterval(tick,15000);
  const home=document.createElement('span');
  home.className='ap-home';
  home.setAttribute('aria-hidden','true');
  document.body.append(status,home);
}

let initialized;
export function initialize(mode, options={}) {
  return initialized??=start(mode,options);
}

async function start(mode,options) {
  const page=document.documentElement;
  let fonts=options.fonts;
  if(!fonts) {
    // Static builds never ship fonts from user recordings. Use the native
    // system face on Apple devices and a licensed Latin variable elsewhere.
    fonts={};
    if(!typography.hasAppleSystemFont()) {
      try {
        const response=await fetch('../mobile/Inter.woff2');
        if(response.ok)fonts.substitute=await response.arrayBuffer();
      } catch {
        // A cached HTML file can outlive its fallback webfont.
      }
    }
  }
  const font=await typography.installTypography(fonts);
  if(mode==='classic')return font;
  page.dataset.device=mode;
  if(mode==='pgmaps'){
    // A modal focuses its first action as it appears. Reserve the focus
    // ring for keyboard navigation without moving or cancelling focus.
    const modality=event=>page.dataset.input=event.type==='keydown'?'keyboard':'pointer';
    document.addEventListener('keydown',modality,true);
    document.addEventListener('pointerdown',modality,true);
  }
  const listing=mode==='pgmaps' && /^store-(explorer|parks|measure|maps|loop)$/.test(options.route);
  if(listing)page.dataset.storeView=options.route;
  const prefersDark=matchMedia('(prefers-color-scheme: dark)');
  const update=()=>{
    const dark=listing?options.route==='store-loop':options.scheme?options.scheme==='dark':prefersDark.matches;
    page.dataset.appearance=dark?'dark':'light';
  };
  update();
  prefersDark.addEventListener('change',update);
  const landscape=matchMedia('(max-height:570px) and (orientation:landscape)');
  // PGMaps in the 402 × 874 portrait frame uses the 62 pt status area.
  const largePhone=matchMedia('(min-width:400px) and (min-height:850px) and (orientation:portrait)');
  const safeTop=()=>landscape.matches?10:listing || (mode==='pgmaps' && largePhone.matches)?62:59;
  function setInsets(){
    window.appPathSafeArea={top:safeTop(), bottom:landscape.matches?14:34, left:0,right:0};
    window.dispatchEvent(new Event('apppath-insets'));
  }
  setInsets();
  landscape.addEventListener('change',setInsets);
  largePhone.addEventListener('change',setInsets);
  if(mode==='tcger')window.appPathTabs=swiftTabs(safeTop);
  if(options.status!==false)statusBar(listing?'9:41':options.time,listing);
  const stop=installMaterials();
  addEventListener('pagehide',e=>{if(!e.persisted)stop?.();},{once:true});
  if(options.keyboard!==false)window.appPathKeyboard=attachKeyboard(options.keyboard);
  return font;
}
