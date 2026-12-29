// A destination link plays the same plan the command-line tool exports.
// Nothing in these tests launches the live app or permits a remote request.
import {chromium,webkit} from 'playwright-core';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromePath} from '../../../../src/runtimes/web.js';
import planner from './tap-plan.cjs';
const wk=process.argv.includes('--webkit');
const origin=new URL(process.env.PREVIEW_URL||'http://127.0.0.1:4832/');
assert(['127.0.0.1','localhost','[::1]'].includes(origin.hostname));
const out=process.env.WALK_TEST_OUT||'dist/new/walk/route-'+(wk?'wk':'chrome');
mkdirSync(out,{recursive:true});
const browser=await (wk?webkit:chromium).launch(
  wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath()});
const page=await browser.newPage({viewport:{width:1320,height:960},hasTouch:true});
page.setDefaultTimeout(125000);
const errors=[],report={};
const book=origin.href+'AppPath-Views.html';
page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',r=>{
  const url=r.request().url();
  if(url.startsWith(book)||/^(blob:|data:)/.test(url))return r.continue();
  errors.push('Unexpected request');
  return r.abort();
});
const $=s=>page.locator(s);
const capture=key=>page.screenshot({path:out+'/'+key+'.png',fullPage:true,timeout:52000});
const goal='uikit-preview-counter';
const ready=async (id,position=0)=>page.waitForFunction(({id,position})=>
  document.querySelector('#entries [aria-current=true]')?.dataset.id===id&&
  document.querySelector('#screen')?.naturalHeight>570&&
  (!position||Number(document.querySelector('#progress').value)===position),{id,position});
const fast=()=>$('#speed').evaluate(e=>{
  if(!e.querySelector('option[value="90"]'))e.append(new Option('Fast','90'));
  e.value='90';
});
try{
  await page.goto(book+'#route='+goal,{waitUntil:'domcontentloaded'});
  const {rows,taps}=await page.evaluate(()=>{
    const {rows,taps}=JSON.parse(document.querySelector('#manifest').textContent);
    return {rows,taps};
  });
  const tree=planner.routeTree(taps,'uikit-home'),path=tree(goal);
  assert(path.steps.length>10);
  assert.equal(path.steps.at(-1).action.steps[0].kind,'scroll');
  await ready('uikit-home',1);
  assert.equal(await $('#tap-scope').isHidden(),true);
  assert.equal(await $('#trace').innerText(),'Exit route');
  assert.equal(await $('#play').getAttribute('aria-pressed'),'false');
  assert.equal(await $('#progress').getAttribute('max'),String(path.ids.length));
  await capture('start');
  await $('#tap-links button[data-to="'+path.ids[1]+'"]').first().click();
  await ready(path.ids[1],2);
  await $('#tap-retrace').click();
  await ready(path.root,1);
  await $('#progress').evaluate(e=>{e.value='5';e.dispatchEvent(new Event('input',{bubbles:true}))});
  await ready(path.ids[4],5);
  assert.equal(new URL(page.url()).hash,'#route='+goal);
  await capture('step-five');
  await $('#next').click();
  await ready(path.ids[5],6);
  await $('#prev').click();
  await ready(path.ids[4],5);
  await $('#play').focus();
  await page.keyboard.press('End');
  await ready(goal,path.ids.length);
  assert.match(await $('#tap-route').innerText(),/^Arrived/);
  await $('#trace').click();
  await ready(goal);
  assert.equal(new URL(page.url()).hash,'#'+goal);
  assert.match(await $('#trace').innerText(),/^Play from Home/);
  await capture('destination');
  await fast();
  await page.evaluate(()=>{
    window.stops=[];
    new MutationObserver(()=>window.stops.push(document.querySelector('#entries [aria-current=true]')?.dataset.id))
      .observe(document.querySelector('#title'),{childList:true});
  });
  await $('#trace').click();
  await page.waitForFunction(()=>document.querySelector('#tap-route').textContent.startsWith('Arrived')&&
    document.querySelector('#play').ariaPressed==='false'&&window.stops.length>1,null,{timeout:300000});
  assert.deepEqual(await page.evaluate(()=>window.stops),path.ids);
  report[goal]=path.ids.length;
  console.log('Arrived',goal,path.steps.length,'transitions');
  const query='uikit-search-card';
  await page.goto(book+'#route='+query);
  await ready('uikit-home',1);
  await $('#progress').evaluate(e=>{e.value=String(+e.max-1);e.dispatchEvent(new Event('input'))});
  await ready('uikit-search-typing',tree(query).steps.length);
  assert.match(await $('#tap-route').innerText(),/twi/);
  await $('#tap-links select').selectOption(query);
  await ready(query,tree(query).ids.length);
  assert.equal(new URL(page.url()).hash,'#route='+query);
  report[query]=tree(query).ids.length;
  const menu='extra-network-structure';
  if(taps['extra-network-sitetype']?.some(s=>s.to===menu&&s.listOnly)){
    const first='extra-key-network-sites';
    const path=planner.routeTree(taps,first)(menu);
    assert(path);
    await page.goto(book+'#route='+menu);
    await ready(first,1);
    const picking=path.ids.indexOf('extra-network-band')+1;
    assert(picking>1);
    await $('#progress').evaluate((e,n)=>{e.value=String(n);e.dispatchEvent(new Event('input'))},picking);
    await ready('extra-network-band',picking);
    const list=$('#tap-links details').first();
    await list.locator('summary').click();
    assert.match(await list.innerText(),/ArrowDown × 20/);
    assert.match(await list.innerText(),/Escape/);
    assert.equal(await $('#tap-points button:visible').count(),0);
    await capture('network-menu');
    await $('#tap-links button[data-to="extra-network-sitetype"]').click();
    await ready('extra-network-sitetype',picking+1);
    await $('#next').click();
    await ready(menu,path.ids.length);
    await $('#trace').click();
    assert.match(await $('#trace').innerText(),/Play from view 2/);
    report[menu]=path.ids.length;
  }
  await page.setViewportSize({width:360,height:780});
  const chapter=rows.find(r=>r.chapter===2&&planner.routeTree(taps,r.parent+'--chapter-1')(r.id));
  assert(chapter);
  for(const [from,to] of [[chapter.parent+'--chapter-1',chapter.id],['project-dashboard','project-search']]){
    const item=planner.routeTree(taps,from)(to);
    assert(item,to);
    await page.goto(book+'#route='+to);
    await ready(from,1);
    await $('#progress').evaluate(e=>{e.value=e.max;e.dispatchEvent(new Event('input'))});
    await ready(to,item.ids.length);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await capture('phone-'+item.root);
    report[to]=item.ids.length;
    await $('#trace').click();
    await ready(to);
    await $('#speed').selectOption('10000');
    await $('#trace').evaluate(el=>el.scrollIntoView({block:'center'}));
    assert(await page.evaluate(()=>document.querySelector('#frame').getBoundingClientRect().top<0));
    await $('#trace').click();
    await ready(from,1);
    assert(await page.evaluate(()=>{
      const box=document.querySelector('#frame').getBoundingClientRect();
      return box.top>=0&&box.bottom<=innerHeight;
    }),'The route must be visible when started below the phone');
    await $('#play').click();
  }
  await page.goto(book+'#route=sample-chats');
  await ready('sample-chats');
  assert(await $('#trace').isHidden());
  assert.equal(await $('#mount iframe').count(),0);
  assert.deepEqual(errors,[]);
  writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
  console.log('OK',report);
}catch(e){
  console.error(errors,await page.evaluate(()=>[location.hash,document.querySelector('#title')?.textContent,
    document.querySelector('#tap-route')?.textContent]).catch(()=>null));
  await capture('failed').catch(()=>{});
  throw e;
}finally{await browser.close()}
