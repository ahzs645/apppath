import {chromium,webkit} from 'playwright-core';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromePath} from '../../src/runtimes/web.js';
import {observeMaps,settleMaps} from './pgmaps/map-ready.js';

const wk=process.argv.includes('--webkit');
const out=process.env.CREDIT_OUT||'dist/credits'+(wk?'-webkit':'');
const base=process.env.PAGES_URL||'http://127.0.0.1:4677/';
mkdirSync(out,{recursive:true});
const browser=await (wk?webkit:chromium).launch({
 ...(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader']}),
 ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})});
const page=await browser.newPage({viewport:{width:402,height:874},hasTouch:true});
page.setDefaultTimeout(45000);
await observeMaps(page);
const errors=[],records=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('dialog',async d=>{errors.push(d.message());await d.dismiss()});
const start=id=>page.goto(new URL('lab/pgmaps-uikit/?page='+id,base).href,{waitUntil:'domcontentloaded'});
const shot=id=>page.screenshot({path:out+'/'+id+'.png'});
const info=page.getByLabel('Map information',{exact:true}).first();
const dialog=page.locator('dialog.pg-credits');
const by=id=>page.getByTestId(id).first();
async function check(id,name){
  await settleMaps(page,id);
  await page.waitForTimeout(500);
  const record=await page.evaluate(()=>{
    const box=document.querySelector('.maplibregl-ctrl-attrib')?.getBoundingClientRect();
    if(!box)return;
    const collision=el=>{
      const r=el.getBoundingClientRect();
      return r.top<box.bottom && r.bottom>box.top && r.left<box.right && r.right>box.left && r.height && r.width;
    };
    return {y:box.y,w:box.width,h:box.height,
      text:document.querySelector('.maplibregl-ctrl-attrib-inner').textContent.slice(0,140),
      overlaps:[...document.querySelectorAll('[data-testid=glass],[data-testid=glass-clear],[data-testid=map-notice]')]
        .filter(el=>collision(el)&&!el.closest('[aria-hidden=true],[role=dialog]')).map(el=>el.innerText.slice(0,60))};
  });
  console.log(name,JSON.stringify(record));
  await shot(name);
  assert(record.w>0 && record.y>45 && record.y+record.h<425);
  assert.deepEqual(record.overlaps,[]);
  records.push({name,...record});
}
try{
  await start('explore');
  await info.waitFor();
  await check('explore','explore');
  await info.tap();
  await dialog.waitFor({timeout:6500});
  await shot('credits');
  assert.match(await dialog.innerText(),/OpenStreetMap/);
  assert(await dialog.locator('a[href^=https]').count());
  assert(await dialog.locator('a').evaluateAll(links=>links.every(link=>/^https?:\/\//.test(link.href) && link.rel.includes('noopener'))));
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden',timeout:5000});
  await info.tap();
  await dialog.getByText('Done',{exact:true}).tap();
  await dialog.waitFor({state:'hidden',timeout:5000});
  await start('layers');
  await by('dated-imagery').click();
  await by('imagery-source').waitFor();
  await by('imagery-opacity').evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.waitForTimeout(2000);
  await check('imagery','imagery');
  await start('open-unbc');
  await by('indoor-legend').waitFor();
  await check('open-unbc','indoor');
  await start('add');
  await by('add-point').click();
  await by('map-notice').getByText('Tap the map to place a point.',{exact:true}).waitFor();
  await check('add','placing-point');
  assert.deepEqual(errors,[]);
  console.log('OK credit positions, source links, Escape and Done');
}catch(error){
  await shot('failed').catch(()=>{});
  console.log(errors);
  throw error;
}finally{
  writeFileSync(out+'/positions.json',JSON.stringify({records,errors},null,2));
  await browser.close();
}
