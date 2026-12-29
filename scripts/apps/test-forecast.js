// Deterministic recovery check. Only the test serves a synthetic WMS time
// range, derived from PGMaps' own parser test. No forecast pixels are faked
// or packaged. Live coverage is checked separately by test-pgmaps.js.
import {chromium} from 'playwright-core';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromePath} from '../../src/runtimes/web.js';
const out=process.env.WEATHER_OUT||'dist/forecast';
mkdirSync(out,{recursive:true});
const root=new URL('lab/pgmaps-uikit/?page=layers', process.env.PAGES_URL||'http://127.0.0.1:4677/');
const browser=await chromium.launch({executablePath:chromePath(),args:['--enable-unsafe-swiftshader'],
 ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})});
const page=await browser.newPage({viewport:{width:402,height:874},hasTouch:true});
page.setDefaultTimeout(50000);
const errors=[];
const requests=[];
const by=id=>page.getByTestId(id).first();
page.on('pageerror',e=>errors.push(e.message));
await page.route('https://geo.weather.gc.ca/**',async route=>{
  const params=new URL(route.request().url()).searchParams;
  if(params.get('request')!=='GetCapabilities')return route.abort();
  const name=params.get('layer');
  assert.match(name,/^[A-Za-z0-9_.-]+$/);
  requests.push(name);
  const headers={'Access-Control-Allow-Origin':'*'};
  if(requests.length<3)return route.fulfill({status:503,headers,body:'unavailable'});
  await route.fulfill({status:200,contentType:'application/xml',headers,body:
   '<?xml version="1.0"?><WMS_Capabilities><Capability><Layer><Layer><Name>'+name+'</Name>'+
   '<Dimension name="time" units="ISO8601">2026-12-19T18:00:00Z/2026-12-21T18:00:00Z/PT1H</Dimension>'+
   '<Dimension name="reference_time" units="ISO8601" default="2026-12-19T18:00:00Z">2026-12-18T06:00:00Z/2026-12-19T18:00:00Z/PT6H</Dimension>'+
   '</Layer></Layer></Capability></WMS_Capabilities>'});
});
try{
  await page.goto(root.href,{waitUntil:'domcontentloaded'});
  await by('forecast-toggle').tap();
  const retry=by('forecast-retry');
  await retry.waitFor();
  await retry.evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.waitForTimeout(350);
  assert.equal(requests.length,1);
  await page.screenshot({path:out+'/unavailable.png'});
  await retry.tap();
  await page.waitForTimeout(1100);
  await retry.waitFor({timeout:5000});
  assert.equal(requests.length,2);
  await page.evaluate(()=>dispatchEvent(new Event('online')));
  await by('forecast-time').waitFor({timeout:12000});
  assert.equal(await by('forecast-time').getAttribute('max'),'48');
  assert.equal(await retry.count(),0);
  assert.equal(requests.length,3);
  assert.equal(new Set(requests).size,1);
  await by('forecast-time').press('Home');
  assert.equal(await by('forecast-time').inputValue(),'0');
  assert.deepEqual(errors,[]);
  console.log('OK two simulated 503s, Retry, reconnect, 49 test times, single shared request per attempt');
} catch(error){
  console.log(requests,errors);
  await page.screenshot({path:out+'/failed.png'}).catch(()=>{});
  throw error;
}finally{
  writeFileSync(out+'/attempts.json',JSON.stringify({testFixture:true,requests,errors},null,2));
  await browser.close();
}
