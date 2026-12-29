// Verify that component-local canvases paint and receive events through
// the real Expo host, even after their parent clips a hidden section.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright-core';
import {mkdirSync} from 'node:fs';
import {chromePath} from '../../src/runtimes/web.js';
const wk=process.argv.includes('--webkit');
const url=new URL('lab/pgmaps-uikit/?page=mode-food',process.env.PAGES_URL||'http://127.0.0.1:4677/');
assert(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const browser=await (wk?webkit:chromium).launch({
 ...(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader','--mute-audio']}),
 ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})
});
const page=await browser.newPage({viewport:{width:402,height:874},hasTouch:true,permissions:[]});
const failures=[];
page.on('pageerror',e=>failures.push(e.message.slice(0,170)));
page.on('console',m=>{if(m.text().includes('Canvas not found:'))failures.push(m.text())});
page.setDefaultTimeout(86000);
await page.route('**/*',r=>{
 const req=r.request();
 if(!['GET','HEAD','OPTIONS'].includes(req.method()) || req.resourceType()==='media')return r.abort();
 if(req.isNavigationRequest()&&new URL(req.url()).origin!==url.origin)return r.abort();
 return r.continue();
});
const out=process.env.WIDGET_OUT;
const snap=name=>out?page.screenshot({path:out+'/'+name+'.png'}):null;
try{
 if(out)mkdirSync(out,{recursive:true});
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 const button=page.locator('[aria-label^="Food Safety. "]:not([aria-label*="loading" i]):visible').last();
 await button.tap();
 await page.getByTestId('open-food-spinner').tap();
 const spin=page.getByTestId('spin-wheel-centre');
 await spin.waitFor();
 const iframe=page.frameLocator('iframe[data-widget="WheelDOM"]');
 const canvas=iframe.locator('canvas[id^="wheel-canvas-"]');
 await canvas.waitFor({state:'attached'});
 assert.equal(await page.locator('canvas[id^="wheel-canvas-"]').count(),0);
 const check=async()=>{
   await page.waitForFunction(()=>{
     const doc=document.querySelector('iframe[data-widget="WheelDOM"]')?.contentDocument;
     const c=doc?.querySelector('canvas[id^="wheel-canvas-"]');
     if(!c)return false;
     const image=doc.querySelector('[data-wheel-face]');
     const source=image?.naturalWidth?image:c;
     const sample=doc.createElement('canvas');
     sample.width=sample.height=64;
     const context=sample.getContext('2d');
     context.drawImage(source,0,0,64,64);
     const {data}=context.getImageData(0,0,64,64);
     let n=0;
     for(let i=0;i<data.length;i+=4){
       const r=data[i],g=data[i+1],b=data[i+2];
       if(data[i+3]>200&&Math.max(r,g,b)-Math.min(r,g,b)>35)n++;
     }
     return n>1400;
   });
   const size=await canvas.evaluate(c=>{
     const doc=c.ownerDocument;
     // Winwheel hides its canvas once it has transferred the drawing to
     // an image. Measure the unrotated wrapper and check the actual face.
     const rect=c.closest('.wheel-canvas').getBoundingClientRect();
     const face=doc.querySelector('[data-wheel-face][src]')||c;
     return {canvas:rect.width,frame:doc.defaultView.innerWidth,
       painted:face.getBoundingClientRect().width>0,styled:!!doc.querySelector('style[data-widget]')};
   });
   assert(size.painted&&size.styled&&size.canvas>=.85*size.frame&&size.canvas<=size.frame*1.02,JSON.stringify(size));
   console.log('Painted in owning document',size);
 };
 await check();
 for(const label of ['Places','Options','Wheel'])await page.getByText(label,{exact:true}).last().tap();
 await spin.waitFor();
 await check();
 await snap('wheel');
 await spin.tap();
 await page.getByTestId('wheel-winner').waitFor({timeout:32000});
 await page.getByLabel('Spin wheel again',{exact:true}).waitFor();
 await snap('result');
 console.log('Reached the selected place. Spin again available.');
 assert.deepEqual(failures,[]);
}catch(error){
 console.error('Widget',failures);
 await snap('failure')?.catch(()=>{});
 throw error;
}finally{
 await browser.close();
}
