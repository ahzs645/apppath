// Exercise the Swift bridge through the same Expo root that the site loads.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';

const base = new URL('lab/pgmaps-uikit/', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const out = process.env.CONTROLS_OUT || 'dist/controls';
mkdirSync(out, { recursive: true });
const catalog = JSON.parse(readFileSync('scripts/apps/pgmaps/catalogue.json', 'utf8'));
const browser = await chromium.launch({
  executablePath: chromePath(), args: ['--enable-unsafe-swiftshader'],
  ...(process.env.LAB_PROXY ? { proxy: { server: process.env.LAB_PROXY, bypass: 'localhost,127.0.0.1' } } : {}),
});
const errors = [];
const p = await browser.newPage({ viewport: {width:402,height:874},hasTouch:true });
p.on('pageerror', (error) => errors.push(error.message));
const timeoutScale = Number(process.env.PGMAPS_TEST_SCALE || 1);
assert(timeoutScale >= 1 && timeoutScale <= 6);
p.setDefaultTimeout(30000 * timeoutScale);
const pause = (ms=350) => p.waitForTimeout(ms);
const capture = async (name) => { await pause(); await p.screenshot({path: out+'/'+name+'.png'}); };
const tab = (name) => p.getByRole('tab',{name,exact:true});
const selected = (name) => p.getByTestId('current-'+name.toLowerCase()).waitFor();
const center = async (element) => {
  const r = await element.boundingBox();
  return { x:r.x+r.width/2, y:r.y+r.height/2 };
};
async function swipe(from,to,method='touch') {
  if(method==='mouse'){
    await p.mouse.move(from.x,from.y); await p.mouse.down();
    await p.mouse.move(to.x,to.y,{steps:12}); await p.mouse.up();
    return;
  }
  const session = await p.context().newCDPSession(p);
  const send = (type,touchPoints) => session.send('Input.dispatchTouchEvent',{type,touchPoints});
  await send('touchStart',[from]);
  for(let i=1;i<=10;i++)
    await send('touchMove',[{x:from.x+(to.x-from.x)*i/10, y:from.y+(to.y-from.y)*i/10}]);
  await send('touchEnd',[]);
  await session.detach();
}
const dialog = p.locator('[data-detent]');
const waitDetent = async (key) => {
  const panel = p.locator('[data-detent="'+key+'"]');
  await panel.waitFor();
  await panel.evaluate(async (element) => {
    // Wait for the actual spring on admission and on detent changes.
    // Map layers and loading spinners may run indefinitely.
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    await Promise.allSettled(element.getAnimations().map(effect=>effect.finished));
  });
};
async function testTabs() {
  await p.goto(base+'?page=maps',{waitUntil:'domcontentloaded'});
  await selected('Maps');
  await p.getByTestId('mode-parks').waitFor();
  const title = ['Explore','Maps','Saved','Field'];
  assert.deepEqual(await p.getByRole('tab').evaluateAll((nodes)=>nodes.map((n)=>n.ariaLabel)),title);
  assert.equal(await p.getByRole('tablist').innerText(), '');
  assert.equal(await p.locator('[aria-selected=true][role=tab]').count(),1);
  const icons = await p.evaluate((list)=>list.map(([id,name])=>{
    const image = document.querySelector('[data-testid="'+id+'"] img');
    return {id,name,source:image?.dataset.symbol,icon:image?.dataset.icon,loaded:!!image?.naturalWidth};
  }),catalog);
  writeFileSync(out+'/catalogue.json',JSON.stringify(icons,null,2));
  assert.equal(icons.length,30);
  assert.equal(new Set(icons.map(i=>i.icon)).size,30);
  assert.deepEqual(icons.filter(i=>!i.source||!i.icon||i.icon==='Circle'||!i.loaded),[]);
  await capture('maps');
  await p.getByTestId('mode-density').scrollIntoViewIfNeeded();
  await pause(900);
  await capture('catalogue');
  console.log('OK',icons.length,'catalogue icons, Swift identifiers and labels');
  await swipe(await center(tab('Maps')),await center(tab('Saved')));
  await selected('Saved');
  await capture('saved');
  await swipe(await center(tab('Saved')),await center(tab('Field')),'mouse');
  await selected('Field');
  await pause();
  await capture('field');
  await tab('Field').press('ArrowRight');
  await selected('Explore');
  await tab('Explore').press('End');
  await selected('Field');
  await tab('Explore').tap();
  await selected('Explore');
  await p.getByLabel(/Explorer\. .*results/).first().waitFor();
  await pause(1000);
  await capture('explore');
  await swipe(await center(tab('Explore')), {x:215,y:658});
  await pause();
  await selected('Explore');
  await p.setViewportSize({width:320,height:640});
  await pause();
  const bar = await p.getByRole('tablist').boundingBox();
  // Fill positioning retains a 20pt inset on each side at this size.
  assert.deepEqual({ x:bar.x, width:bar.width },{ x:20, width:280 });
  await capture('narrow');
  await p.setViewportSize({width:402,height:874});
  console.log('OK tap, touch slide, mouse slide, cancellation, keyboard wrap and compact width');
}
async function testSheets() {
  await p.goto(base+'?page=search',{waitUntil:'domcontentloaded'});
  await waitDetent('medium');
  await p.getByText(/results ·/).first().waitFor({ timeout: 60000 * timeoutScale });
  assert.equal(await dialog.getAttribute('aria-modal'),'false');
  const m = await dialog.boundingBox();
  assert.deepEqual(m,{x:8,y:415,width:386,height:451});
  const handle = p.locator('.pg-handle');
  const before = await center(handle);
  await pause(950);
  await capture('search');
  const scale = p.getByTestId('map-scale').first();
  const initialScale = await scale.getAttribute('aria-label');
  assert.match(initialScale, /^Map scale,/);
  await p.mouse.move(180,275);
  await p.mouse.wheel(0,-550);
  await p.waitForFunction((old) => document.querySelector('[data-testid=map-scale]')?.ariaLabel?.startsWith('Map scale,') && document.querySelector('[data-testid=map-scale]').ariaLabel !== old,initialScale,{timeout:6000 * timeoutScale});
  await waitDetent('medium');
  await capture('zoom');
  await swipe(before,{x:before.x,y:92});
  await waitDetent('large');
  assert.equal(await dialog.getAttribute('aria-modal'),'true');
  // Search Explorer and Explorer share the portrait status area.
  assert.equal(await dialog.getAttribute('aria-label'),'Search Explorer');
  assert.deepEqual(await dialog.boundingBox(),{x:0,y:62,width:402,height:812});
  assert.equal(await p.locator('#mobile').evaluate(n=>n.inert),true);
  await capture('expanded');
  await handle.press('ArrowDown');
  await waitDetent('medium');
  await handle.click();
  await waitDetent('large');
  await handle.press('Home');
  await waitDetent('medium');
  await dialog.evaluate(node=>{
    const layer = node.closest('.pg-sheet-layer');
    const watch = new MutationObserver(()=>{
      if (!layer.dataset.closing) return;
      window.heightOnDismiss = node.getBoundingClientRect().height;
      watch.disconnect();
    });
    watch.observe(layer,{attributes:true,attributeFilter:['data-closing']});
  });
  await swipe(await center(handle),{x:192,y:811},'mouse');
  await dialog.waitFor({state:'hidden',timeout:6000 * timeoutScale});
  const releasedHeight = await p.evaluate(()=>window.heightOnDismiss);
  assert.ok(releasedHeight >= 60 && releasedHeight < 120, 'Sheet jumped to ' + releasedHeight + 'pt on release');
  assert.equal(await p.locator('#mobile').evaluate(n=>n.inert),false);
  await selected('Explore');
  await capture('dismissed');
  console.log('OK map zoom under search, touch expansion, keyboard, handle tap, modal blocking and downward dismissal');
}
async function testLocked() {
  await p.goto(base+'?page=project-where-is-north-bc',{waitUntil:'domcontentloaded'});
  await dialog.waitFor({timeout:50000 * timeoutScale});
  const handle=p.locator('.pg-handle');
  const compact=async()=>{
    await waitDetent('144');
    assert.equal(await dialog.getAttribute('data-locked'),'true');
    assert.equal(await dialog.getAttribute('aria-modal'),'false');
    // iOS counts 144 points from the home indicator and floats the sheet 8 from the edges.
    const {bottom}=await p.evaluate(()=>window.appPathSafeArea);
    const box=await dialog.boundingBox();
    assert(Math.abs(box.height-144-Math.max(0,bottom-8))<1);
    assert(Math.abs(box.x-8)<1 && Math.abs(box.y+box.height+8-p.viewportSize().height)<1);
    assert.equal(await p.locator('#mobile').evaluate(n=>n.inert),false);
  };
  await compact();
  await handle.press('Escape');
  await compact();
  await swipe(await center(handle),{x:195,y:862});
  await compact();
  const next=p.getByTestId('story-next');
  const prev=p.getByTestId('story-prev');
  const title=p.getByTestId('story-expand');
  const fit=async()=>{
    const r=await next.boundingBox(), l=await prev.boundingBox(),t=await title.boundingBox();
    assert(r.width>=41 && l.width>=41 && r.x+r.width<=p.viewportSize().width && l.x>=0);
    assert(t.x>=l.x+l.width && t.x+t.width<=r.x);
    assert.equal(await p.locator('.pg-sheet-body').evaluate(n=>n.scrollWidth-n.clientWidth),0);
  };
  await fit();
  const before=await title.getAttribute('aria-label');
  await next.tap();
  await p.waitForFunction(old=>document.querySelector('[data-testid="story-expand"]')?.ariaLabel!==old,before);
  await fit();
  await capture('next-chapter');
  await prev.tap();
  await p.waitForFunction(old=>document.querySelector('[data-testid="story-expand"]')?.ariaLabel===old,before);
  await capture('compact');
  await p.setViewportSize({width:320,height:640});
  await compact();
  await fit();
  await capture('compact-narrow');
  await p.setViewportSize({width:402,height:874});
  await compact();
  await handle.tap();
  await waitDetent('medium');
  assert.equal(await dialog.getAttribute('aria-modal'),'false');
  await capture('story-half');
  await handle.press('End');
  await waitDetent('large');
  assert.equal(await dialog.getAttribute('aria-modal'),'true');
  await handle.press('Escape');
  await waitDetent('large');
  await capture('story-full');
  await handle.press('Home');
  await compact();
  console.log('OK custom 144-point sheet, lock, compact to medium to full, return and map interaction');
}
try {
  if (!process.argv.includes('--locked')) {
    if (!process.argv.includes('--sheets')) await testTabs();
    await testSheets();
  }
  await testLocked();
  await p.goto(base+'?page=maps&controls=classic',{waitUntil:'domcontentloaded'});
  await selected('Maps');
  assert.equal(await p.getByRole('tablist').count(),0);
  await p.getByTestId('tab-field').click();
  await selected('Field');
  assert.deepEqual(errors,[]);
  console.log('OK classic controls can still be selected');
} catch(error) {
  console.error('Page exceptions',errors);
  await capture('failed');
  throw error;
} finally { await browser.close(); }
