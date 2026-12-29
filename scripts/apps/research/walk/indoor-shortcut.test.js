import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code=readFileSync(new URL('../shortcuts.js',import.meta.url),'utf8');

async function run({legend=true,hiddenInfo=false,interrupt=false}={}){
  const dataset={},listeners={};
  let now=0,taps=0;
  const el=(hidden=false)=>({
    getClientRects:()=>[{}],querySelector:()=>null,
    closest:s=>s.includes('aria-hidden')&&hidden?{}:null,
    click:()=>{taps++;}
  });
  const widget='iframe[data-widget="IndoorDOM"]';
  const document={
    documentElement:{dataset},body:{innerText:'Floor 1'},
    querySelector:s=>s===widget?el(true):null,
    querySelectorAll:s=>{
      if(s===widget)return [el(true)];
      if(s==='[data-testid="indoor-legend"]'&&legend)return [el()];
      if(s==='[aria-label="Map information"]')return [el(hiddenInfo)];
      if(s==='[data-testid="indoor-make-default"]'&&taps)return [el()];
      return [];
    }
  };
  await runInNewContext(code,{
    window:{previewDestination:{shortcut:'unbc-info',route:'open-unbc'},previewRoute:'open-unbc',
      addEventListener:(key,fn)=>{listeners[key]=fn}},
    document,performance:{now:()=>now},getComputedStyle:()=>({visibility:'visible'}),
    setTimeout:cb=>{now+=20000;if(interrupt)listeners.pointerdown();cb()},AbortController
  });
  return [dataset.shortcut,taps];
}

test('an integrated campus map can open information while its floor drawing is hidden',async()=>{
  assert.deepEqual(await run(),['ready',1]);
});
test('hidden information controls and a missing legend stay untouched',async()=>{
  assert.deepEqual(await run({legend:false}),['manual',0]);
  assert.deepEqual(await run({hiddenInfo:true}),['manual',0]);
  assert.deepEqual(await run({legend:false,interrupt:true}),['manual',0]);
});
