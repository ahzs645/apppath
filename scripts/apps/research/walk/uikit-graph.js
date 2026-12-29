// Bounded breadth-first exploration of the disposable three-tab Swift app.
// Discover the accessible buttons again before each interaction. Replay
// validated prefixes on a fresh local page. No requests leave loopback.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,renameSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {decode} from 'fast-png';
import {chromePath} from '../../../../src/runtimes/web.js';
import navigationInfo from './uikit-navigation.cjs';

const root=resolve(process.env.WALK_OUT||'dist/new/walk');
const dir=resolve(root,'uikit-navigation');
const entry=new URL('lab/tcger-ios/',process.env.PAGES_URL||'http://127.0.0.1:4683/');
assert(['localhost','127.0.0.1','[::1]'].includes(entry.hostname));
const options=process.argv.slice(2);
const depth=Number(process.env.WALK_DEPTH||8),limit=Number(process.env.WALK_ACTIONS||140);
assert(Number.isInteger(depth)&&depth>=1&&depth<=12);
assert(Number.isInteger(limit)&&limit>=1&&limit<=500);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const fixture=readFileSync(resolve(root,'uikit/checks.json'));
const checks=JSON.parse(fixture);
const reference=new Map(checks.visits.map(v=>[v.id,v]));
assert.equal(checks.build,'uikit');
assert.equal(checks.font,'sf-pro');
assert.deepEqual(checks.failures,[]);
assert.deepEqual(checks.blocked,[]);
assert.deepEqual(checks.errors,[]);
const allowed=new Set(checks.targets.filter(t=>t.reachable&&!t.disabled).map(t=>t.name));
const work=resolve(dir,'graph.json');
mkdirSync(dir,{recursive:true,mode:0o700});
const graph=options.includes('--resume')&&existsSync(work)?JSON.parse(readFileSync(work)):{
  scope:'TCGer UIKitWeb. Local navigation buttons and tabs only. Each event uses a real touch. Text entry, changes to quantities and long presses have a separate walk.',
  baseline:sha(fixture),nodes:{},edges:[],failures:[],remaining:[]
};
assert.equal(graph.baseline,sha(fixture),'The recorded screenshots changed. Start a new run.');
const save=()=>{
 writeFileSync(work+'.next',JSON.stringify(graph,null,2)+'\n',{mode:0o600});
 renameSync(work+'.next',work);
};
// Only these named navigation actions may be followed. A baseline capture
// must also show that the exact accessibility label has already been tested.
const navigation=name=>allowed.has(name)&&(
 ['Home','Collections','Settings','Show pricing','Search Cards','New Binder','First editions',
 'Trade binder','Cancel','Add card','‹ Back'].includes(name)||
 / (BINDERS|UNIQUE CARDS|TOTAL COPIES|EST\. VALUE) /.test(name)||
 /^(?:Folder )?(?:First editions|Trade binder) .*\bForward\b/.test(name)
);

function readState(){
 const app=document.querySelector('#app');
 const bar=document.querySelector('.ap-tabs');
 const visible=el=>!!el?.getClientRects().length&&getComputedStyle(el).visibility==='visible'&&el.offsetWidth>0;
 const tabs=visible(bar)?[...bar.querySelectorAll('[role=tab]')]:[];
 const controls=[...app.querySelectorAll('button[aria-label],[role=switch][aria-label]'),...tabs];
 const hits=[];
 for(const c of new Set(controls)){
   if(!visible(c)||c.matches(':disabled,[aria-selected=true],[aria-disabled=true],[aria-pressed=true]'))continue;
   const rect=c.getBoundingClientRect();
   const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
   const hit=document.elementFromPoint(x,y);
   if(!hit||(!c.contains(hit)&&!(hit.tagName==='CANVAS'&&app.contains(hit))))continue;
   hits.push({name:c.ariaLabel,x,y});
 }
 return {
   font:document.documentElement.dataset.appFont,labels:[...app.querySelectorAll('[aria-label]')].map(el=>el.ariaLabel).filter(Boolean),
   sf:[...document.fonts].some(f=>f.family.includes('AppPath SF Pro')&&f.status==='loaded'),
   paintErrors:window.__swiftuiwebGL?.errors||[],
   material:visible(bar)&&bar.dataset.iosSampled==='true'&&getComputedStyle(bar).backdropFilter.includes('url('),
   selected:visible(bar)?bar.querySelector('[aria-selected=true]')?.ariaLabel:null,hits,
   check:app.querySelector('[aria-label="Show pricing"]')?.ariaChecked,
   bounds:controls.filter(visible).map(el=>{const r=el.getBoundingClientRect();return [el.ariaLabel,Math.round(r.x),Math.round(r.y)]}),
 };
}

const browser=await chromium.launch({executablePath:chromePath(),args:['--mute-audio','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:402,height:874},deviceScaleFactor:2,
  hasTouch:true,locale:'en-CA',colorScheme:'light',permissions:[]});
page.setDefaultTimeout(90000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,170)));
page.on('dialog',d=>d.dismiss());
await page.route('**/*',r=>{
 const request=r.request(),url=new URL(request.url());
 if((url.origin===entry.origin||url.protocol==='data:')&&['GET','HEAD'].includes(request.method()))return r.continue();
 errors.push('Blocked '+url.origin);
 return r.abort();
});
let previous;
async function observe(){
 const state=await page.evaluate(readState);
 assert.equal(state.font,'sf-pro');
 assert.deepEqual(errors,[]);
 // Two sample pickers can paint the same pixels. Their Cancel controls
 // return to different binders, and both retain the pricing preference.
 const key=sha(JSON.stringify([state.selected,state.labels,state.check,state.bounds,
   state.selected?null:previous?.id])).slice(0,24);
 const names=state.hits.map(t=>t.name);
 const hits=state.hits.filter(t=>navigation(t.name)&&names.filter(n=>n===t.name).length===1);
 return {...state,hits,key};
}
async function settle(){
 await page.waitForTimeout(640);
 let prev;
 for(let t=0;t<35;t++){
   const current=await observe();
   if(current.labels.length>2&&current.key===prev&&current.sf&&(!current.selected||current.material)){
     assert.deepEqual(current.paintErrors,[]);
     return {...current,...navigationInfo.identify(current,previous)};
   }
   prev=current.key;
   await page.waitForTimeout(100);
 }
 throw Error('The view did not settle');
}
async function press(from,action){
 const {key,hits}=await observe();
 assert.equal(key,from,'The view changed before the tap');
 const hit=hits.find(t=>t.name===action.name);
 assert(hit&&Math.hypot(hit.x-action.x,hit.y-action.y)<2,'The target moved');
 previous=graph.nodes[from];
 await page.touchscreen.tap(hit.x,hit.y);
 const result=await settle();
 assert.notEqual(from,result.key,'Control did not change the screen');
 if(['Cancel','‹ Back'].includes(hit.name))assert.equal(result.id,previous.back,'Wrong return path');
 if(hit.name==='Show pricing')assert.notEqual(result.pricing,previous.pricing);
 else assert.equal(result.pricing,previous.pricing);
 return result;
}
async function restart(){
 previous=undefined;
 await page.goto(entry.href,{waitUntil:'domcontentloaded',timeout:115000});
 await page.locator('#app [aria-label="Search Cards"]').waitFor({state:'attached'});
 await page.evaluate(()=>document.fonts.ready.then(()=>true));
 return settle();
}
function matches(a,b){
 if(a.length!==b.length)return false;
 return a.every((text,i)=>text===b[i]);
}
function compare(data,rec){
 if(sha(data)===rec.digest)return 0;
 const reference=readFileSync(resolve(root,'uikit',rec.id+'.png'));
 assert.equal(sha(reference),rec.digest);
 const a=decode(data),b=decode(reference);
 if(a.width!==b.width||a.height!==b.height||a.channels!==b.channels)return Infinity;
 let different=0,softRim=true;
 for(let i=0;i<a.data.length;i+=a.channels){
   if(a.data[i]!==b.data[i]||a.data[i+1]!==b.data[i+1]||a.data[i+2]!==b.data[i+2]){
     different++;
     const y=Math.floor(i/(a.width*a.channels));
     softRim&&=y>=786&&y<=856&&Math.max(...[0,1,2].map(c=>Math.abs(a.data[i+c]-b.data[i+c])))<=18;
     if(different>96||different>16&&!softRim)return Infinity;
   }
 }
 return different;
}
async function add(state,path){
 const {key,hits,labels,selected,id,pricing,back,title,sf,font,material}=state;
 if(graph.nodes[key]){
   assert.equal(graph.nodes[key].id,id);
   return;
 }
 assert(!Object.values(graph.nodes).some(v=>v.id===id),'Ambiguous state '+id);
 const shot=await page.screenshot({scale:'css',timeout:60000});
 const visible=(await observe()).key;
 assert.equal(key,visible,'The view changed during the screenshot');
 const choices=[...reference.values()].filter(v=>v.id===id&&v.selected===selected&&matches(labels,v.labels)&&!v.held);
 const scored=choices.map(v=>({id:v.id,digest:v.digest,errors:compare(shot,v)}))
   .filter(v=>Number.isFinite(v.errors)).sort((a,b)=>a.errors-b.errors);
 const match=scored.length===1?scored[0]:null;
 writeFileSync(resolve(dir,id+'.png'),shot,{mode:0o600});
 console.log('Found',id,match?'matched':reference.has(id)?'review':'new',hits.length,'actions at depth',path.length);
 graph.nodes[key]={key,id,pricing,back,title,path,selected,hits,match,font,sf,material,
   digest:sha(shot),labels,keyboard:null};
}

function frontier(){
 return Object.values(graph.nodes).sort((a,b)=>a.path.length-b.path.length)
   .filter(n=>n.path.length<depth)
   .flatMap(n=>n.hits.filter(hit=>!graph.edges.some(e=>e.from===n.key&&e.action.name===hit.name))
     .map(action=>({from:n.key,action})));
}
try {
 let state=await restart();
 await add(state,[]);
 graph.failures=[];
 delete graph.summary;
 const attempted=new Set();
 for(let i=0;i<limit;i++){
   const pending=frontier().filter(e=>!attempted.has(e.from+'\n'+e.action.name));
   if(!pending.length)break;
   const edge=pending.find(e=>e.from===state?.key&&graph.nodes[e.from].path.length===
       graph.nodes[pending[0].from].path.length)||pending[0];
   const {from,action}=edge;
   attempted.add(from+'\n'+action.name);
   try{
     const path=graph.nodes[from].path;
     if(state?.key!==from){
       state=await restart();
       for(const item of path){
         state=await press(item.from,item.action);
         assert.equal(state.key,item.to,'Replay mismatch');
       }
     }
     state=await press(from,action);
     const movement={from,action,to:state.key};
     await add(state,[...path,movement]);
     graph.edges.push(movement);
     console.log('Verified',graph.edges.length,from.slice(0,7),action.name,state.key.slice(0,7));
   }catch(e){
     state=null;
     if(!browser.isConnected()||errors.length)throw e;
     console.log('Review',action.name,e.message.slice(0,150));
     graph.failures.push({from,action,reason:e.message.slice(0,140)});
   }
   graph.remaining=frontier();
   save();
 }
 graph.remaining=frontier();
 graph.summary={depth,events:graph.edges.length,states:Object.keys(graph.nodes).length,
   matched:Object.values(graph.nodes).filter(v=>v.match).length,remaining:graph.remaining.length,
   returns:graph.edges.filter(e=>['Cancel','‹ Back'].includes(e.action.name)).length,
   boundary:Object.values(graph.nodes).filter(v=>v.path.length>=depth).length};
 console.log(graph.summary);
 save();
 if(graph.failures.length)process.exitCode=1;
}finally{await browser.close()}
