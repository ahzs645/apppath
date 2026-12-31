// A title match alone cannot show whether the map underneath a story works.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { observeMaps, settleMaps } from './pgmaps/map-ready.js';

const root=new URL('lab/pgmaps-uikit/',process.env.PAGES_URL||'http://127.0.0.1:4677/');
const output=process.env.STORIES_OUT||'dist/new/stories';
const scale=Number(process.env.PGMAPS_TEST_SCALE||1);
assert(Number.isFinite(scale)&&scale>=1&&scale<=6);
const stories=JSON.parse(readFileSync('scripts/apps/pgmaps/projects.json','utf8'))['Map stories'];
const only=process.argv.slice(2);
for(const id of only)assert(stories.some(row=>row[0]===id),id);
mkdirSync(output,{recursive:true});
const browser=await chromium.launch({executablePath:chromePath(),args:['--enable-unsafe-swiftshader'],
  ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'localhost,127.0.0.1'}}:{})
});
const p=await browser.newPage({viewport:{width:402,height:874},hasTouch:true});
await observeMaps(p);
p.setDefaultTimeout(16500*scale);
const errors=[];
let current;
p.on('pageerror',e=>{console.error('ERROR',current,e.message.slice(0,144));errors.push(current)});
const mode=p.getByTestId('story-mode');
const label=async name=>p.locator('[data-testid="story-mode"][aria-label="'+name+'"]').waitFor();
async function run(id,title){
  current=id;
  await p.goto(new URL('?page='+id,root).href,{waitUntil:'domcontentloaded',timeout:45000*scale});
  await p.waitForFunction(t=>!document.querySelector('[data-testid="result-0"]') && document.body.innerText.includes(t),title,{timeout:45000*scale});
  if(id==='project-flight-paths'){
    // The globe is an SVG explorer with two projections. It has no chapter menu.
    const data={id,title,controls:'projection',label:'Flat map',chapters:0,maps:[],loading:false};
    const globe=p.locator('[role=slider][aria-valuetext^="Zoom"]').first();
    await globe.waitFor();
    await p.getByText('Flat map',{exact:true}).tap();
    await p.waitForTimeout(700);
    await p.getByText('Drag to pan.',{exact:false}).first().waitFor();
    const rotation=p.getByText('Auto-rotate',{exact:true});
    assert.equal(await rotation.count(),0);
    const svg=globe.locator('svg').first();
    assert(await svg.locator('path').count()>0);
    await p.screenshot({path:output+'/'+id+'.png'});
    const round=p.getByText('Globe',{exact:true});
    await round.tap();
    await p.waitForTimeout(390);
    await p.getByText('Drag to rotate.',{exact:false}).first().waitFor();
    await rotation.waitFor();
    data.returned=true;
    const zoom=()=>globe.getAttribute('aria-valuetext');
    const start=await zoom();
    await globe.press('ArrowUp');
    await p.waitForFunction(s=>document.querySelector('[role=slider][aria-valuetext^="Zoom"]')?.getAttribute('aria-valuetext')!==s,start);
    data.zoom=[start,await zoom()];
    assert.notEqual(data.zoom[0],data.zoom[1]);
    await globe.press('ArrowDown');
    await p.waitForTimeout(350);
    assert.equal(await zoom(),start);
    writeFileSync(output+'/'+id+'.json',JSON.stringify(data,null,2)+'\n');
    console.log('OK',id,'Flat map, Globe, keyboard zoom and reset',data.zoom);
    return;
  }
  await label('Full map');
  await p.waitForTimeout(1400);
  const story=await p.evaluate(()=>{
    const expand=document.querySelector('[data-testid="story-expand"]');
    const titles=[...document.querySelectorAll('[data-testid^="story-tab-"]')].map(n=>n.ariaLabel);
    const steps=[...document.querySelectorAll('[data-testid^="story-step-"]')].map(n=>n.ariaLabel);
    const count=expand?.parentElement.innerText.match(/\b\d+\s*\/\s*(\d+)\b/)?.[1];
    return {controls:expand?'panel':titles.length?'tabs':steps.length?'pages':'article',
      chapters:Number(count||titles.length||steps.length)||null,labels:titles.length?titles:steps};
  });
  await mode.tap();
  await label('Story');
  await p.waitForTimeout(1000);
  const rendering=await settleMaps(p,id,scale);
  if(rendering.review)console.warn('REVIEW',id,JSON.stringify(rendering));
  assert(!rendering.loading,'visible map loader');
  assert.doesNotMatch(await p.locator('body').innerText(),/couldn.t display|project unavailable|couldn.t load (the |this )?project|could not start/i);
  await p.screenshot({path:output+'/'+id+'.png'});
  await mode.tap();
  await label('Full map');
  await p.waitForTimeout(550);
  assert((await p.locator('body').innerText()).includes(title));
  const data={id,title,...story,...rendering,returned:true};
  writeFileSync(output+'/'+id+'.json',JSON.stringify(data,null,2)+'\n');
  console.log('OK',id,story.controls,story.chapters,rendering.maps.map(m=>m.overlays).join('/'));
}
try {
  for(const [id,title] of stories){
    if(only.length&&!only.includes(id))continue;
    try{await run(id,title)}
    catch(error){
      errors.push(id);
      console.error('Failed',id,error.message.split('\n')[0].slice(0,150));
      await p.screenshot({path:output+'/failed-'+id+'.png'}).catch(()=>{});
    }
  }
  if(!only.length){
    // On its side the phone shows the story in a panel. It once grew without an end.
    current='landscape';
    await p.setViewportSize({width:874,height:402});
    await p.goto(new URL('?page=project-nechako-learning-module',root).href,{waitUntil:'domcontentloaded',timeout:45000*scale});
    const narrative=p.getByTestId('story-narrative');
    await narrative.waitFor();
    await p.waitForTimeout(1500);
    const box=await narrative.boundingBox();
    assert(box.height>200&&box.height<402,'landscape story height '+box.height);
    assert(box.width>260,'landscape story width '+box.width);
    console.log('OK landscape',Math.round(box.width),Math.round(box.height));
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
