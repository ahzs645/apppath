// Exercise the IEA reader through the private browser files. The official
// Field app uses its own local snapshot. No data fixtures are embedded here.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {chromium,webkit} from 'playwright-core';
import {chromePath} from '../../../src/runtimes/web.js';
import fieldData from '../pgmaps/field-data.cjs';
import {observeMaps,waitForMap} from '../pgmaps/map-ready.js';
import inventory from '../pgmaps/inventory.cjs';

const origin=process.env.PREVIEW_URL||'http://127.0.0.1:4832/';
const wk=process.argv.includes('--webkit');
const {hubs}=fieldData.snapshot()||{};
assert(hubs,'Build the private PGMaps Field snapshot before this test.');
const folder=process.env.HUB_OUT||'dist/new/reference/'+(wk?'wk-':'')+'hubs';
mkdirSync(folder,{recursive:true});
const browser=await(wk?webkit:chromium).launch({
  ...(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader']}),
  ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'localhost,127.0.0.1'}}:{})});
const p=await browser.newPage({viewport:{width:410,height:1010},hasTouch:true});
p.setDefaultTimeout(48000);
const errors=[];
p.on('pageerror',e=>errors.push(e.message.slice(0,120)));
p.on('request',r=>{if(r.url()===fieldData.url)errors.push('The local snapshot was missing')});
await observeMaps(p,true);
const frame=p.frameLocator('#left iframe');
const text=label=>frame.getByText(label,{exact:true}).last();
const shot=name=>p.screenshot({path:folder+'/'+name+'.png'});
async function totals(rows){
 const n=new Set(rows.map(row=>row.market)).size;
 const label=rows.length+' hub records · '+n+' market'+(n===1?'':'s');
 await text(label).waitFor({timeout:30000});
 console.log('OK',label);
}
try{
 await p.goto(origin+'?page=project-iea-data-centres&focus=1',{waitUntil:'domcontentloaded',timeout:90000});
 await p.locator('html[data-expanded=true][data-phone=left]').waitFor({state:'attached'});
 assert.equal(await p.locator('#route option').count(),inventory.entries);
 assert.equal(await p.locator('#route').inputValue(),'project-iea-data-centres');
 await totals(hubs);
 const loaded=await waitForMap(frame);
 if(loaded)assert(loaded.some(m=>m.ready&&m.overlays>0));
 await p.locator('#map-credit').getByText(/OpenStreetMap/).first().waitFor();
 await shot('all');
 const search=frame.locator('input[placeholder*="Search hubs"]');
 await search.fill('US');
 await totals(hubs.filter(row=>row.market==='US'));
 await shot('filtered');
 await search.fill('');
 await search.blur();
 await totals(hubs);
 await text('All hub status').tap();
 await frame.getByTestId('category-greater2026').tap();
 await totals(hubs.filter(row=>row.type==='greater2026'));
 await text('Clear categories').tap();
 await totals(hubs);
 await shot('reset');
 assert.deepEqual(errors,[]);
 console.log('OK actual project, market code, category, clear, no remote snapshot requests');
} catch(e) {
 console.log(errors);
 console.log((await frame.locator('body').innerText({timeout:1000}).catch(()=>'')).slice(-760));
 await shot('failure').catch(()=>{});
 throw e;
} finally {await browser.close()}
