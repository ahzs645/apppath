// Build TCGer's separate React Native client in an isolated MyOpenSim checkout.
// Only use a trusted, locally built bundle. Node's vm is not a security boundary.
import assert from 'node:assert/strict';
import {copyFileSync,readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {chromium} from 'playwright-core';
import {chromePath} from '../../../src/runtimes/web.js';
import * as icons from 'lucide-react';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

const repo=resolve(process.env.MYOPEN || '.runtimes/exploration/MyOpenSim');
const dir=repo+'/AppPath';
const source=resolve('.sources/mobile/tcger/packages/client-ui/src');
const out=resolve(process.env.MYOPEN_OUT || 'dist/new/my-icons');
const read=path=>readFileSync(path,'utf8');
mkdirSync(out,{recursive:true}); mkdirSync(dir,{recursive:true});
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:repo,encoding:'utf8'}).trim(),'e82425c8928678c41ad62daa5d1c7a759e40eb95');
for(const name of ['build.js','babel.config.js','metro.config.js'])
  copyFileSync(repo+'/conformance/demo/'+name,dir+'/'+name);

// The native client uses the web text and URL APIs. Expose these in the
// test VM in the disposable checkout, with no server or filesystem API.
const runtime=repo+'/packages/runtime-host/node-worker.mjs';
const host=read(runtime);
if(!host.includes('TextEncoder,TextDecoder,')){
  const amended=host.replace('setTimeout,clearTimeout,','TextEncoder,TextDecoder,AbortController,AbortSignal,URL,URLSearchParams,atob,btoa,structuredClone,crypto,setTimeout,clearTimeout,');
  assert.notEqual(amended,host);
  writeFileSync(runtime,amended);
}
const names=read(source+'/icons.native.ts').match(/export\s*{([^}]+)}/)[1].split(',').map(n=>n.trim()).filter(Boolean);
const colors=['white',...Array.from(read(source+'/ui.tsx').match(/export const color = {([^}]+)}/)[1].matchAll(/"(#[0-9A-F]+)"/g),m=>m[1])];
// This host accepts in-memory raster images. Render the project's own
// Lucide icon names and palette at high resolution with a transparent background.
const artwork=Object.fromEntries(names.map(name=>[name,renderToStaticMarkup(createElement(icons[name],{size:64}))]));
const png=async()=>{
 const browser=await chromium.launch({executablePath:chromePath()});
 try{
   const page=await browser.newPage();
   return await page.evaluate(async ({artwork,colors})=>{
     const entries={};
     for(const [name,svg] of Object.entries(artwork)){
       entries[name]={};
       for(const color of colors){
         const image=new Image();
         image.src='data:image/svg+xml,'+encodeURIComponent(svg.replaceAll('currentColor',color));
         await image.decode();
         const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
         canvas.getContext('2d').drawImage(image,0,0);
         entries[name][color]=canvas.toDataURL('image/png');
       }
     }
     return entries;
   },{artwork,colors});
 }finally{await browser.close();}
};
const images=await png();
copyFileSync('scripts/apps/memory-files.js',dir+'/memory-files.js');
const services=read('scripts/apps/services.js')
 .replace('export const services','const services')
 .replace('window.fetch.bind(window)','unavailable')
 .replace('SKI_ASSETS','{}');
const tc=read('dist/pages/lab/tcger-web/bundle.js').replaceAll(/\brequire\b/g,'reactBundleImport');
const index=`
const React = require('react');
const rn = require('react-native');
const jsx=require('react/jsx-runtime');
`+services+`
const empty=()=>null;
const svg=Object.assign(empty,{default:empty,__esModule:true,...Object.fromEntries(['Svg','Path','Circle','Defs','G','Rect','Polygon','LinearGradient','Stop','Line','Image','Text'].map(k=>[k,empty]))});
const screen=Object.create(rn);
Object.defineProperty(screen,'StatusBar',{value:empty});
const images=${JSON.stringify(images)};
const iconComponents=Object.fromEntries(Object.entries(images).map(([key,variants])=>[key,({size=20,color='white'})=>React.createElement(rn.Image,{source:{uri:variants[color]||variants.white},style:{width:size,height:size}})]));
const fallback={SafeAreaProvider:({children})=>React.createElement(rn.View,{style:{flex:1}},children),SafeAreaView:rn.View,useSafeAreaInsets:()=>({top:0,bottom:0,left:0,right:0})};
globalThis.AppPathModules={...services,react:React,'react/jsx-runtime':jsx,'react-native':screen,
 expo:{requireOptionalNativeModule:()=>null},'react-native-svg':svg,'react-native-safe-area-context':fallback,
 'lucide-react-native':{__esModule:true,...iconComponents}};
`+tc+`
rn.AppRegistry.registerComponent('TCGer',()=>globalThis.__OPENPEACH_STATIC_APP_MODULE__.default);
`;
writeFileSync(dir+'/index.js',index);
execFileSync(process.execPath,['build.js','ios','prod'],{cwd:dir,stdio:'inherit'});
const {Session}=await import(repo+'/packages/daemon/session.mjs');
const session=new Session({bundle:dir+'/bundle.js',app:'TCGer',platform:'ios'});
try{
 await session.reload();
 for(const [view,expected,next] of [['home','Try demo','Try demo'],['dashboard','Dashboard','Binders'],['binders','Binders','First editions'],['cards','Filter cards',null]]){
  let rows;
  const ready=()=>session.frame?.rows.some(row=>row.text===expected);
  for(let attempt=0;attempt<50&&!ready();attempt++)await wait(225);
  await wait(600);
  rows=session.frame.rows;
  const description=session.describe(),texts=rows.filter(row=>row.text).map(row=>row.text);
  console.log(view,description.state,description.error,texts.slice(0,6),rows.filter(row=>row.name==='RCTImageView').length);
  writeFileSync(out+'/'+view+'.png',session.frame.png);
  writeFileSync(out+'/'+view+'.json',JSON.stringify(rows));
  assert.equal(description.state,'running',JSON.stringify(session.logs.slice(-2)).slice(0,400));
  assert(ready(),expected+' is missing');
  if(view==='dashboard')assert(texts.includes('12'));
  if(next)await session.tap({text:next});
 }
}finally{await session.close();}
