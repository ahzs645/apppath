// Use the single local test page on port 4683. No real user profile or app account.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,renameSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {chromePath} from '../../../../src/runtimes/web.js';
import {all,home,inputName,screen,signature,enumerate,destinations,hash} from './uikit-search-model.js';

const root=fileURLToPath(new URL('../../../../dist/new/walk/',import.meta.url));
const out=resolve(root,'uikit-search');
const source=readFileSync(new URL('../../ios/App.swift',import.meta.url),'utf8');
const model=enumerate(source);
const initial=readFileSync(join(root,'uikit/checks.json'));
const base=JSON.parse(initial);
const ref=new Map(base.visits.map(v=>[v.id,v]));
const byId=new Map(model.cases.map(c=>[c.id,c]));
const entry=new URL('http://127.0.0.1:4683/lab/tcger-ios/');
const viewport={width:402,height:874};
assert.deepEqual([model.fields,model.substrings,model.lists,model.rows,model.labels],[18,363,34,52,21]);
assert.deepEqual([base.errors,base.blocked,base.failures],[[],[],[]]);
for(const c of model.cases.filter(c=>c.baseline)){
  const v=ref.get(c.id);
  assert.equal(v.query,c.query);
  assert.equal(signature(v.query,v.labels),c.key);
}
mkdirSync(out,{recursive:true,mode:0o700});
const write=(name,data)=>{
  const file=join(out,name);
  writeFileSync(file+'.next',Buffer.isBuffer(data)?data:JSON.stringify(data,null,2)+'\n',{mode:0o600});
  renameSync(file+'.next',file);
};
const resume=process.argv.includes('--resume');
const checkpoint=join(out,'checks.json');
const checks=resume&&existsSync(checkpoint)?JSON.parse(readFileSync(checkpoint)):{
  app:'TCGer',build:'uikit',font:'sf-pro',viewport,baseline:hash(initial),sourceSHA256:model.sourceSHA256,
  visits:[],targets:[],events:[],links:[],gates:[],issues:[],failures:[],blocked:[],errors:[]
};
assert.equal(checks.baseline,hash(initial));
assert.equal(checks.sourceSHA256,model.sourceSHA256);
assert.deepEqual([checks.errors,checks.blocked],[[],[]]);
if(checks.failures.length){
  checks.issues.push(...checks.failures);
  checks.failures=[];
}
for(const v of checks.visits)assert.equal(hash(readFileSync(join(out,v.id+'.png'))),v.digest);
write('cases.json',model);
const browser=await chromium.launch({executablePath:chromePath(),args:[
  '--disable-dev-shm-usage','--enable-unsafe-swiftshader','--disable-background-networking',
  '--disable-component-update','--disable-sync','--mute-audio','--no-first-run',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'
]});
const context=await browser.newContext({viewport,deviceScaleFactor:2,hasTouch:true,locale:'en-CA',
  colorScheme:'light',permissions:[],serviceWorkers:'block',acceptDownloads:false,
  storageState:{cookies:[],origins:[]}});
const page=await context.newPage();
page.setDefaultTimeout(95000);
page.on('pageerror',e=>checks.errors.push(e.message.slice(0,160)));
page.on('response',r=>{
  if(r.status()>=400)checks.errors.push(r.status()+' '+new URL(r.url()).pathname);
});
page.on('dialog',d=>d.dismiss());
await context.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url()),headers=await req.allHeaders();
  if((url.origin===entry.origin||url.protocol==='data:')&&['GET','HEAD'].includes(req.method())&&
      !url.username&&!url.password&&!headers.authorization&&!headers.cookie&&!headers['proxy-authorization'])
    return r.continue();
  checks.blocked.push(url.origin);
  return r.abort();
});
await context.routeWebSocket('**/*',socket=>{checks.blocked.push('socket');return socket.close()});
await page.addInitScript(()=>{
  const touches=[];
  Object.defineProperty(window,'__searchWalkTouches',{value:touches});
  window.addEventListener('pointerdown',e=>touches.push({trusted:e.isTrusted,pointer:e.pointerType,
    x:e.clientX,y:e.clientY,tag:e.target.tagName}),{capture:true,passive:true});
});

function inspect(){
  const app=document.querySelector('#app');
  const bar=document.querySelector('.ap-tabs'),keyboard=document.querySelector('.ap-keyboard');
  const visible=el=>!!el&&!el.hidden&&el.getBoundingClientRect().height>0&&getComputedStyle(el).visibility==='visible';
  const field=app.querySelector('input[aria-label="Search cards or binders"]');
  const surface=app.querySelector('canvas');
  const buttons=[...app.querySelectorAll('button[aria-label],input[aria-label],textarea[aria-label]')];
  return {
    labels:[...app.querySelectorAll('[aria-label]')].map(el=>el.ariaLabel).filter(Boolean),
    actions:buttons.map(el=>el.ariaLabel),keyboard:visible(keyboard)?keyboard.dataset.mode:null,
    query:field?.value,focused:!!field&&document.activeElement===field,
    selected:visible(bar)?bar.querySelector('[aria-selected=true]')?.ariaLabel:null,
    material:visible(bar)&&bar.dataset.iosSampled==='true'&&getComputedStyle(bar).backdropFilter.includes('url('),
    font:document.documentElement.dataset.appFont,
    sf:[...document.fonts].some(f=>f.family.includes('AppPath SF Pro')&&f.status==='loaded'),
    canvas:[surface?.width,surface?.height],width:document.documentElement.scrollWidth,
    renderer:window.__swiftuiwebGL?.using,paintErrors:window.__swiftuiwebGL?.errors||[],
    hits:buttons.map(node=>{
      const r=node.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);
      const top=document.elementFromPoint(x,y);
      return {name:node.ariaLabel,x,y,hit:top?.tagName,disabled:node.matches(':disabled,[aria-disabled=true]'),
        reachable:visible(node)&&r.width>0&&!!top&&(node.contains(top)||top.tagName==='CANVAS'&&app.contains(top))};
    })
  };
}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sameLabels=(a,b)=>equal([...a].sort(),[...b].sort());
function matches(id,state){
  if(!state.sf||state.font!=='sf-pro'||state.selected&&!state.material)return false;
  const c=byId.get(id);
  if(c)return state.selected===null&&state.keyboard==='abc'&&state.query===c.query&&
    signature(state.query,state.labels,state.hits)===c.key&&state.labels.includes('Search Cards');
  const expected=ref.get(id);
  return expected&&expected.selected===state.selected&&expected.keyboard===state.keyboard&&
    expected.query===state.query&&sameLabels(expected.labels,state.labels);
}
const clean=()=>{
  assert.deepEqual(checks.blocked,[]);
  assert.deepEqual(checks.errors,[]);
};
async function settled(id,retryField=false){
  const start=Date.now();
  let last;
  do{
    clean();
    const s=await page.evaluate(inspect);
    if(matches(id,s)&&last&&equal(last.labels,s.labels)&&equal(last.hits,s.hits)&&last.keyboard===s.keyboard){
      assert.deepEqual(s.paintErrors,[]);
      assert.deepEqual(s.canvas,[804,1748]);
      assert.equal(s.width,402);
      return s;
    }
    // On a busy test host focus can arrive after keyboard.js's 600 ms
    // pointer window. Only retry a tap on the unchanged empty input.
    if(retryField&&Date.now()-start>5000&&matches('uikit-search',s)&&last&&
      equal(last.labels,s.labels)&&equal(last.hits,s.hits))return s;
    if(Date.now()-start>65000)throw Error('Could not verify '+id+' '+JSON.stringify(
      {query:s.query,keyboard:s.keyboard,selected:s.selected,labels:s.labels.slice(0,12)}));
    last=s;
    await page.waitForTimeout(110);
  }while(true);
}

const targets=(hits,name)=>{
  const matches=hits.filter(t=>t.name===name);
  assert.equal(matches.length,1,'Nonunique control '+name);
  const [t]=matches;
  assert(!t.disabled&&t.reachable&&t.x>=0&&t.y>=0&&t.x<402&&t.y<874,'Inaccessible '+name);
  return t;
};
let active='startup';
async function touchAt(name,state,shot){
  const hit=targets(state.hits,name);
  const index=await page.evaluate(()=>window.__searchWalkTouches.length);
  if(shot){
    const point=targets(shot.hits,name);
    assert(Math.hypot(hit.x-point.x,hit.y-point.y)<=1,'Target moved after capture '+name);
  }
  await page.touchscreen.tap(hit.x,hit.y);
  const touch=await page.evaluate(i=>window.__searchWalkTouches.slice(i),index);
  assert.equal(touch.length,1);
  assert(touch[0].trusted&&touch[0].pointer==='touch');
  assert(Math.hypot(touch[0].x-hit.x,touch[0].y-hit.y)<=1);
  return {...hit,touch:touch[0]};
}
async function tap(from,name,to,state,shot){
  for(let attempt=0;attempt<=2;attempt++){
    assert(matches(from,state),'Wrong starting state '+from);
    const actual=await touchAt(name,state,shot);
    const editing=from==='uikit-search'&&name===inputName&&to===all;
    const next=await settled(to,editing&&attempt<2);
    if(editing&&matches(from,next)){
      checks.issues.push({at:active,from,message:'Keyboard stayed closed. Tapped the same field again.',
        attempt:attempt+1,focused:next.focused,...actual});
      state=next;
      continue;
    }
    const target=checks.targets.push({from,to,...actual})-1;
    checks.events.push({from,to,kind:'tap',target});
    return next;
  }
  throw Error('Could not focus the search field');
}
async function fill(c,state){
  assert(matches(all,state));
  if(!c.query)return state;
  await page.locator('#app input[aria-label="Search cards or binders"]').fill(c.query);
  const result=await settled(c.id);
  checks.events.push({from:all,to:c.id,kind:'fill',name:inputName,value:c.query});
  return result;
}
async function capture(c){
  await page.waitForTimeout(380);
  const s=await settled(c.id);
  assert(s.focused);
  for(const {name} of destinations(c))targets(s.hits,name);
  const tree=await page.locator('#app').ariaSnapshot();
  const bytes=await page.screenshot({scale:'css',timeout:95000});
  assert.equal(bytes.readUInt32BE(16),402);
  assert.equal(bytes.readUInt32BE(20),874);
  const digest=hash(bytes);
  assert(!checks.visits.some(v=>v.digest===digest),'Duplicate image '+c.id);
  const after=await settled(c.id);
  assert.deepEqual(s.hits,after.hits);
  assert.deepEqual(s.labels,after.labels);
  clean();
  write(c.id+'.png',bytes);
  const visit={id:c.id,digest,tree,...s,baseline:c.baseline,resultLabels:c.rows.map(r=>r.name),
    eventCount:checks.events.length,back:home};
  checks.visits.push(visit);
  return visit;
}
const save=()=>write('checks.json',checks);
try{
  await page.goto(entry.href,{waitUntil:'domcontentloaded',timeout:150000});
  await page.locator('#app [aria-label="Search Cards"]').waitFor({state:'attached',timeout:130000});
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  let state=await settled(home);
  checks.events.push({kind:'start',to:home});
  for(const c of model.cases){
    let visit=checks.visits.find(v=>v.id===c.id);
    let editing=false;
    for(const a of destinations(c)){
      if(checks.links.some(l=>l.from===c.id&&l.name===a.name))continue;
      active=c.id+' → '+a.name;
      if(!editing){
        state=await tap(home,'Search Cards','uikit-search',state);
        state=await tap('uikit-search',inputName,all,state);
      }
      state=await fill(c,state);
      if(!visit){
        visit=await capture(c);
        state=await settled(c.id);
      }
      state=await tap(c.id,a.name,a.to,state,visit);
      const target=checks.targets.length-1;
      const {x,y}=checks.targets[target];
      editing=a.kind==='clear';
      if(editing)assert(state.focused,'Clear lost focus');
      if(a.kind==='result')state=await tap(a.to,'‹ Back',home,state);
      checks.links.push({from:c.id,to:a.to,x,y,label:a.label,name:a.name,kind:a.kind,target});
      clean();
      save();
    }
    console.log('OK',c.id,checks.visits.length+'/'+model.lists,'lists',checks.links.length,'buttons');
  }
  assert.equal(checks.visits.length,model.lists);
  assert.equal(checks.links.length,119);
  assert(matches(home,state));
  assert.deepEqual(await context.cookies(),[]);
  clean();
  checks.gates=['Each predicted list was captured with SF Pro and the keyboard open.',
    'Every result reached the expected binder and returned to Home.',
    'Clear retained keyboard focus and Cancel returned to Home.',
    'Each tap matched a visible control and a trusted pointer event.'];
  write('screens.json',model.cases.map(screen));
  console.log('PASS',checks.visits.length,'lists',checks.links.length,'list buttons',checks.targets.length,'total taps');
}catch(e){
  const now=await page.evaluate(inspect).catch(()=>null);
  checks.failures.push({at:active,message:e.message.slice(0,350),labels:now?.labels,keyboard:now?.keyboard});
  console.error('Failed',active,checks.failures.at(-1));
  throw e;
}finally{
  save();
  await browser.close();
}
