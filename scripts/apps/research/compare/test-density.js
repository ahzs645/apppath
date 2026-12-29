// Verify the actual touch path through the comparison page. A sandboxed
// Chromium frame can get a different pixel ratio from the outer browser.
import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright-core';
import { chromePath } from '../../../../src/runtimes/web.js';

const wk=process.argv.includes('--webkit');
const reduce=process.argv.includes('--reduce');
const cpu=process.argv.includes('--no-webgl');
const scale=Number(process.env.STORE_SCALE || 3);
const out=process.env.STORE_OUT || 'dist/new/store/density';
const origin=process.env.PREVIEW_URL || 'http://127.0.0.1:4832/';
mkdirSync(out,{recursive:true});
const browser=await (wk?webkit:chromium).launch(wk?{executablePath:process.env.WEBKIT_PATH}:
  {executablePath:chromePath(),args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1190,height:1230},hasTouch:true,deviceScaleFactor:scale,
  reducedMotion:reduce?'reduce':'no-preference'});
const result={engine:wk?'WebKit':'Chromium',scale,reduce,cpu,errors:[],actions:[]};
page.on('pageerror',e=>result.errors.push(e.message.slice(0,155)));
page.setDefaultTimeout(110000);
// Never depend on Apple for this test. Confirm the live companion still
// works with the listing offline. No API or account request is needed.
await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
if(cpu)await page.addInitScript(()=>{
  for(const prototype of [HTMLCanvasElement.prototype,window.OffscreenCanvas?.prototype].filter(Boolean)){
    const original=prototype.getContext;
    prototype.getContext=function(kind,...args){
      return String(kind).includes('webgl')?null:original.call(this,kind,...args);
    };
  }
});
if(reduce)await page.addInitScript(()=>{
  if(self!==top)return;
  const native=matchMedia.bind(window);
  window.matchMedia=query=>query.includes('prefers-reduced-transparency')?native('all'):native(query);
});
try{
  const start=performance.now();
  await page.goto(origin+'?scene=store&view=tcger-dashboard&size=1');
  const node=page.locator('#right iframe[data-build="running"]');
  await node.waitFor({state:'attached'});
  const frame=await (await node.elementHandle()).contentFrame();
  const surface=await page.locator('#right .surface').boundingBox();
  const x=n=>surface.x+n*surface.width/440,y=n=>surface.y+n*surface.height/956;
  const waitFor=async(label,absent)=>frame.waitForFunction(([expected,other])=>{
    const labels=(window.__scHost?.list?.ops||[]).flatMap(o=>o.lines?.map(l=>l.s)||[]);
    return labels.includes(expected) && (!other || !labels.includes(other));
  },[label,absent],{timeout:45000});
  const tap=async(a,b,label,absent)=>{
    const t=performance.now();
    await page.touchscreen.tap(x(a),y(b));
    await waitFor(label,absent);
    const action={label,ms:Math.round(performance.now()-t)};
    result.actions.push(action);
    console.log(action);
    await page.waitForTimeout(650);
  };
  await waitFor('Dashboard');
  result.startupMs=Math.round(performance.now()-start);
  result.display=await frame.evaluate(()=>{
    const h=window.__scHost;
    return {screen:window.__appPathScreen,ratio:devicePixelRatio,backing:h.backing,
      canvas:[h.canvas.width,h.canvas.height],motion:h.env.reduceMotion,solid:h.env.reduceTransparency,
      font:document.documentElement.dataset.appFont,early:!!window.__scBoot.moduleEarly,
      renderer:h.renderer.glassGL?'WebGL':'CPU'};
  });
  console.log(result.display);
  assert.equal(await node.getAttribute('sandbox'),'allow-scripts');
  const backing=Math.max(2,Math.min(3,scale));
  assert.equal(result.display.backing,backing);
  assert.deepEqual(result.display.canvas,[Math.round(440*backing),Math.round(956*backing)]);
  assert.equal(result.display.motion,reduce);
  assert.equal(result.display.solid,reduce);
  assert.equal(result.display.font,'sf-pro');
  assert(result.display.early);
  if(cpu)assert.equal(result.display.renderer,'CPU');
  await frame.evaluate(()=>{
    const renderer=window.__scHost.renderer,render=renderer.render.bind(renderer);
    const times=window.drawTimes=[];
    renderer.render=(...args)=>{
      const start=performance.now();
      try{return render(...args)}
      finally{times.push(Math.round(performance.now()-start))}
    };
  });
  await tap(140,904,'Search binders','Dashboard');
  await tap(124,509,'Black Lotus');
  await tap(50,104,'Search binders','Black Lotus');
  await tap(220,904,'Starter Deck: Kaiba','Search binders');
  const rowY=async()=>frame.evaluate(()=>window.__scHost.list.ops.find(o=>o.lines?.some(l=>l.s==='Double Masters'))?.y);
  const before=await rowY();
  assert(Number.isFinite(before));
  await page.mouse.move(x(148),y(570));
  await page.mouse.wheel(0,130);
  await frame.waitForFunction(v=>window.__scHost.list.ops.some(o=>o.lines?.some(l=>l.s==='Double Masters')&&o.y<v-15),
    before,{timeout:15000});
  result.scroll={before,after:await rowY()};
  console.log('Set list',result.scroll);
  await tap(295,904,'Want List','Starter Deck: Kaiba');
  await tap(70,904,'Dashboard','Want List');
  // In the software path, wait for the final full-density redraw.
  await frame.waitForFunction(()=>!window.__scHost.renderer.movingGlass && !window.__scHost._raf,null,{timeout:18000});
  result.gestureDraws=await frame.evaluate(()=>window.__scHost.renderer.gestureDraws||0);
  if(result.display.renderer==='CPU'&&!reduce)assert(result.gestureDraws>0);
  if(reduce)assert.equal(result.gestureDraws,0);
  result.drawTimes=await frame.evaluate(()=>window.drawTimes);
  console.log('Canvas draws',result.drawTimes);
  assert.deepEqual(result.errors,[]);
} catch(error){
  await page.screenshot({path:out+'/failure.png',scale:'css'}).catch(()=>{});
  throw error;
} finally{
  writeFileSync(out+'/result.json',JSON.stringify(result,null,2)+'\n');
  await browser.close();
}
