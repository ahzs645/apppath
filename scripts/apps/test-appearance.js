// Style reloads must retain the map overlays under the material controls.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromePath} from '../../src/runtimes/web.js';
import {observeMaps,settleMaps} from './pgmaps/map-ready.js';
const out = process.env.APPEARANCE_OUT || 'dist/appearance';
fs.mkdirSync(out,{recursive:true});
(async()=>{

  const browser=await chromium.launch({executablePath:chromePath(),args:['--enable-unsafe-swiftshader'],...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'localhost,127.0.0.1'}}:{})});
  try {
    const p=await browser.newPage({viewport:{width:402,height:874},hasTouch:true,deviceScaleFactor:1});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(70000);
    await observeMaps(p);
    await p.goto(new URL('lab/pgmaps-uikit/?page=explore', process.env.PAGES_URL || 'http://127.0.0.1:4677/').href,{waitUntil:'domcontentloaded'});
    await p.getByTestId('current-explore').waitFor();
    await p.getByText(/results ·/).first().waitFor();
    const inspect=async name=>{
      await p.waitForTimeout(550);
      await settleMaps(p,'explore');
      await p.waitForTimeout(1250);
      const metrics=await p.evaluate(()=>({sources:readPreviewMaps(true)}));
      console.log(name,JSON.stringify(metrics));
      await p.screenshot({path:out+'/'+name+'.png'});
      return metrics.sources[0]?.overlays;
    };
    const initial=await inspect('initial');
    await p.emulateMedia({colorScheme:'dark'});
    const first=await inspect('first-dark');
    await p.emulateMedia({colorScheme:'light'});
    const light=await inspect('after-light');
    await p.emulateMedia({colorScheme:'dark'});
    const dark=await inspect('after-dark');
    console.log('page-errors',errors);
    assert(initial>0 && first>0 && dark>0 && light>0); assert.deepEqual(errors,[]);
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
