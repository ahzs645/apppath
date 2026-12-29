// Run with preview.py and exercise the actual embedded apps from the saved index.
// The driver cannot follow arbitrary page text. It reads an accessible tab bar
// or Swift's structured draw operations and verifies it against an allowlist.
// Each preview runs in an isolated, short-lived profile without permissions.
import {chromium,webkit} from 'playwright-core';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromePath} from '../../../../src/runtimes/web.js';
import {tour} from './tour.js';
import assert from 'node:assert/strict';
const origin=process.env.PREVIEW_URL||'http://127.0.0.1:4832/';
assert(['127.0.0.1','[::1]','localhost'].includes(new URL(origin).hostname));
const wk=process.argv.includes('--webkit');
const mobile=process.argv.includes('--mobile');
const out=process.env.LIVE_OUT||'dist/new/walk/'+(wk?'webkit-':'')+'live';
const pg=['Explore','Maps','Saved','Field'];
const sets={
 pgmaps:{id:'explore',labels:pg,side:'left',type:'pg'},
 field:{id:'store-explorer',labels:pg,type:'pg'},
 uikit:{id:'uikit-home',labels:['Home','Collections','Settings'],type:'uikit'},
 release:{id:'store-tcger-dashboard',labels:['Home','Collections','Sets','Wishlists','More'],type:'canvas'},
 project:{id:'project-dashboard',labels:['Home','Collections','Wishlists','Scan','Settings'],type:'canvas'},
 chats:{id:'sample-chats',labels:['Contacts','Calls','Chats','Settings'],start:'Chats',type:'chats'},
};
const only=process.argv.slice(2).filter(v=>!v.startsWith('--'));
const run=only.length?only:Object.keys(sets);
const browser=await (wk?webkit:chromium).launch({
 ...(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader']}),
 ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})});
const data={engine:wk?'WebKit':'Chromium',mobile,graphs:{},failures:[]};
mkdirSync(out,{recursive:true});
const save=()=>writeFileSync(out+'/graph.json',JSON.stringify(data,null,2)+'\n');
const slug=name=>name.toLowerCase().replaceAll(' ','-');

async function walk(key){
 const spec=sets[key];
 assert(spec,'Check graph name '+key);
 const {id,type,side='right',labels, start=labels[0]}=spec;
 const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1240,height:935},hasTouch:true,permissions:[]});
 const graph=data.graphs[key]={id,labels,start,edges:[],errors:[],expected:labels.length*(labels.length-1),nodes:{}};
 const $=s=>page.locator(s);
 page.setDefaultTimeout(72000);
 page.on('pageerror',e=>graph.errors.push(e.message.slice(0,150)));
 await page.route('**/*',route=>{
   const u=route.request().url();
   if(u.startsWith(origin)||/^(blob:|data:)/.test(u))return route.continue();
   if(type==='pg' && u.startsWith('https:') && route.request().method()==='GET' && !u.includes('.mzstatic.com/'))return route.continue();
   return route.abort();
 });
 const snap=name=>page.screenshot({path:out+'/'+key+'-'+name+'.png',scale:'css'});
 try{
  await page.goto(origin+'AppPath-Views.html#'+id,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#screen')?.naturalHeight>600);
  assert.equal(await $('.entry[aria-current]').getAttribute('data-id'),id);
  await $('#live').tap();
  const shell=page.frameLocator('#mount iframe');
  const holder='#'+side+' iframe'+(type==='canvas'?'[data-build="running"]':'');
  const node=shell.locator(holder);
  await node.waitFor({state:'attached',timeout:145000});
  const frame=await (await node.elementHandle()).contentFrame();
  assert(frame);
  await frame.locator('html[data-app-font=sf-pro]').waitFor({state:'attached',timeout:75000});
  assert.equal(await shell.locator('.surface iframe').count(),1);
  assert.equal(await shell.locator('img[alt*="App Store"]').count(),0);
  const canvasTabs=()=>frame.evaluate(()=>{
    const h=window.__scHost,ops=h?.list?.ops||[];
    const i=ops.findLastIndex(o=>o.op==='glass'&&o.rect[3]===62 && Math.abs(o.rect[1]+83-h.device.height)<1);
    if(i<0)return null;
    const selection=ops[i+1]?.path?.capsule;
    if(!selection)return null;
    const active=selection[0]+selection[2]/2;
    const tabs=[];
    for(let j=i+2;j<ops.length&&ops[j]?.op==='image'&&ops[j+1]?.op==='text';j+=2){
      const {x,w}=ops[j];
      const name=ops[j+1].lines[0].s;
      tabs.push({name,x:x+w/2,y:ops[j].y+ops[j].h/2,current:Math.abs(x+w/2-active)<1});
    }
    const texts=ops.slice(0,i).flatMap(o=>o.lines?.map(l=>l.s)||[]);
    const camera=ops.find(op=>op.op==='image'&&op.src?.startsWith('surface:sc-camera-')
      &&op.w>=h.device.width&&op.h>=h.device.height-1);
    return {width:h.device.width,height:h.device.height,tabs,texts:texts.slice(0,90),
      camera:camera&&[Math.round(camera.w),Math.round(camera.h)]};
  });
  const inspect=async target=>{
   if(type==='canvas'){
     const end=Date.now()+50000;
     let state;
     do{
       state=await canvasTabs();
       if(state?.tabs.some(t=>t.current&&t.name===target)&&(target!=='Scan'||state.camera))break;
       await page.waitForTimeout(200);
     }while(Date.now()<end);
     assert(state?.tabs.some(t=>t.current&&t.name===target),key+' expected '+target+' in '+JSON.stringify(state).slice(0,320));
     assert.deepEqual(state.tabs.map(t=>t.name),labels);
     if(target==='Scan')assert(state.camera,'Scanner controls were visible without the mock camera preview');
     assert(state.texts.length>=1,'Empty tab '+target);
     return {selected:target,controls:state.tabs.length,firstLabels:state.texts.slice(0,4),camera:state.camera};
   }
   const tabs=frame.getByRole('tab');
   const active=frame.getByRole('tab',{name:target,exact:true,selected:true});
   await active.waitFor();
   const names=await tabs.evaluateAll(els=>els.map(e=>e.getAttribute('aria-label')));
   assert.deepEqual(names,labels);
   assert.equal(await frame.getByRole('tab',{selected:true}).count(),1);
   if(type==='pg')await frame.getByTestId('current-'+slug(target)).waitFor();
   if(type==='uikit'){
     const label={Home:'New Binder',Settings:'Show pricing',Collections:'New Binder'}[target];
     if(target!=='Home')await frame.locator('[aria-label="'+label+'"]').first().waitFor({state:'attached'});
   }
   if(type==='chats')await frame.getByTestId('chat-heading').waitFor();
   return {selected:target,controls:names.length};
  };
  const tap=async target=>{
   if(type!=='canvas'){
     const el=frame.getByRole('tab',{name:target,exact:true});
     assert(await el.isEnabled());
     await el.tap();
   }else{
     const screen=await canvasTabs();
     const i=screen.tabs.findIndex(t=>t.name===target);
     assert(i>=0);
     // A canvas inside a scaled iframe has its own logical viewport.
     // Map the painted symbol to the outer phone in screen coordinates.
     const {x,y}=screen.tabs[i];
     const box=await $('#mount iframe').boundingBox();
     assert(x>0&&x<screen.width&&y>screen.height-90&&y<screen.height);
     await page.touchscreen.tap(box.x+box.width*x/screen.width,box.y+box.height*y/screen.height);
   }
  };
  graph.nodes[start]=await inspect(start);
  await page.waitForTimeout(300);
  await snap(slug(start));
  const path=tour(labels,start);
  for(let i=1;i<path.length;i++){
   const from=path[i-1],to=path[i];
   await tap(to);
   const result=await inspect(to);
   await page.waitForTimeout(type==='canvas'?520:220);
   if(!graph.nodes[to])await snap(slug(to));
   graph.nodes[to]=result;
   graph.edges.push({from,to,selected:result.selected,camera:result.camera});
   save();
   console.log(key,from,'→',to);
  }
  assert.equal(new Set(graph.edges.map(e=>e.from+'->'+e.to)).size,graph.expected);
  assert.equal(graph.edges.length,graph.expected);
  if(type==='pg'){
    await page.waitForFunction(()=>document.querySelector('#credit')?.textContent.includes('OpenStreetMap'));
    assert(await $('#credit').isVisible());
  }
  // Switch screens within the archive. Only one phone can be running.
  const same=await $('#mount iframe').elementHandle();
  await $(await $('#next').isDisabled()?'#prev':'#next').click();
  assert(await same.evaluate(frame=>frame.isConnected&&!!frame.openScreen));
  assert.equal(await $('#mount iframe').count(),1);
  await $('#capture').click();
  assert.equal(await $('#mount iframe').count(),0);
  assert(await $('#screen').isVisible());
  assert.deepEqual(graph.errors,[]);
  graph.passed=true;
 }catch(error){
   console.error(key,error.message.slice(0,420));
   data.failures.push({key,message:error.message.slice(0,440)});
   await snap('failure').catch(()=>{});
 }finally{save();await page.close()}
}
try{
 for(const key of run)await walk(key);
 assert.deepEqual(data.failures,[]);
 console.log('Verified',Object.values(data.graphs).reduce((n,g)=>n+g.edges.length,0),'directed tab changes');
}finally{await browser.close()}
