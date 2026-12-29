// Use a new persistent browser profile, including a real restart. Keep
// captures on loopback and refuse any request for a live app or remote URL.
import {chromium,webkit} from 'playwright-core';
import {mkdtempSync,mkdirSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {chromePath} from '../../../../src/runtimes/web.js';
const wk=process.argv.includes('--webkit');
const origin=new URL(process.env.PREVIEW_URL||'http://127.0.0.1:4832/');
assert(['localhost','127.0.0.1','[::1]'].includes(origin.hostname));
const out=process.env.WALK_TEST_OUT||'dist/new/walk/resume-'+(wk?'wk':'chrome');
mkdirSync(out,{recursive:true});
const book=origin.href+'AppPath-Views.html';
const profile=mkdtempSync(join(tmpdir(),'review-actions-'));
let context,page,failImage=false;
const errors=[];
const $=s=>page.locator(s);
const capture=key=>page.screenshot({path:join(out,key+'.png'),fullPage:true,timeout:80000});
const history=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('walk-v1-history')).action);
async function ready(id){
 await page.waitForFunction(id=>{
  const image=document.getElementById('screen');
  return document.querySelector('#entries [aria-current=true]')?.dataset.id===id&&image?.complete&&
    image.naturalHeight>500&&!document.getElementById('tap-choices').hidden;
 },id);
}
async function launch(){
 context=await (wk?webkit:chromium).launchPersistentContext(profile,{
   executablePath:wk?process.env.WEBKIT_PATH:chromePath(),
   viewport:{width:1280,height:950},hasTouch:true,acceptDownloads:true
 });
 page=context.pages()[0]||await context.newPage();
 page.setDefaultTimeout(170000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{
   const url=r.request().url();
   if(url.startsWith(book+'?image=')&&failImage){failImage=false;return r.abort()}
   if(url.startsWith(book)||/^(data|blob):/.test(url))return r.continue();
   errors.push('Unexpected request '+new URL(url).origin);
   return r.abort();
 });
 await page.goto(book+'#taps=uikit-home',{waitUntil:'domcontentloaded'});
 await ready('uikit-home');
}
try{
 await launch();
 const {home,total,keys,chosen,binder}=await page.evaluate(()=>{
   const {rows,taps,tapKeys}=JSON.parse(document.getElementById('manifest').textContent);
   const home=taps['uikit-home'];
   const keys=rows.filter(r=>r.build==='uikit').flatMap(r=>tapKeys[r.id]||[]);
   return {home,total:keys.length,keys,chosen:tapKeys['uikit-home'],binder:home.findIndex(t=>t.label==='Binders')};
 });
 assert(binder>=0&&total>100);
 const parallel=home.findIndex((s,i)=>s.to===home[binder].to&&i!==binder);
 assert(parallel>=0);
 const first=chosen[binder];
 assert(await $('#tap-remaining').isHidden());
 // A missing picture must not be counted, even if its target was selected.
 failImage=true;
 await $('#tap-links button').nth(binder).click();
 await $('#lost').waitFor({state:'visible'});
 assert.deepEqual(await history(),[]);
 await page.goto(book+'#taps=uikit-home');
 await ready('uikit-home');
 await $('#tap-links button').nth(binder).click();
 await ready(home[binder].to);
 assert.deepEqual(await history(),[first]);
 await $('#tap-retrace').click();
 await ready('uikit-home');
 await $('#tap-all').check();
 await $('#progress').evaluate(e=>{e.value=e.max;e.dispatchEvent(new Event('input'))});
 assert.deepEqual(await history(),[first]);
 await context.close();
 context=null;
 await launch();
 assert.deepEqual(await history(),[first]);
 assert.match(await $('#tap-remaining').innerText(),new RegExp(String(total-1)));
 await capture('restored');
 await $('#speed').selectOption('10000');
 await $('#tap-remaining').click();
 await $('#play').click();
 assert.equal(await $('#play').getAttribute('aria-pressed'),'false');
 const [file]=await Promise.all([page.waitForEvent('download'),$('#tap-download').click()]);
 const {playback,views}=JSON.parse(readFileSync(await file.path(),'utf8'));
 assert.equal(playback.filter(s=>s.action).length,total-1);
 assert.equal(views.reduce((n,v)=>n+v.actions.length,0),total-1);
 const fromHome=playback.filter(s=>s.from==='uikit-home'&&s.action);
 assert(!fromHome.some(s=>s.number===binder+1));
 assert(fromHome.some(s=>s.number===parallel+1));
 assert.deepEqual(await history(),[first]);
 // Exercise the last two parallel taps without replaying the whole graph.
 const left=[first,chosen[parallel]];
 await page.evaluate(({keys,left})=>{
    localStorage.setItem('walk-v1-history',JSON.stringify({action:[...keys.filter(k=>!left.includes(k)),'stale']}));
 },{keys,left});
 await page.reload({waitUntil:'domcontentloaded'});
 await $('#tap-remaining').waitFor();
 assert.equal((await history()).includes('stale'),false);
 assert.match(await $('#tap-remaining').innerText(),/2 actions/);
 await $('#speed').evaluate(e=>{e.append(new Option('Fast','250'));e.value='250'});
 await $('#tap-remaining').click();
 await page.waitForFunction(()=>document.getElementById('tap-remaining').disabled&&
   document.getElementById('play').getAttribute('aria-pressed')==='false');
 assert.deepEqual(new Set(await history()),new Set(keys));
 assert.match(await $('#tap-route').innerText(),/2 of 2 actions/);
 await capture('completed');
 await $('#help').click();
 assert.match(await $('#action-history').innerText(),new RegExp('^'+total+' of '));
 await $('#forget').click();
 await $('#confirm-forget').click();
 assert.deepEqual(await history(),[]);
 await $('#about .close').click();
 assert(await $('#tap-remaining').isHidden());
 assert.deepEqual(errors,[]);
 console.log('Restored one action after restart and reviewed the last two of',total);
}catch(error){
 console.error(errors,await page?.evaluate(()=>[location.hash,document.querySelector('#tap-route')?.textContent,
   document.querySelector('#tap-remaining')?.textContent]).catch(()=>null));
 await capture('failed').catch(()=>{});
 throw error;
}finally{
 await context?.close();
 rmSync(profile,{recursive:true,force:true});
}
