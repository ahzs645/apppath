import * as typography from './typography.js';
import { installMaterials, drawnMaterial } from './material.js';
import { swiftTabs, tabBar } from './tabbar.js';
import { attachKeyboard } from './keyboard.js';
import { installScrollIndicators } from './scroll-indicators.js';
import { installMotion } from './motion.js';
import { installScrollBounce } from './scroll-bounce.js';
import { playHaptic } from './haptics.js';
import { reportFeedback } from '../views/feedback.js';
import { createSettings } from './settings.js';
import { createWebLook } from '../packs/web.js';
import { addRailStyle, ring } from './rail.js';
import { notify as showNotice, openLink } from './notify.js';
import { installSystem } from '../system/install.js';
import { deviceOf, safeArea, screenOf } from '../views/devices.js';

export { tabBar, openLink };
window.AppPathFont = typography;
// Before any other script, so that none keeps the browser's own values.
export const settings = createSettings(window);
/** The symbols and letters of the phone. See packs/web.js. */
export const symbolLook = createWebLook({ settings, typography });
export const notify = (notice) => showNotice({ seconds: settings.get().banner, ...notice });
// The camera, photos, sharing, notifications and Face ID of the phone.
export const system = installSystem(window, settings, {
  notify,
  name: { tcger: 'TCGer', pgmaps: 'PGMaps Field' }[/(tcger|pgmaps)-/.exec(location.pathname)?.[1]],
});

// Swift's generated loader checks the module's realm with instanceof.
// A direct link, cross-origin embedding or an engine unable to clone
// WebAssembly modules uses the ordinary loader.
export async function swiftOptions(app) {
  const source = window.frameElement?.appPathSwift;
  if (source?.app !== app) return;
  try {
    const module = structuredClone(await source.program);
    if (module instanceof WebAssembly.Module) return { module };
  } catch {
    // Older engines can clone other types but reject WebAssembly modules.
  }
}

function statusBar(time,listing=false) {
  const status = document.createElement('div');
  status.className='ap-status';
  status.setAttribute('aria-hidden','true');
  // Field's status area uses two rows of cellular marks. Keep the normal
  // dynamic clock and a numbered battery in both colour schemes.
  const field=!listing && document.documentElement.dataset.device==='pgmaps';
  const indicators=field?
    [5,4,2.67,1.33].map((y,i)=>{
      const x=5.75+i*16/3;
      return '<rect x="'+x+'" y="'+y+'" width="3.33" height="'+(9.67-y)+'" rx="1.6"/>'+
        '<rect x="'+x+'" y="11.33" width="3.33" height="3.67" rx="1.6"/>';
    }).join('')+
    '<path d="M32.9 6.05a11.42 11.42 0 0 1 15.55 0M36.15 9.39a6.9 6.9 0 0 1 9.05 0" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/>'+
    '<path d="M38.32 12.07Q40.66 10.46 43.05 12.07Q43.76 12.6 43.06 13.24L41.55 14.61Q40.69 15.4 39.82 14.61L38.28 13.24Q37.64 12.61 38.32 12.07Z"/>'+
    '<clipPath id="ap-charge"><path d="M56 0H77.2V16H56Z"/></clipPath>'+
    '<rect opacity=".4" x="56.75" y="1.67" width="25" height="13.66" rx="4.25"/>'+
    '<rect clip-path="url(#ap-charge)" x="56.75" y="1.67" width="25" height="13.66" rx="4.25"/>'+
    '<text class="ap-charge" x="69.1" y="12.6" text-anchor="middle">82</text>'+
    '<path opacity=".4" d="M82.61 6.1a2.53 2.53 0 0 1 0 4.8Z"/>':
    '<g opacity=".25">'+
    (listing?[6,9,12,15].map((h,i)=>'<rect x="'+(i*5.55)+'" y="'+(15-h)+'" width="4.2" height="'+h+'" rx="1.2"/>').join(''):
    [2,8,14,20].map(x=>'<circle cx="'+x+'" cy="13.5" r="1.8"/>').join(''))+
    '</g><path d="M30 5.2a12.5 12.5 0 0 1 17 0m-14.1 3.3a8.5 8.5 0 0 1 11.2 0m-8.2 3.1a4 4 0 0 1 5.2 0" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/>'+
    '<path d="M35 11.8q3.5-3 7 0l-3.5 3.4Z"/><rect x="56.5" y="1" width="26.5" height="13.8" rx="4"/><path d="M84 5.5a2.8 2.8 0 0 1 0 4.9Z"/>';
  status.innerHTML='<div class="ap-clock"></div><span class="ap-island"></span><div class="ap-battery">'+
    '<svg viewBox="0 0 86 16" fill="currentColor">'+indicators+'</svg></div>'+
    ring;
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

// `ap-renderer=skia` draws the whole screen in one Skia canvas. A browser
// without WebGL2 or WebAssembly keeps the ordinary page.
async function canvasMode(){
  if(new URLSearchParams(location.search).get('ap-renderer')!=='skia')return;
  try {
    const base=new URL('../mobile/',document.baseURI);
    const { startSkia }=await import(new URL('skia.js',base).href);
    return await startSkia({base,material:drawnMaterial});
  } catch(error) {
    console.error('Canvas mode is not available here.',error);
    document.documentElement.dataset.rendererError=String(error?.message||error).slice(0,200);
  }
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
  // The symbols and letters that somebody chose are there before the first picture.
  await symbolLook.ready;
  if(mode==='classic')return font;
  const skia=await canvasMode();
  installMotion(page);
  // Swift calls this for UIKit's generators and SwiftUI's sensoryFeedback.
  window.appPathHaptic=playHaptic;
  window.appPathShowHaptic=reportFeedback().haptic;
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
  // The numbers of the chosen iPhone. A navigation bar starts at the safe area,
  // and 24 pt from the top on a phone turned on its side.
  const phone=()=>deviceOf(settings.get().device);
  const screen=()=>screenOf(phone(),innerWidth,innerHeight);
  // In Split View the left app has its controls at the left. The whole phone says so.
  const side=()=>{
    try {
      return window.frameElement?.appPathPhone?.side;
    } catch { /* Another site's page holds it. */ }
  };
  const outer=insets=>side()==='left'?{...insets,left:insets.right,right:insets.left}:insets;
  const area=()=>phone().screens?outer(safeArea(phone(),innerWidth,innerHeight)):
    // A phone on its side, or any other window as low as one.
    landscape.matches?safeArea(phone(),2,1):safeArea(phone(),1,2);
  const navTop=()=>phone().screens||!landscape.matches?area().top:24;
  // iPhone Duo puts the status bar and an app's tab bar down its right side.
  const rail=()=>{const {rail,turned}=screen(); return rail?(turned?'turned':'upright'):undefined};
  addRailStyle();
  let last;
  function setInsets(){
    const insets=area(), facts=JSON.stringify([insets,navTop(),rail(),side(),screen().cutout]);
    if(facts===last)return;
    last=facts;
    window.appPathSafeArea=insets;
    page.dataset.cutout=screen().cutout;
    if(rail())page.dataset.rail=rail();
    else delete page.dataset.rail;
    page.toggleAttribute('data-left',side()==='left');
    page.toggleAttribute('data-folds',!!phone().screens);
    page.style.setProperty('--ap-top',insets.top+'px');
    // The corners of the screen, by the height of its status area. See views/devices.js.
    page.style.setProperty('--ap-corner',(insets.top>=60?62:insets.top>=50?55:insets.top>=40?47:0)+'px');
    page.style.setProperty('--ap-side',insets.left+'px');
    page.style.setProperty('--ap-right',insets.right+'px');
    page.style.setProperty('--ap-bottom',insets.bottom+'px');
    page.style.setProperty('--ap-nav',navTop()+'px');
    window.dispatchEvent(new Event('apppath-insets'));
  }
  setInsets();
  landscape.addEventListener('change',setInsets);
  addEventListener('resize',setInsets);
  settings.subscribe(setInsets);
  if(mode==='tcger')window.appPathTabs=swiftTabs(navTop,area);
  // The whole phone draws one status bar for all of its apps.
  if(options.status!==false && !system.inPhone)statusBar(listing?'9:41':options.time,listing);
  const stop=installMaterials({skia:!!skia});
  const stopIndicators=installScrollIndicators();
  const stopBounce=installScrollBounce();
  addEventListener('pagehide',e=>{
    if(!e.persisted) {
      stop?.();
      stopIndicators();
      stopBounce();
    }
  });
  if(options.keyboard!==false)window.appPathKeyboard=attachKeyboard(options.keyboard);
  return font;
}
