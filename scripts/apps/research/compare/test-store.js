import {chromium,webkit} from 'playwright-core';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromePath} from '../../../../src/runtimes/web.js';
import {observeMaps,waitForMap} from '../../pgmaps/map-ready.js';

const useWebKit=process.argv.includes('--webkit');
const out=process.env.STORE_OUT || 'dist/new/store/'+(useWebKit?'webkit':'chrome');
const origin=process.env.PREVIEW_URL || 'http://127.0.0.1:4832/';
const manifest=JSON.parse(readFileSync(new URL('./store.json',import.meta.url)));
const screens=manifest.flatMap(app=>app.views);
const views=process.env.STORE_VIEWS?.split(',')||screens.map(v=>v.key);
const exploratory=process.argv.includes('--inspect');
const scale=Number(process.env.STORE_SCALE || 1);
const results=[],errors=[];
const expected={
  explorer:['Explorer','Map layers','Amenities','Stops'],
  parks:['Cottonwood Island Park','Nature Park','Park guide','Directions'],
  measure:['16.2 ha','1.28 km','7 points','Undo','Edit'],
  maps:['Current map','Around town','Environment'],
  loop:['Sample loops','Plan a loop','2.77 km','41 min','3 trails'],
  'tcger-dashboard':['Dashboard','Overview','US$25,155.90','Recent Binders'],
  'tcger-collections':['Search binders','Favorites Binder','Trade Binder','Unsorted Library'],
  'tcger-binder':['Search cards, sets, or codes','Black Lotus','Select','Edit','Blue-Eyes White Dragon','Charizard ex'],
  'tcger-sets':['Search sets...','Starter Deck: Kaiba','Double Masters','Magic 2010'],
  'tcger-wishlists':['Search wishlists','Want List','Grails','3/3 owned'],
};
mkdirSync(out,{recursive:true});
const browser=await (useWebKit?webkit:chromium).launch({
  ...(useWebKit?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader']}),
  ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})});
const page=await browser.newPage({viewport:{width:1190,height:1230},hasTouch:true,deviceScaleFactor:scale});
page.setDefaultTimeout(35000);
await observeMaps(page,true);
page.on('pageerror',err=>{console.log('Script error',err.message.slice(0,165));errors.push(err.message.slice(0,165))});
page.on('console',msg=>{if(msg.type()==='error')console.log('Browser',msg.text().slice(0,120))});
const live=page.frameLocator('#right iframe');
const wait=delay=>page.waitForTimeout(delay);
const shot=(key,options={})=>page.screenshot({path:out+'/'+key+'.png',scale:'css',...options});
async function inspectMap(key){
  await live.locator('html[data-store-view="store-'+key+'"]').waitFor({state:'attached'});
  const target={maps:'Current map',parks:'Cottonwood Island Park',loop:'Plan a loop',explorer:'Map layers',measure:'Undo'}[key];
  await live.getByText(target,{exact:false}).first().waitFor({state:'attached',timeout:12000}).catch(()=>{});
  // Software WebGL can take several passes to bring a 1320x2868 map
  // to idle. Wait on MapLibre and still require a populated overlay.
  const maps=key==='maps'?[]:await waitForMap(live,scale>1?120000:48000);
  await wait(800);
  const details=await live.locator('html').evaluate(doc=>{
    const rect=a=>a&&['x','y','width','height'].map(k=>+a.getBoundingClientRect()[k].toFixed(2));
    const lookup=s=>rect(doc.querySelector(s));
    return {
      font:doc.dataset.appFont,
      clock:doc.querySelector('.ap-clock')?.textContent,
      route:doc.dataset.storeView,scheme:doc.dataset.appearance,
      content:doc.ownerDocument.body.innerText.slice(0,3200),
      tabs:lookup('.pg-tabs'),lens:lookup('.pg-selector'),sheet:lookup('.pg-sheet'),
      labelCount:doc.querySelectorAll('canvas[data-uikit=UILabel]').length,
      glass:doc.querySelectorAll('[data-ios-material]').length,
      cards:[...doc.querySelectorAll('[data-ios-section],[data-ios-group],[data-testid=glass],[data-ios-navigation]')].slice(0,25)
        .map(el=>[el.textContent.slice(0,24),rect(el)]),
    };
  });
  return {...details,maps};
}
async function inspectCards(key){
  const phone=page.locator('#right iframe[data-build="running"]');
  await phone.waitFor({state:'attached',timeout:100000});
  // Boot finishes before a presentation animation and its content load.
  // Wait for the visible sheet's labels, not just the root tab at startup.
  const frame=await (await phone.elementHandle()).contentFrame();
  if(!exploratory)await frame.waitForFunction(labels=>{
    const visible=(window.__scHost?.list?.ops||[]).flatMap(o=>o.lines?.map(l=>l.s)||[]).join('|');
    return labels.every(text=>visible.includes(text));
  },expected[key],{timeout:45000});
  await wait(1100);
  return live.locator('html').evaluate(doc=>{
    const host=doc.ownerDocument.defaultView.__scHost;
    const ops=host?.list?.ops||[];
    return {font:doc.dataset.appFont,device:[host.device.width,host.device.height],
      backing:host.backing,reduceMotion:host.env.reduceMotion,
      devicePixelRatio:doc.ownerDocument.defaultView.devicePixelRatio,
      earlyCompile:!!doc.ownerDocument.defaultView.__scBoot?.moduleEarly,
      glassBackend:host.renderer.glassGL?'webgl':'cpu',
      route:doc.ownerDocument.defaultView.__appPathRelease?.route,phase:doc.ownerDocument.defaultView.__scBoot?.phase,
      content:ops.filter(o=>o.op==='text').flatMap(o=>o.lines?.map(l=>l.s)||[]).join('|').slice(0,1200),
      missing:[...(doc.ownerDocument.defaultView.__scMissingIcons||[])],
      glass:ops.filter(o=>o.op==='glass').length,canvas:doc.querySelectorAll('canvas').length};
  });
}
async function inspect(key,i){
  console.log('Loading',key);
  const start=performance.now();
  const app=key.startsWith('tcger-')?'tcger':'pgmaps';
  if(i===0 || process.argv.includes('--links'))await page.goto(origin+'?scene=store&size=1&view='+key);
  else await page.locator('#store-page').selectOption(key);
  await page.locator('#right iframe').waitFor({state:'attached'});
  const record=app==='tcger'?await inspectCards(key):await inspectMap(key);
  const settledMs=Math.round(performance.now()-start);
  await page.waitForFunction(()=>document.querySelector('#left img')?.complete);
  const reference=await page.locator('#left img').evaluate(el=>[el.naturalWidth,el.naturalHeight]);
  const credit=await page.locator('#map-credit').textContent();
  const frame=await page.locator('#right .surface').boundingBox();
  const source=await page.locator('#left .surface').boundingBox();
  const bounds=box=>[box.x,box.y,box.width,box.height];
  const result={key,reference,credit,scale,settledMs,frame:bounds(frame),source:bounds(source),...record};
  results.push(result);
  writeFileSync(out+'/'+key+'.json',JSON.stringify(result,null,2));
  console.log(key,reference,record.font,record.tabs,record.sheet,record.glass,record.content.slice(0,105).replaceAll('\n',' '));
  await shot(key);
  // Keep both columns in the same device-pixel capture for the optical
  // tests. A CSS-pixel screenshot can hide differences in a thin stroke.
  if(scale>1)await page.screenshot({path:out+'/'+key+'-device.png',scale:'device'});
  await page.screenshot({path:out+'/'+key+'-live.png',clip:{...frame,x:Math.round(frame.x),y:Math.round(frame.y)}});
  if(exploratory)return;
  assert.equal(record.font,'sf-pro');
  for(const label of expected[key])assert(record.content.includes(label),'Missing '+label+' on '+key);
  assert(record.glass>0,'No material in '+key);
  assert.deepEqual([frame.width,frame.height],[440,956]);
  assert.deepEqual([source.width,source.height],[440,956]);
  assert([source.x,source.y,frame.x,frame.y].every(Number.isInteger),'Unscaled screens must align to the CSS pixel grid');
  assert.equal(new URL(page.url()).searchParams.get('view'),key);
  const report=page.locator('#results-link');
  if(await report.count())assert.equal(await report.getAttribute('href'),'AppPath-results.html?inspect=text&view='+key+'#store');
  assert.deepEqual(reference,app==='tcger'?[1284,2778]:[1320,2868]);
  if(app==='pgmaps'){
    assert.equal(record.route,'store-'+key);
    assert.equal(record.scheme,key==='loop'?'dark':'light');
    assert.equal(record.clock,'9:41');
    assert(record.labelCount>0);
    if(key!=='maps'){
      assert(credit.includes('OpenStreetMap'));
      if(record.maps)assert(record.maps.some(m=>m.ready && m.features>0 && m.overlays>0));
    }
    if(key==='loop'||key==='parks')assert.deepEqual(record.sheet,[8,451,424,497]);
    if(key==='maps'||key==='explorer')assert.deepEqual(record.tabs,[20,872,400,64]);
  }else{
    assert.deepEqual(record.device,[440,956]);
    assert.equal(record.phase,'running');
    assert.equal(record.backing,Math.min(3,Math.max(2,scale)));
    assert.equal(record.earlyCompile,true);
    assert.equal(record.route,key);
    assert.deepEqual(record.missing,[]);
    assert(record.canvas>0);
  }
}
try{
  for(const [i,key] of views.entries()){
    try{await inspect(key,i)}catch(e){
      console.log('Failed',key,String(e).slice(0,320));
      await shot(key+'-failure');
      if(!exploratory)throw e;
    }
  }
  if(!exploratory)assert.deepEqual(errors,[]);
  console.log('Checked',results.length,'of',views.length);
}finally{
  writeFileSync(out+'/summary.json',JSON.stringify({scale,views:results,errors},null,2));
  await browser.close();
}
