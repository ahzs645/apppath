// Exercise the optional SwiftAnywhere file from the portable comparison.
import { createServer } from 'node:http';
import { createReadStream,mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium,webkit } from 'playwright-core';
import {pathToFileURL} from 'node:url';
import {observeMaps,waitForMap} from '../pgmaps/map-ready.js';
import { chromePath } from '../../../src/runtimes/web.js';

const glass=process.argv.includes('--glass');
const phone=glass && process.argv.includes('--mobile');
const preview=process.env.PREVIEW_URL;
const disk=process.argv.includes('--disk');
const wk=process.argv.includes('--webkit');
const file=process.env.LAB_FILE || (glass?'dist/AppPath-Glass.html':'dist/AppPath-lab.html');
const name=glass||process.env.APPPATH_PRIVATE_REFERENCE==='1'?'TCGer-SF.html':'TCGer-local.html';
const companion=process.env.APP_FILE || 'dist/'+name;
const out=process.env.PORTABLE_OUT || (glass?'dist/new/reference/project':'dist/portable');
mkdirSync(out,{recursive:true});
let available=true;
const server=createServer((req,res)=>{
  const url=req.url.split('?')[0];
  if(url==='/favicon.ico'){res.writeHead(204);res.end();return}
  const path=url==='/'?file:url==='/'+name && available?companion:null;
  if(!path){res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
  createReadStream(path).pipe(res);
});
const browser=await (wk?webkit:chromium).launch({...(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader']}),
  ...(glass && process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})});
const wide=glass?{width:1240,height:1130}:{width:1410,height:1040};
const p=await browser.newPage({viewport:phone?{width:390,height:844}:wide,hasTouch:true});
if(glass)await observeMaps(p,true);
const errors=[];
p.on('pageerror',error=>errors.push(error.message.slice(0,154)));
p.setDefaultTimeout(45000);
const slot=p.locator(glass?'#right':'.slot').first();
const badge=slot.locator(glass?'figcaption span':'.badge');
const frame=slot.frameLocator('iframe[data-build]');
const shot=async name=>p.screenshot({path:out+'/'+name+'.png'});
const running=async()=>{
  await slot.locator('iframe[data-build=running]').waitFor({timeout:90000});
  assert.equal(await badge.innerText(),'Live');
  const size=await frame.locator('.sc-screen').evaluate(el=>[el.offsetWidth,el.offsetHeight]);
  assert.deepEqual(size,[402,874]);
  assert.equal(await frame.locator('.sc-toolbar').count(),0);
  await p.waitForTimeout(1650);
};
async function verify(expected){
  const surface=frame.locator('.sc-screen');
  await surface.evaluate((el,text)=>new Promise((resolve,reject)=>{
    const start=performance.now();
    const check=()=>{
      const labels=(window.__scHost?.list?.ops||[]).flatMap(op=>op.lines?.map(l=>l.s)||[]);
      if(text.every(t=>labels.includes(t)))return resolve();
      if(performance.now()-start>20000)return reject(Error('Missing app labels '+text));
      setTimeout(check,160);
    };
    check();
  }),expected);
  await p.waitForTimeout(570);
}
try {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url=preview||(disk?pathToFileURL(file).href:'http://127.0.0.1:'+server.address().port+'/');
  if(!glass)await p.route(/^https?:/,r=>r.request().url().startsWith(url)?r.continue():r.abort());
  await p.goto(url+(phone?'?tcger=project&focus=1':glass?'?tcger=project&size=1':'?compare=project'),{waitUntil:'domcontentloaded',timeout:120000});
  if(!glass&&await slot.locator('.mode').inputValue()!=='project')await p.locator('[data-preset=project]').click();
  await running();
  const names=['Dashboard','Favorites Binder','Trade Binder','Home','Collections','Wishlists','Settings','Scan'];
  await verify(names);
  if(phone){
    assert.equal(await p.locator('html').getAttribute('data-phone'),'right');
    assert.equal(await p.locator('html').getAttribute('data-expanded'),'true');
    assert.equal(await p.locator('#left').isVisible(),false);
    assert.equal(await p.locator('#active-name').innerText(),'TCGer');
    await shot('project-direct');
    await p.locator('#exit').tap();
    if(!disk)assert.equal(new URL(p.url()).searchParams.has('focus'),false);
    assert.equal(await p.locator('#type').isDisabled(),true);
    await p.setViewportSize(wide);
  }
  const other=p.locator(glass?'#left':'.slot').last().frameLocator('iframe');
  if(glass){
    await other.getByLabel(/Explorer\. .*results/).first().waitFor();
    const loaded=await waitForMap(other);
    console.log('Map content',loaded);
    if(loaded)assert(loaded.some(m=>m.ready&&m.overlays>0));
  }else await other.locator('[aria-label="First editions"]').waitFor({state:'attached'});
  await shot('project');
  const box=await frame.locator('.sc-screen').boundingBox();
  await p.touchscreen.tap(box.x+box.width*122/402,box.y+box.height*481/874);
  await verify(['Favorites Binder','Black Lotus','List','Grid']);
  await shot('project-binder');
  await p.setViewportSize({width:390,height:844});
  const pickerButtons=p.locator(glass?'.phone-choice button':'#phones button');
  if(glass)await pickerButtons.last().tap();
  await shot('project-mobile');
  assert(await p.evaluate(()=>innerWidth===document.documentElement.scrollWidth));
  await (glass?pickerButtons.first():pickerButtons.last()).tap();
  assert.equal(await slot.isVisible(),false);
  await (glass?pickerButtons.last():pickerButtons.first()).tap();
  await verify(['Black Lotus']);
  await p.setViewportSize(wide);
  if(glass){
    await p.locator('#build').selectOption('uikit');
    await slot.frameLocator('iframe').locator('[aria-label="First editions"]').waitFor({state:'attached'});
  }else{
    await p.locator('#captures').click();
    await slot.locator('img').waitFor();
  }
  if(!disk&&!preview){
  available=false;
  if(glass)await p.locator('#build').selectOption('project');
  else await p.locator('#captures').click();
  await slot.locator('.build-message .action').waitFor();
  assert.equal(await badge.innerText(),'Local file');
  await shot('project-missing');
  const picker=slot.locator('input[type=file]');
  await picker.setInputFiles({name,mimeType:'text/html',buffer:Buffer.from('<html></html>')});
  await slot.getByText('Choose the '+name,{exact:false}).waitFor();
  assert.equal(await slot.locator('iframe').count(),0);
  await picker.setInputFiles(companion);
  await running();
  await verify(names);
  await shot('project-picked');
  }
  assert.deepEqual(errors,[]);
  console.log('OK companion, five tabs, binder opened, phone switch',preview?'preview':disk?'from disk':'fallback, rejected wrong file and loaded verified file');
}catch(error){
  console.error(errors);
  console.error('Current:',await badge.innerText({timeout:500}).catch(()=>''),await slot.locator('.build-message p').textContent({timeout:500}).catch(()=>''));
  await shot('project-failed').catch(()=>{});
  throw error;
}finally{
  await browser.close();server.close();
}
