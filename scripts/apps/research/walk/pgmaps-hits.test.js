// Run with CHROME_PATH=/usr/bin/chromium node --test scripts/apps/research/walk/pgmaps-hits.test.js
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright-core';
import {chromePath} from '../../../../src/runtimes/web.js';
import {stableHits,visibleHits} from './pgmaps-hits.js';
import {inspectCanvas,paintedScene} from './pgmaps-paint.js';

test('tap positions remain visible, unique and stable across the still frame',async()=>{
  const browser=await chromium.launch({executablePath:chromePath(),args:['--mute-audio']});
  try{
    const page=await browser.newPage({viewport:{width:402,height:874},hasTouch:true});
    await page.setContent(`<style>
      body{margin:0}button{display:block;width:130px;height:40px;padding:0}
      .cover{position:absolute;left:0;top:40px;width:130px;height:40px;background:black}
      </style>
      <button data-testid="first" aria-label="Menu" aria-haspopup="menu" class="ap-picker"><span>Start</span></button>
      <button data-testid="behind">Covered</button><div class="cover"></div>
      <button disabled>Disabled</button><button aria-disabled="true">Unavailable</button>
      <button data-testid="duplicate">Same</button><button data-testid="duplicate">Same</button>
      <button style="opacity:0">Invisible</button>
      <button style="position:absolute;top:920px">Offscreen</button>
      <div style="height:3px;overflow:hidden"><button>Clipped</button></div>
      <button data-testid="moving">Moving</button>
      <dialog><button role="menuitemradio">Option</button></dialog>`);
    const before=await page.evaluate(visibleHits);
    assert.deepEqual(before.map(h=>h.target).sort(),[
      '@first','!Menu','Start','#button.ap-picker[data-testid="first"]',
      '#button.ap-picker[aria-label="Menu"]','@moving','Moving'
    ].sort());
    await page.getByTestId('moving').evaluate(el=>el.style.marginLeft='5px');
    const after=await page.evaluate(visibleHits);
    const still=stableHits(before,after);
    assert.equal(still.length,5);
    for(const hit of still){
      assert.deepEqual([hit.x,hit.y,hit.label],[65,20,'Menu']);
      assert.deepEqual(hit.bounds,[0,0,130,40]);
    }
    await page.getByTestId('first').evaluate(el=>el.onclick=e=>{
      if(e.isTrusted)document.querySelector('dialog').showModal();
    });
    const target=still.find(h=>h.target==='@first');
    await page.touchscreen.tap(target.x,target.y);
    const menu=await page.evaluate(visibleHits);
    assert.deepEqual(menu.map(h=>h.target).sort(),['#dialog[open] [role=menuitemradio]:last-child','Option']);
    const box=await page.getByRole('menuitemradio').boundingBox();
    for(const {x,y} of menu)assert(x>box.x&&x<box.x+box.width&&y>box.y&&y<box.y+box.height);
  }finally{
    await browser.close();
  }
});

test('the saved phone image distinguishes terrain from a blank canvas with a marker',async()=>{
  const browser=await chromium.launch({executablePath:chromePath(),args:['--mute-audio']});
  try{
    const page=await browser.newPage({viewport:{width:402,height:874}});
    await page.setContent(`<style>body{background:red}iframe{width:320px;height:200px;border:none}</style>
      <iframe sandbox="allow-scripts allow-same-origin"
        srcdoc="<style>body{margin:0;background:white}b{position:absolute;inset:94px 154px;background:#d7255b;border-radius:50%}</style>
        <canvas width='320' height='200'></canvas><b></b>"></iframe>`);
    const target=page.frameLocator('iframe').locator('canvas');
    await target.waitFor({state:'visible'});
    const read=async()=>inspectCanvas(page,await page.screenshot(),target);
    const blank=await read();
    assert(blank.dominant>.98);
    assert(!paintedScene(blank));
    await target.evaluate(canvas=>{
      const paint=canvas.getContext('2d');
      const ramp=paint.createLinearGradient(0,0,320,200);
      ramp.addColorStop(0,'#bad8ef');
      ramp.addColorStop(1,'#0b303b');
      paint.fillStyle=ramp;
      paint.fillRect(0,0,320,200);
    });
    const visible=await read();
    assert.equal(visible.rect[2],320);
    assert(paintedScene(visible));
  }finally{
    await browser.close();
  }
});

test('recorded Activity tap matches the PNG pair and rejects stale or ambiguous evidence',async t=>{
  const base=process.env.WALK_PG_OUT||'dist/new/walk/pgmaps';
  const file=join(base,'walk.json');
  if(!existsSync(file))return t.skip('No private walk available');
  const {track}=JSON.parse(readFileSync(file,'utf8'));
  if(!track?.captures[0]?.hits||track.error)return t.skip('Activity proof not available');
  const {tapMap}=await import('./tap-map.cjs');
  const [first,second]=track.captures;
  const rows=[],assets=[];
  for(const {screen} of [first,second]){
    const {id,image,app,build}=screen,bytes=readFileSync(join(base,image));
    rows.push({id,app,build,asset:id,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)});
    assets.push({id,digest:createHash('sha256').update(bytes).digest('hex')});
  }
  const links=()=>tapMap(rows,assets,{},{},{},{track});
  const event=track.events[first.eventCount];
  assert.equal(event.target,'@activity-picker');
  assert.equal(links()[first.screen.id][0].to,second.screen.id);
  const y=event.y;
  event.y=-1;
  assert.deepEqual(links(),{});
  event.y=y;
  const signature=first.signature;
  first.signature='outdated';
  assert.deepEqual(links(),{});
  first.signature=signature;
  first.hits.push(first.hits.find(h=>h.target===event.target));
  assert.deepEqual(links(),{});
});
