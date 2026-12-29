// Real PGMaps actions. The menu selection opens the Results sheet.
// Sharing, exporting and remote writes are outside this test.
import {chromium,webkit} from 'playwright-core';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromePath} from '../../src/runtimes/web.js';
import {observeMaps,settleMaps} from './pgmaps/map-ready.js';
import assert from 'node:assert/strict';

const wk=process.argv.includes('--webkit');
const base=new URL('lab/pgmaps-uikit/',process.env.PAGES_URL||'http://127.0.0.1:4677/');
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const out=process.env.PANELS_OUT||'dist/popovers-'+(wk?'webkit':'chromium');
mkdirSync(out,{recursive:true});
const browser=await(wk?webkit:chromium).launch({
 ...(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader']}),
 ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'localhost,127.0.0.1'}}:{})
});
const page=await browser.newPage({viewport:{width:402,height:874},hasTouch:true,permissions:[],
  colorScheme:process.argv.includes('--dark')?'dark':'light'});
page.setDefaultTimeout(130000);
const failures=[],checks={};
page.on('pageerror',e=>failures.push(e.message.slice(0,180)));
page.on('dialog',async d=>{failures.push('Browser '+d.type());await d.dismiss()});
await observeMaps(page);
await page.route('**/*',r=>{
 const req=r.request();
 if(!['HEAD','GET','OPTIONS'].includes(req.method())||req.isNavigationRequest()&&!req.url().startsWith(base.origin+'/'))return r.abort();
 return r.continue();
});
const snap=async name=>{
 await page.waitForTimeout(470);
 await page.screenshot({path:out+'/'+name+'.png',timeout:30000});
};
const start=async name=>{
 await page.goto(new URL('?page='+name,base).href,{waitUntil:'domcontentloaded'});
 await settleMaps(page,name);
};
const panel=page.locator('dialog.ap-choice-host[open]');
const closed=async()=>panel.waitFor({state:'hidden'});
const focused=el=>el.evaluate(node=>node===document.activeElement);
try{
 await start('explore');
 const anchor=page.getByTestId('map-scale').first();
 await anchor.tap();
 const scale=panel.locator('.ap-popover');
 await scale.waitFor();
 await snap('scale');
 const rect=await scale.boundingBox(),button=await anchor.boundingBox();
 const labels=await scale.getByRole('button').evaluateAll(items=>items.map(el=>({
    name:el.getAttribute('aria-label'),toggled:el.getAttribute('aria-pressed'),height:el.getBoundingClientRect().height
 })));
 const side=await scale.getAttribute('data-side');
 checks.scale={rect,button,side,labels};
 console.log(JSON.stringify(checks.scale));
 assert.deepEqual(labels.map(l=>l.name),['Metric','Imperial','Nautical','Metric and imperial','Line','Alternating blocks']);
 assert.deepEqual(labels.filter(l=>l.toggled==='true').map(l=>l.name),['Metric','Line']);
 assert(labels.every(l=>l.height>=44));
 assert.equal(rect.width,288);
 assert.equal(rect.height,356);
 assert(rect.x>=10&&rect.x+rect.width<=392&&rect.y>=50&&rect.y+rect.height<849);
 assert(side==='bottom' ? rect.y>button.y+button.height : rect.y+rect.height<button.y);
 assert.equal(await anchor.getAttribute('aria-expanded'),'true');
 await page.keyboard.press('ArrowDown');
 assert(await focused(scale.getByRole('button',{name:'Imperial',exact:true})));
 await page.keyboard.press('Enter');
 await closed();
 await page.waitForFunction(()=>/ (ft|mi)\b/.test(document.querySelector('[data-testid=map-scale]')?.getAttribute('aria-label')));
 await anchor.tap();
 await scale.getByRole('button',{name:'Alternating blocks',exact:true}).tap();
 await closed();
 await anchor.tap();
 await scale.waitFor();
 await snap('imperial');
 const updated=await scale.locator('[aria-pressed=true]').evaluateAll(rows=>rows.map(r=>r.getAttribute('aria-label')));
 assert.deepEqual(updated,['Imperial','Alternating blocks']);
 await page.keyboard.press('Escape');
 await closed();
 assert(await focused(anchor));

 await start('table');
 await page.getByTestId('table-row-0').filter({visible:true}).first().waitFor();
 const table=page.getByRole('button',{name:'Table options',exact:true}).first();
 await table.tap();
 const menu=panel.getByRole('menu',{name:'Table options',exact:true});
 await menu.waitFor();
 await snap('options');
 const rows=await menu.getByRole('menuitem').allTextContents();
 const placement=await menu.boundingBox();
 checks.menu={rows,placement};
 console.log(JSON.stringify(checks.menu));
 assert.deepEqual(rows,['Results','Fit rows on map','Share CSV','Share Excel']);
 assert(placement.width<360&&placement.y>=51&&placement.y+placement.height<=844);
 await page.keyboard.press('End');
 assert(await focused(menu.getByRole('menuitem',{name:'Share Excel'})));
 await page.keyboard.press('Escape');
 await closed();
 assert(await focused(table));
 await page.keyboard.press('ArrowDown');
 await menu.waitFor();
 await menu.getByRole('menuitem',{name:'Results',exact:true}).tap();
 await closed();
 await page.getByTestId('result-0').first().waitFor();
 await snap('results');
 assert.deepEqual(failures,[]);
 console.log('OK scale, two selections, menu actions, keyboard and focus');
} catch(error){
 await snap('failed').catch(()=>{});
 console.error(await page.evaluate(()=>({
   tableRows:document.querySelectorAll('[data-testid^=table-row-]').length,
   status:document.body.innerText.slice(0,280)
 })).catch(()=>null));
 console.error(failures);
 throw error;
} finally{
 writeFileSync(out+'/checks.json',JSON.stringify({checks,failures},null,2)+'\n');
 await browser.close();
}
