// Replay interactions that aren't a single navigation tap. Both ends must
// match the saved app and its picture. No action below accepts external data.
import {chromium} from 'playwright-core';
import {readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {decode} from 'fast-png';
import {chromePath} from '../../../../src/runtimes/web.js';
import {hash,keyboardRimErrors} from './uikit-search-model.js';
import {isDeepStrictEqual as same} from 'node:util';

const root=resolve(process.env.WALK_OUT||'dist/new/walk');
const out=join(root,'uikit-transitions');
mkdirSync(out,{recursive:true,mode:0o700});
const fixture=readFileSync(join(root,'uikit/checks.json'));
const baseline=JSON.parse(fixture);
const byId=new Map(baseline.visits.map(row=>[row.id,row]));
assert.deepEqual([baseline.errors,baseline.failures,baseline.blocked],[[],[],[]]);
assert.equal(baseline.font,'sf-pro');
const start=new URL('lab/tcger-ios/',process.env.PAGES_URL||'http://127.0.0.1:4683/');
assert(['127.0.0.1','localhost','[::1]'].includes(start.hostname));
const browser=await chromium.launch({executablePath:chromePath(),args:['--enable-unsafe-swiftshader']});
const errors=[];
const ctx=await browser.newContext({viewport:baseline.viewport,deviceScaleFactor:2,hasTouch:true,
  locale:'en-CA',colorScheme:'light',permissions:[],serviceWorkers:'block'});
ctx.setDefaultTimeout(95000);
await ctx.route('**/*',r=>{
  const req=r.request(),url=new URL(req.url());
  if((url.origin===start.origin||url.protocol==='data:')&&['GET','HEAD'].includes(req.method()))return r.continue();
  errors.push('External request blocked');
  return r.abort();
});
await ctx.routeWebSocket('**/*',s=>{errors.push('Socket blocked');return s.close()});
await ctx.addInitScript(()=>{
  const events=[];
  Object.defineProperty(window,'__traceEvents',{value:events});
  for(const type of ['pointerdown','pointerup','wheel','input','blur']){
    addEventListener(type,e=>events.push({type,trusted:e.isTrusted,x:e.clientX,y:e.clientY,
      pointer:e.pointerType,dx:e.deltaX,dy:e.deltaY,name:e.target.ariaLabel,value:e.target.value}),
      {capture:true,passive:true});
  }
});

let page,group,previous,steps;
const locator=name=>page.locator('[aria-label="'+name+'"]').first();
const key=name=>page.locator('.ap-keyboard button[data-key="'+name+'"]');
const settle=()=>page.waitForTimeout(740);
const find=async item=>{
  await item.waitFor({state:'attached'});
  const point=await item.evaluate(el=>{
    const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    const hit=document.elementFromPoint(x,y);
    if(!r.width||!r.height||el.matches(':disabled,[aria-disabled=true]'))return;
    if(!el.contains(hit)&&!(hit?.tagName==='CANVAS'&&el.closest('#app')?.contains(hit)))return;
    return {x:Math.round(x),y:Math.round(y)};
  });
  assert(point,'Missing or obstructed '+item);
  return point;
};
const mark=()=>page.evaluate(()=>window.__traceEvents.length);
async function witness(at,type,point,test=()=>true){
  await page.waitForFunction(({at,type})=>window.__traceEvents.slice(at).some(e=>e.type===type),
    {at,type},{timeout:14000});
  const events=await page.evaluate(at=>window.__traceEvents.slice(at),at);
  assert(events.some(e=>e.type===type&&e.trusted&&test(e)&&
    (!point||Math.hypot(point.x-e.x,point.y-e.y)<2)),
    'No matching trusted '+type+' for '+JSON.stringify(point)+' in '+JSON.stringify(events));
}
async function tap(name,item=locator(name)){
  const point=await find(item),at=await mark();
  await page.touchscreen.tap(point.x,point.y);
  await witness(at,'pointerdown',point,e=>e.pointer==='touch');
  steps.push({kind:'tap',name,...point});
  await page.waitForTimeout(350);
}
async function fill(name,value){
  const item=locator(name),point=await find(item),at=await mark();
  await item.fill(value);
  await witness(at,'input',null,e=>e.name===name&&e.value===value);
  assert.equal(await item.inputValue(),value);
  steps.push({kind:'fill',name,value,...point});
}
async function dismiss(name){
  const item=locator(name),point=await find(item),at=await mark();
  await item.blur();
  await witness(at,'blur',null,e=>e.name===name);
  await page.locator('.ap-keyboard').waitFor({state:'hidden'});
  steps.push({kind:'blur',name,...point});
}
async function wheel(x,y,dx,dy){
  const at=await mark();
  await page.mouse.move(x,y);
  await page.mouse.wheel(dx,dy);
  // Playwright sends wheel deltas in device pixels. Chromium reports
  // CSS pixels at this 2x scale, while the pointer position stays in CSS.
  const ratio=await page.evaluate(()=>devicePixelRatio);
  await witness(at,'wheel',{x,y},e=>Math.hypot(e.dx*ratio-dx,e.dy*ratio-dy)<.1);
  steps.push({kind:'scroll',x,y,dx:dx/ratio,dy:dy/ratio});
  await settle();
}
async function hold(point,name){
  const at=await mark();
  await page.mouse.move(point.x,point.y);
  await page.mouse.down();
  await witness(at,'pointerdown',point,e=>e.pointer==='mouse');
  steps.push({kind:'hold',name,...point});
}
async function slide(point,name){
  await page.mouse.move(point.x,point.y,{steps:7});
  steps.push({kind:'drag',name,...point});
}
async function lift(point,name){
  const at=await mark();
  await page.mouse.up();
  await witness(at,'pointerup',point,e=>e.pointer==='mouse');
  steps.push({kind:'release',name,...point});
}

function observe(){
  const app=document.querySelector('#app');
  const seen=el=>el&&!el.hidden&&el.getBoundingClientRect().height>0;
  const bar=document.querySelector('.ap-tabs'),kb=document.querySelector('.ap-keyboard');
  return {labels:[...app.querySelectorAll('[aria-label]')].map(el=>el.ariaLabel).filter(Boolean),
    keyboard:seen(kb)?kb.dataset.mode:null,held:bar?.dataset.iosAperture==='true',
    selected:seen(bar)?bar.querySelector('[aria-selected=true]')?.ariaLabel:null,
    query:app.querySelector('input[aria-label="Search cards or binders"]')?.value,
    font:document.documentElement.dataset.appFont,paintErrors:window.__swiftuiwebGL?.errors||[]};
}
function differences(bytes,expected,alternates){
  if(hash(bytes)===expected.digest)return 0;
  const ref=readFileSync(join(root,'uikit',expected.id+'.png'));
  assert.equal(hash(ref),expected.digest);
  const a=decode(bytes),b=decode(ref);
  if(expected.keyboard)return keyboardRimErrors(a,b,alternates);
  if(!expected.selected||a.width!==402||a.height!==874||a.width!==b.width||
     a.height!==b.height||a.channels!==b.channels)return Infinity;
  let errors=0;
  for(let i=0;i<a.data.length;i+=a.channels){
    let delta=0;
    for(let c=0;c<a.channels;c++)delta=Math.max(delta,Math.abs(a.data[i+c]-b.data[i+c]));
    if(!delta)continue;
    const y=Math.floor(i/(a.width*a.channels));
    if(y<786||y>856||delta>18||++errors>96)return Infinity;
  }
  return errors;
}
async function stop(key,label){
  const id='uikit-'+key,expected=byId.get(id);
  assert(expected,id);
  const until=Date.now()+85000;
  let actual;
  do{
    await settle();
    actual=await page.evaluate(observe);
    if(Object.keys(actual).every(k=>same(actual[k],expected[k])))break;
  }while(Date.now()<until);
  for(const [k,v] of Object.entries(actual))assert.deepEqual(v,expected[k],id+' '+k);
  const alternates=key==='keyboard-accents'?
    await page.locator('.ap-key-preview[data-alternates=true]').boundingBox():undefined;
  if(key==='keyboard-accents')assert(alternates?.width>250&&alternates.height<72);
  let picture,delta;
  for(let n=0;n<3;n++){
    picture=await page.screenshot({scale:'css'});
    delta=differences(picture,expected,alternates);
    if(Number.isFinite(delta))break;
    await settle();
  }
  assert.deepEqual(await page.evaluate(observe),actual,id+' changed during capture');
  assert.deepEqual(errors,[]);
  writeFileSync(join(out,group.name+'-'+id+'.png'),picture,{mode:0o600});
  const evidence={id,digest:expected.digest,observed:hash(picture),delta,alternates};
  group.captures.push(evidence);
  assert(Number.isFinite(delta),id+' differs from the saved view');
  if(previous){
    assert(label&&steps.length);
    group.moves.push({from:previous.id,to:id,before:previous.digest,after:expected.digest,label,steps});
  }
  console.log('OK',id,steps.length,'inputs',delta,'rim pixels');
  previous=evidence;
  steps=[];
}

const field='Search cards or binders',name='Binder Name',detail='Description (optional)';
const demo='Weekend trades',note='Ready for Saturday',twilight='Moon Twilight Magic Add';
const tab=n=>page.getByRole('tab',{name:n,exact:true});
async function edition(){
  await tap('Collections',tab('Collections'));
  await tap('New Binder');
  await tap(name);
  await stop('create-name');
  await fill(name,' FIRST    editions ');
  await dismiss(name);
  await stop('create-duplicate','Enter an existing name and dismiss the keyboard');
  await fill(name,demo);
  await tap(detail);
  await page.locator('.ap-keyboard').waitFor();
  await fill(detail,note);
  await stop('create-note','Rename the binder and add a description');
  await dismiss(detail);
  await tap('Teal');
  await stop('create-color','Dismiss the keyboard and choose Teal');
  await tap('Create');
  await stop('empty','Create');
  await tap('Add a sample card');
  await stop('samples','Add a sample card');
  await wheel(179,420,0,180);
  await stop('samples-scroll','Scroll down the picker');
  await wheel(179,420,0,-180);
  await stop('samples','Scroll to the first sample');
  const cards=(await page.locator('#app [aria-label]').evaluateAll(list=>list.map(b=>b.ariaLabel)))
    .filter(n=>n.endsWith(' Add'));
  assert.equal(cards.length,8);
  assert.equal(cards[0],twilight);
  await tap(twilight);
  await stop('added','Twilight');
  await tap('Home',tab('Home'));
  await stop('recalculated','Home');
  await tap(demo);
  await tap('Add card');
  await tap(twilight);
  await stop('duplicate','Open Weekend trades and add Twilight again');
  await tap('−');
  for(const [i,card] of cards.entries()){
    if(!i)continue;
    await tap('Add card');
    await locator(card).waitFor({state:'attached'});
    const box=await locator(card).boundingBox();
    if(box.y+box.height>846)await wheel(179,478,0,210);
    await tap(card);
    await page.waitForFunction(n=>document.querySelectorAll('#app [aria-label="+"]').length===n,i+1);
  }
  await stop('all-samples','Remove a copy and add the other seven cards');
  const top=(await page.locator('.ap-tabs').boundingBox()).y;
  for(let n=0;n<5;n++){
    const last=await locator('Flame').boundingBox();
    if(last.y+last.height<top)break;
    await wheel(179,451,0,290);
  }
  await stop('samples-end','Scroll to the last card');
  await tap('Collections',tab('Collections'));
  await stop('expanded-preview','Collections');
  await wheel(184,241,168,0);
  await stop('preview-counter','Scroll left across the preview');
}
async function recent(){
  await stop('home');
  await wheel(179,484,0,208);
  await stop('recent','Scroll down to Recent Binders');
  await wheel(179,484,0,-208);
  await stop('home','Scroll to the top');
}
async function tabs(){
  await stop('home');
  const center=async name=>{
    const rect=await tab(name).boundingBox();
    return {x:rect.x+rect.width/2,y:rect.y+rect.height/2};
  };
  const home=await center('Home'),end=await center('Settings');
  await hold(home,'Home');
  await slide({x:home.x+(end.x-home.x)*.68,y:home.y},'Toward Settings');
  await page.locator('.ap-tabs[data-ios-aperture=true] .ap-tab-lens[data-held=true]').waitFor();
  await stop('tab-drag','Hold Home and drag toward Settings');
  await slide(end,'Settings');
  await lift(end,'Settings');
  await stop('settings','Release over Settings');
}
async function search(){
  await tap('Search Cards');
  await tap(field);
  const visible=page.locator('.ap-keyboard:not([hidden])');
  // A retry is allowed only before the first saved stop in this group.
  // It is not a transition between any pair of reviewed images.
  if(!await visible.waitFor({state:'visible',timeout:5500}).then(()=>true,()=>false))
    await tap(field);
  await stop('search-typing');
  assert.equal(await locator(field).evaluate(el=>el.spellcheck),false);
}
async function accents(){
  await search();
  for(const k of ['p','o','k'])await tap(k,key(k));
  const e=await find(key('e'));
  await hold(e,'E');
  const glyph=page.locator('.ap-key-preview[data-alternates=true]').getByText('é',{exact:true});
  await glyph.waitFor();
  const b=await glyph.boundingBox();
  const end={x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)};
  await slide(end,'é');
  await stop('keyboard-accents','Enter “pok”, hold E and slide to é');
  await lift(end,'é');
  await stop('search-game','Release over é');
}
async function layouts(){
  await search();
  await fill(field,'comet');
  await stop('search-empty','Type “comet”');
  for(const [button,k,view,label] of [
    ['Numbers or letters','2','numbers','Switch to 123 and enter 2'],
    ['Change layout','#','symbols','Switch to symbols and enter #'],
    ['Emoji','😀','emoji','Open Emoji and enter 😀']]){
    await tap(button,key(button));
    await tap(k,key(k));
    await stop('keyboard-'+view,label);
  }
}
let failures=0;
const cases={recent,tabs,accents,layouts,edition};
const requested=process.argv.slice(2);
for(const name of requested)assert(Object.hasOwn(cases,name));
try{
 for(const [name,play] of Object.entries(cases)){
  if(requested.length&&!requested.includes(name))continue;
  errors.length=0;
  previous=null;
  steps=[];
  page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message.slice(0,140)));
  page.on('response',res=>{if(res.status()>=400)errors.push(res.status())});
  group={name,baseline:hash(fixture),captures:[],moves:[],errors};
  console.log('Opening',name);
  try{
    await page.goto(start.href,{waitUntil:'domcontentloaded'});
    await locator('Overview').waitFor({state:'attached'});
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    await play();
    await page.close();
    assert.deepEqual(errors,[]);
    group.ok=true;
  }catch(e){
    group.error=e.message.slice(0,500);
    console.error(name,'failed',e.stack.slice(0,720));
    failures++;
    if(!page.isClosed()){
      await page.screenshot({path:join(out,name+'-unexpected.png'),scale:'css'}).catch(()=>{});
      await page.close();
    }
  }
  const path=join(out,name+'.json');
  writeFileSync(path+'.next',JSON.stringify(group,null,2)+'\n',{mode:0o600});
  renameSync(path+'.next',path);
 }
}finally{await browser.close()}
if(failures)process.exitCode=1;
