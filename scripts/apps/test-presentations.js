// Runs the real PGMaps pickers and the invalid-link paths of Mini maps.
// All requests to external files, downloads and writes are disabled.
import {chromium,webkit} from 'playwright-core';
import {mkdirSync,writeFileSync} from 'node:fs';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {chromePath} from '../../src/runtimes/web.js';
import assert from 'node:assert/strict';
const wk=process.argv.includes('--webkit');
const base=new URL('lab/pgmaps-uikit/',process.env.PAGES_URL||'http://127.0.0.1:4677/');
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const folder=process.env.APPPATH_HOST_OUT;
const out=process.env.PANELS_OUT;
if(out)mkdirSync(out,{recursive:true});
const browser=await(wk?webkit:chromium).launch({
 ...(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader']}),
 ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'localhost,127.0.0.1'}}:{})
});
const page=await browser.newPage({viewport:{width:402,height:874},permissions:[],colorScheme:'light',hasTouch:true});
const failures=[];
page.on('pageerror',e=>failures.push(e.message.slice(0,120)));
page.on('dialog',async d=>{failures.push('Browser '+d.type());await d.dismiss()});
page.setDefaultTimeout(75000);
await page.route('**/*',r=>{
 const req=r.request(),url=new URL(req.url());
 if(!['HEAD','GET','OPTIONS'].includes(req.method())||url.hostname==='example.invalid'){
   failures.push(url.origin);
   return r.abort();
 }
 if(req.isNavigationRequest()&&url.origin!==base.origin)return r.abort();
 if(folder&&url.origin===base.origin&&/^\/lab\/mobile\/(device.css|uikit.js)$/.test(url.pathname))
    return r.fulfill({path:resolve(folder,url.pathname.slice(5))});
 return r.continue();
});
const visit=id=>page.goto(new URL('?page='+id,base).href,{waitUntil:'domcontentloaded'});
const find=name=>page.getByTestId(name);
const keys=async name=>page.keyboard.press(name);
const snap=async name=>{
 await page.waitForTimeout(520);
 if(out)await page.screenshot({path:out+'/'+name+'.png'});
};
const panel=page.getByRole('alertdialog');
try{
 await visit('library');
 const opener=find('library-kind');
 await opener.waitFor();
 await snap('library');
 await opener.tap();
 const menu=page.getByRole('menu',{name:'Kind'});
 await menu.waitFor();
 const options=menu.getByRole('menuitemradio');
 assert(await options.count()>1);
 assert.equal((await menu.locator('[aria-checked=true]').innerText()).trim(),'Every kind');
 await snap('kinds');
 const rect=await menu.boundingBox();
 assert(rect.y>=50&&rect.x>=8&&rect.x+rect.width<=394&&rect.y+rect.height<=849);
 await keys('ArrowDown');
 const second=await options.nth(1).innerText();
 assert(await options.nth(1).evaluate(el=>el===document.activeElement));
 await keys('Enter');
 await menu.waitFor({state:'hidden'});
 assert.equal(await opener.innerText(),second);
 await opener.tap();
 await menu.waitFor();
 await keys('Escape');
 await menu.waitFor({state:'hidden'});
 assert(await opener.isVisible());
 assert.equal(await opener.innerText(),second);
 await opener.tap();
 await options.first().tap();
 assert.equal(await opener.innerText(),'Every kind');
 console.log('Picker, checkmark, Escape, keyboard and touch passed');
 await visit('mini');
 const field=find('mini-app-url');
 await field.waitFor();
 const download=find('mini-app-download');
 await field.fill('not-a-link');
 await download.tap();
 await panel.waitFor();
 assert.match(await panel.innerText(),/Cannot open mini map/);
 await snap('error');
 await panel.getByRole('button',{name:'OK'}).tap();
 await panel.waitFor({state:'hidden'});
 await field.fill('https://example.invalid/demo.zip');
 for(const action of ['Escape','Cancel']){
   await download.tap();
   await panel.waitFor();
   assert.match(await panel.innerText(),/Open a local ZIP\?/);
   assert.match(await panel.innerText(),/cannot download links/);
   assert.equal(await panel.getByRole('button').count(),2);
   const cancel=panel.getByRole('button',{name:'Cancel'});
   assert(await cancel.evaluate(el=>document.activeElement===el));
   if(action==='Escape'){await snap('confirmation');await keys('Escape')}
   else await cancel.tap();
   await panel.waitFor({state:'hidden'});
   assert(await field.isVisible());
 }
 console.log('Mini maps, rejection and confirmation paths passed without a download');
 // Also exercise callback ordering and multi-action semantics independently.
 const bundle=await build({entryPoints:['scripts/apps/controls/alert.js'],bundle:true,
   write:false,format:'iife',globalName:'testAlerts'});
 await page.addScriptTag({content:bundle.outputFiles[0].text+'\nwindow.testAlert=testAlerts.presentAlert;'});
 await page.evaluate(()=>{
  window.responses=[];
  const act=(text,style)=>({text,style,onPress:()=>window.responses.push(text)});
  window.testAlert('A','Message',[act('Remove','destructive'),act('Cancel','cancel'),act('Keep')]);
  window.testAlert('B',null,[act('OK')]);
 });
 await panel.getByText('Remove').waitFor();
 assert.equal(await panel.getByRole('button').last().innerText(),'Cancel');
 await panel.getByText('Keep').tap();
 await panel.getByText('OK').tap();
 await panel.waitFor({state:'hidden'});
 assert.deepEqual(await page.evaluate(()=>window.responses),['Keep','OK']);
 assert.deepEqual(failures,[]);
 console.log('Every choice and callback retained');
 if(out&&process.argv.includes('--record')){
   assert(!wk);
   const entries=[
     ['kinds','Pick a library filter','library',['Tap Every kind.']],
     ['error','Invalid mini map link','mini',['Enter “not-a-link” in the link field.','Tap Open link.']],
     ['confirmation','Review a local ZIP','mini',['Enter “https://example.invalid/demo.zip” in the link field.','Tap Open link.','Use Cancel to return.']]
   ].map(([name,title,page,steps])=>({id:'control-'+name,title,steps,app:'PGMaps',build:'current',
     group:page==='library'?'Library':'Mini maps',url:'?page='+page+'&focus=1',image:name+'.png',
     note:page==='mini'?'This example does not point to a real file. No download is needed.':undefined}));
   writeFileSync(out+'/screens.json',JSON.stringify(entries,null,2)+'\n',{mode:0o600});
 }
}catch(e){
 console.log('Errors',failures);
 await snap('failure').catch(()=>{});
 throw e;
}finally{await browser.close()}
