// Exercise the actual PGMaps settings, imagery and forecast controls.
import {chromium,webkit} from 'playwright-core';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromePath} from '../../src/runtimes/web.js';
const wk=process.argv.includes('--webkit');
const out=process.env.FORM_OUT||'dist/form'+(wk?'-webkit':'');
const base=process.env.PAGES_URL||'http://127.0.0.1:4677/';
mkdirSync(out,{recursive:true});
const browser=await (wk?webkit:chromium).launch({
 ...(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader']}),
 ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})});
const page=await browser.newPage({viewport:{width:402,height:874},hasTouch:true});
page.setDefaultTimeout(55000);
const events=[],errors=[];
page.on('pageerror',error=>errors.push(error.message));
const start=id=>page.goto(new URL('lab/pgmaps-uikit/?page='+id,base).href,{waitUntil:'domcontentloaded'});
const by=id=>page.getByTestId(id).last();
const center=async loc=>{
  await loc.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  await page.waitForTimeout(480);
};
const shot=async name=>{
  await page.screenshot({path:out+'/'+name+'.png'});
  events.push(name);
};
async function drag(loc,from,to,name,cancel=false){
  const {x,y,width,height}=await loc.boundingBox();
  await page.mouse.move(x+width*from,y+height/2);
  await page.mouse.down();
  await page.mouse.move(x+width*to,y+height/2,{steps:4});
  const held=page.locator('.pg-form-thumb[data-held=true]');
  await held.first().waitFor({timeout:4000});
  if(name)await shot(name);
  if(cancel)await held.first().evaluate(el=>{
    const target=el.closest('button')||el.parentElement.querySelector('button[aria-pressed=true]');
    target.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:window.lastId}));
  });
  await page.mouse.up();
  await held.first().waitFor({state:'hidden',timeout:4000});
  await page.waitForTimeout(400);
}
try{
  await page.addInitScript(()=>window.addEventListener('pointerdown',e=>window.lastId=e.pointerId,true));
  await start('settings');
  const layout=page.locator('.pg-segments').first();
  await layout.waitFor();
  const buttons=layout.locator('button');
  const selected=async()=>layout.locator('[aria-pressed=true]').innerText();
  assert.equal(await selected(),'Icons');
  await drag(layout,.25,.75,'segment',true);
  assert.equal(await selected(),'Icons');
  await drag(layout,.25,.75,'list');
  assert.equal(await selected(),'List');
  await buttons.last().press('ArrowLeft');
  assert.equal(await selected(),'Icons');
  await buttons.last().tap();
  assert.equal(await selected(),'List');
  await buttons.first().tap();
  await page.waitForTimeout(320);
  await shot('settings');
  console.log('OK segmented picker, cancellation, drag, arrows, touch');
  await start('layers');
  const toggle=by('dated-imagery');
  await toggle.waitFor();
  await center(toggle);
  assert.equal(await toggle.getAttribute('aria-checked'),'false');
  await drag(toggle,.2,.85,'switch',true);
  assert.equal(await toggle.getAttribute('aria-checked'),'false');
  await drag(toggle,.2,.85,'switch-on');
  await by('imagery-source').waitFor();
  assert.equal(await toggle.getAttribute('aria-checked'),'true');
  const slider=by('imagery-opacity');
  await slider.waitFor();
  await center(slider);
  await slider.press('Home');
  await slider.press('ArrowRight');
  assert.equal(await slider.inputValue(),'5');
  await drag(slider,.07,.55,'slider');
  const value=Number(await slider.inputValue());
  assert(value>=45&&value<=65,'slider value '+value);
  await slider.press('End');
  assert.equal(await slider.inputValue(),'100');
  await page.waitForTimeout(380);
  await shot('imagery');
  await center(toggle);
  await toggle.press('Space');
  await by('imagery-source').waitFor({state:'hidden',timeout:5000});
  await toggle.tap();
  await by('imagery-source').waitFor({timeout:5500});
  await toggle.press('ArrowLeft');
  assert.equal(await toggle.getAttribute('aria-checked'),'false');
  console.log('OK switch cancellation, drag and touch, range keyboard and drag',value);
  const forecast=by('forecast-toggle');
  await center(forecast);
  await forecast.tap();
  const opacity=by('forecast-opacity');
  await center(opacity);
  await opacity.press('Home');
  await opacity.press('ArrowRight');
  assert.equal(await opacity.inputValue(),'5');
  await opacity.press('End');
  await page.emulateMedia({colorScheme:'dark'});
  await page.waitForTimeout(500);
  await shot('forecast-dark');
  assert.deepEqual(errors,[]);
  console.log('OK forecast form, dark appearance');
}catch(error){
  await shot('failed').catch(()=>{});
  console.log(errors);
  throw error;
}finally{
  writeFileSync(out+'/events.json',JSON.stringify({events,errors},null,2));
  await browser.close();
}
