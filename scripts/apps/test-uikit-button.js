// node scripts/apps/test-uikit-button.js
// Use the compiled Swift bridge and two Pressables, with no app or network.
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {buildSync} from 'esbuild';
import {chromium} from 'playwright-core';
import {chromePath} from '../../src/runtimes/web.js';

const origin='https://apppath.invalid/';
const kit=join(process.env.APPPATH_HOST_OUT||'dist/pages/lab','mobile/uikit');
const bundle=options=>buildSync({
  write:false,bundle:true,format:'iife',...options,
  define:{'import.meta.url':JSON.stringify(origin),'process.env.NODE_ENV':'"production"'}
}).outputFiles[0].text;
const swift=bundle({globalName:'Swift',entryPoints:[join(kit,'index.js')]});
const fixture=bundle({
  globalName:'Fixture',
  stdin:{resolveDir:resolve('scripts/apps'),contents:`
    export {createElement} from 'react';
    export {createRoot} from 'react-dom/client';
    export {flushSync} from 'react-dom';
    export {Pressable} from './uikit.jsx';
  `}
});

const browser=await chromium.launch({executablePath:chromePath()});
try{
  const page=await browser.newPage({viewport:{width:402,height:874},hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const url=route.request().url();
    if(url===origin)return route.fulfill({contentType:'text/html',
      body:'<!doctype html><link rel="icon" href="data:,"><main></main>'});
    if(url===origin+'AppPathUIKit.wasm.gz')return route.fulfill({
      path:join(kit,'AppPathUIKit.wasm.gz'),contentType:'application/octet-stream'});
    errors.push('Unexpected request '+url);
    return route.abort();
  });
  await page.goto(origin);
  await page.addScriptTag({content:swift});
  await page.evaluate(()=>Swift.init().then(()=>{}));
  await page.addScriptTag({content:fixture});
  const initial=await page.evaluate(()=>{
    const {createRoot,createElement:h,flushSync,Pressable}=Fixture;
    const root=createRoot(document.querySelector('main'));
    const kit=window.appPathUIKit;
    const press=kit.press;
    const calls=[],results=[];
    let id;
    // Observe the Swift return value. Only its UIAction can run onPress.
    kit.press=button=>{
      id??=button;
      const accepted=press(button);
      results.push(accepted);
      return accepted;
    };
    const button=(name,disabled)=>h(Pressable,{
      accessibilityRole:'button',accessibilityLabel:name,disabled,
      style:{width:180,height:48},onPress:()=>calls.push(name)
    });
    flushSync(()=>root.render(h('dialog',null,button('Choose campus',false),button('Unavailable',true))));
    const dialog=document.querySelector('dialog');
    const [action,disabled]=dialog.querySelectorAll('button');
    const painted=()=>!!action.querySelector(':scope > canvas[data-uikit=UIButton]');
    // Stay in the same task from showModal through click. The browser
    // cannot deliver ResizeObserver between them.
    dialog.showModal();
    const before=painted();
    action.click();
    disabled.click();
    window.finishCheck=()=>{
      root.unmount();
      return {calls,results,released:press(id)===false};
    };
    return {name:kit.name,before,after:painted(),calls,results};
  });
  assert.deepEqual(initial,{name:'UIKitWeb',before:false,after:true,
    calls:['Choose campus'],results:[false,true]});
  await page.getByRole('button',{name:'Choose campus'}).tap();
  assert.deepEqual(await page.evaluate(()=>window.finishCheck()),{
    calls:['Choose campus','Choose campus'],results:[false,true,true],released:true});
  assert.deepEqual(errors,[]);
  console.log('OK UIKitWeb dialog first press, subsequent tap, disabled button and release');
}finally{await browser.close()}
