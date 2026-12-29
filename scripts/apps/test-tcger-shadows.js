// Exercise actual SwiftUIWeb WebGL MSAA target reuse after pushing and popping.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium,webkit} from 'playwright-core';
import {chromePath} from '../../src/runtimes/web.js';
import {tapSwift} from './test-binder.js';

const useWebKit=process.argv.includes('--webkit');
const out=process.env.SHADOW_OUT||'dist/shadows/'+(useWebKit?'webkit':'chromium');
mkdirSync(out,{recursive:true});
const target=new URL('lab/tcger-ios/?webgl=overlay&webglSamples=4',process.env.PAGES_URL||'http://127.0.0.1:4677/');
const browser=await (useWebKit?webkit:chromium).launch({
  ...(useWebKit?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader']})});
try {
  const p=await browser.newPage({viewport:{width:402,height:874},hasTouch:true});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message.slice(0,120)));
  p.setDefaultTimeout(50000);
  await p.goto(target.href,{waitUntil:'domcontentloaded',timeout:65000});
  const show=name=>p.locator('[aria-label="'+name+'"]').first().waitFor({state:'attached'});
  const tap=name=>tapSwift(p,p,name);
  const shot=async id=>{
    await show('First editions');
    await p.waitForTimeout(720);
    // Include the header, all five cards and the air around them.
    // Exclude changing values, the clock and pressed-state transitions.
    const clip={x:13,y:415,width:376,height:174};
    return (await p.screenshot({path:out+'/'+id+'.png',clip})).toString('base64');
  };
  const original=await shot('first');
  const checks=[];
  for(const turn of ['back','again','settings']){
    if(turn==='settings'){
      await tap('Settings');
      await tap('Home');
    }else{
      await tap('First editions');
      await show('Sunburst');
      if(turn==='back')await tap('+');
      await tap('‹ Back');
    }
    const current=await shot(turn);
    checks.push(await p.evaluate(async([a,b,name])=>{
      const pixels=async data=>{
        const img=new Image();
        img.src='data:image/png;base64,'+data;
        await img.decode();
        const c=document.createElement('canvas');
        c.width=img.width;c.height=img.height;
        const ctx=c.getContext('2d');
        ctx.drawImage(img,0,0);
        return ctx.getImageData(0,0,img.width,img.height).data;
      };
      const [l,r]=await Promise.all([pixels(a),pixels(b)]);
      let count=0;
      for(let i=0;i<l.length;i+=4)if(Math.max(Math.abs(l[i]-r[i]),Math.abs(l[i+1]-r[i+1]),Math.abs(l[i+2]-r[i+2]))>10)++count;
      const {mode,using,samples,glFrames,errors}=window.__swiftuiwebGL;
      return {name,count,mode,using,samples,glFrames,errors};
    },[original,current,turn]));
    console.log(checks.at(-1));
  }
  writeFileSync(out+'/checks.json',JSON.stringify({checks,errors},null,2)+'\n');
  assert.deepEqual(errors,[]);
  for(const check of checks){
    assert.ok(check.glFrames>0 && check.samples>1,'Multisampling was unavailable');
    assert.deepEqual(check.errors,[]);
    assert.ok(check.count<10,check.name+' left stale pixels in a shared render target');
  }
  console.log('PASS WebGL shadow clearing');
}finally{await browser.close()}
