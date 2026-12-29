import inventory from '../pgmaps/inventory.cjs';
// This test serves exactly one local HTML file. No installed app or Swift toolchain is used.
import assert from 'node:assert/strict';
import {createReadStream, readFileSync, mkdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {chromium} from 'playwright-core';
import {chromePath} from '../../../src/runtimes/web.js';
import {editBinder,tapSwift} from '../test-binder.js';

const file=process.env.LAB_FILE || 'dist/AppPath-lab.html';
const out=process.env.PORTABLE_OUT || 'dist/portable';
mkdirSync(out,{recursive:true});
const server=createServer((req,res)=>{
  if(req.url==='/favicon.ico'){res.writeHead(204);res.end();return;}
  if(req.url.split('?')[0]!=='/'){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
  createReadStream(file).pipe(res);
});
const opaque=process.argv.includes('--opaque');
const browser=await chromium.launch({
  executablePath:chromePath(),args:['--enable-unsafe-swiftshader'],
  ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})
});
const p=await browser.newPage({viewport:{width:1440,height:1000},hasTouch:true});
p.setDefaultTimeout(45000);
const errors=[];
p.on('pageerror',e=>errors.push(e.message.slice(0,180)));
const shot=async (name,fullPage=false)=>{
  await p.waitForTimeout(400);
  await p.screenshot({path:out+'/'+name+'.png',fullPage});
};
const slot=(i)=>p.locator('figure.slot').nth(i);
const phone=(i)=>slot(i).frameLocator('iframe');
const switchTo=(i,mode)=>slot(i).locator('.mode').selectOption(mode);
const screen=(i,key)=>slot(i).locator('.route').selectOption(key);
const preset=name=>p.locator('[data-preset="'+name+'"]').click();
const layout=async()=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),p.viewportSize().width);
const checkStateUI=async()=>{
  await switchTo(0,'stateui');
  const ui=phone(0);
  const button=name=>ui.getByRole('button',{name,exact:true});
  const find=text=>ui.getByText(text,{exact:true}).first().waitFor();
  await find('Copies: 1  ·  $42');
  await button('Add copy').tap();
  await button('Save stop').tap();
  await find('Copies: 2  ·  $84');
  await find('Stop 180053 saved');
  await shot('stateui');
  await button('Remove').press('Enter');
  await button('Remove stop').tap();
  await find('Copies: 1  ·  $42');
  await find('Stop 180053');
  await find('Save stop');
  console.log('OK StateUI, browser WASM and DOM, copy, save, keyboard removal and reset');
};
const checkMap=async()=>{
  const map=phone(0);
  await map.getByLabel(/Explorer\. .*results/).first().waitFor();
  await map.getByRole('tab',{name:'Explore'}).waitFor();
  const choices=await slot(0).locator('.route option').evaluateAll(nodes=>nodes.map(n=>[n.value,n.text]));
  assert.deepEqual(choices,inventory.all.map(([id,title])=>[id,title]));
  const coverage=await p.locator('#pg-coverage').textContent();
  assert(coverage.includes(inventory.app+' screens and interactions, '+inventory.maps+' catalogue maps and the opening views of '+inventory.project+' projects'));
  // Count the saturated warm/cool markers in the *middle* of the map. A
  // canvas and the results count alone can both be present on a blank map.
  const start=Date.now();
  let dots=0;
  do{
    await p.waitForTimeout(900);
    const png=await slot(0).locator('.stage').screenshot();
    dots=await p.evaluate(async data=>{
      const bitmap=await createImageBitmap(new Blob([data],{type:'image/png'}));
      const w=bitmap.width,h=bitmap.height;
      const ctx=new OffscreenCanvas(w,h).getContext('2d');
      ctx.drawImage(bitmap,0,0);
      bitmap.close();
      const pixels=ctx.getImageData(w*.1,h*.28,w*.8,h*.38).data;
      let count=0;
      for(let i=0;i<pixels.length;i+=4)if(Math.abs(pixels[i]-pixels[i+2])>95)count++;
      return count;
    },new Uint8Array(png));
  }while(dots<280 && Date.now()-start<45000);
  assert(dots>=280,'no color markers on the map');
  await phone(1).locator('[aria-label="First editions"]').waitFor({state:'attached'});
  await shot(opaque?'opaque':'apps');
  console.log('OK live map markers, '+inventory.entries+' choices and TCGer SwiftUI in '+(opaque?'an opaque origin':'the served file'));
};
async function checkStory(deepLink=false){
  if(!deepLink)await preset('story');
  const pg=phone(0);
  const tab=n=>pg.getByTestId('story-tab-'+n);
  await tab(0).waitFor({timeout:60000});
  const widget=pg.locator('iframe[data-widget="StoryDOM"]').first();
  await widget.waitFor({state:'attached'});
  await pg.getByTestId('story-chapter-0').waitFor();
  assert.equal(await slot(0).locator('.route').inputValue(),'project-example-prague');
  const mode=pg.getByTestId('story-mode');
  assert((await mode.boundingBox()).height<65);
  if(!deepLink){
    await slot(1).locator('img').evaluate(el=>el.decode());
    await p.waitForTimeout(2500);
    await shot(opaque?'opaque-story':'story');
  }
  await tab(1).tap();
  const chapter=pg.getByTestId('story-chapter-1');
  await chapter.evaluate(el=>new Promise((resolve,reject)=>{
    const t=performance.now();
    function verify(){
      const r=el.closest('[data-testid="story-narrative"]').getBoundingClientRect();
      if(r.height>160 && r.height<innerHeight && Math.abs(el.getBoundingClientRect().top-r.top)<5)return resolve();
      if(performance.now()-t>10000)return reject(Error('Chapter offset'));
      requestAnimationFrame(verify);
    }
    verify();
  }));
  console.log('OK '+(deepLink?'gallery link':'story preset')+', isolated media and chapter navigation');
}
async function checkRune(){
  await preset('dom');
  const other=phone(1);
  const button=name=>other.getByRole('button',{name,exact:true}).first();
  const appears=s=>other.getByText(s,{exact:true}).first().waitFor();
  const noGaps=async()=>{
    const root=other.locator('#app');
    assert.equal(await root.getAttribute('data-omitted'),'');
    assert(await root.evaluate(el=>[el,...el.querySelectorAll('.scroll')].every(n=>n.scrollWidth<=n.clientWidth+1)));
  };
  await appears('$129.00');
  await phone(0).locator('[aria-label="First editions"]').waitFor({state:'attached'});
  await noGaps();
  await shot(opaque?'opaque-dom':'dom');
  await button('First editions').tap();
  await appears('Sunburst');
  const quantity=async n=>assert.equal(await other.getByText('Sunburst',{exact:true}).evaluate(el=>el.closest('.hstack').querySelector(':scope > .text').textContent),String(n));
  await quantity(2);
  await button('+').press('Enter');
  await quantity(3);
  await button('−').tap();
  await quantity(2);
  await button('−').tap();
  await quantity(1);
  assert(await button('−').isDisabled());
  await button('+').tap();
  await button('+').press('Space');
  await quantity(3);
  await noGaps();
  await shot('dom-edit');
  await button('‹ Back').tap();
  await appears('$143.00');
  await appears('13');
  await shot('dom-result');
  await phone(0).locator('[aria-label*="TOTAL COPIES 12"]').waitFor({state:'attached'});
  await button('Settings').press('Enter');
  const toggle=other.getByRole('switch',{name:'Show pricing'});
  await toggle.press('Space');
  assert.equal(await toggle.getAttribute('aria-checked'),'false');
  await button('Home').tap();
  await appears('13');
  assert.equal(await other.getByText(/\$/).count(),0);
  await button('Collections').tap();
  await other.getByRole('button',{name:/^Trade binder\b/}).tap();
  for(const name of ['Twilight','Tempest','North Star'])await appears(name);
  await noGaps();
  await button('Settings').tap();
  await toggle.tap();
  await button('Home').tap();
  await appears('$143.00');
  await p.getByLabel('Restart preview B').click();
  await appears('$129.00');
  await screen(1,'probe');
  await button('Add copy').tap();
  await button('Save stop').tap();
  await appears('Stop 180053 saved');
  await other.getByText(/\$84/).waitFor();
  await button('Remove stop').press('Enter');
  await button('Remove').press('Space');
  await other.getByText(/\$42/).waitFor();
  await button('Save stop').waitFor();
  await noGaps();
  console.log('OK Rune HTML, quantity limit, 13 copies, $143, pricing visibility, both binders, reset and transit');
}


async function checkCacao(){
  await preset('svg');
  const uikit=phone(0),svg=phone(1);
  const label=t=>svg.locator('text').filter({hasText:t});
  const appears=t=>label(t).first().waitFor({timeout:28000});
  const choose=t=>svg.getByText(t,{exact:true}).first().tap({timeout:8000});
  const omitted=async()=>assert.equal(await svg.locator('#app').getAttribute('data-omitted'),'');
  await appears('$129.00');
  await uikit.locator('[aria-label="First editions"]').waitFor({state:'attached'});
  await omitted();
  await shot(opaque?'opaque-svg':'svg');
  await tapSwift(p,uikit,'First editions');
  await uikit.locator('[aria-label="Sunburst"]').waitFor({state:'attached'});
  await choose('First editions');
  await appears('Sunburst');
  await omitted();
  const quantity=async count=>{
    const lines=await svg.locator('text').allTextContents();
    assert.equal(lines[lines.indexOf('Sunburst')+3],String(count));
  };
  await quantity(2);
  await choose('+');
  await quantity(3);
  await tapSwift(p,uikit,'+');
  await shot('stepper');
  await choose('‹ Back');
  await tapSwift(p,uikit,'‹ Back');
  await appears('$143.00');
  await appears(/^13$/);
  await uikit.locator('[aria-label*="TOTAL COPIES 13"]').waitFor({state:'attached'});
  await uikit.locator('[aria-label*="$143.00"]').waitFor({state:'attached'});
  await shot('updated');
  await choose('Collections');
  await choose('Trade binder');
  for(const card of ['Twilight','North Star','Tempest'])await appears(card);
  await choose('‹ Back');
  await choose('Settings');
  await appears('Show pricing');
  await omitted();
  await p.getByLabel('Restart preview B').click();
  await appears('$129.00');
  await uikit.locator('[aria-label*="TOTAL COPIES 13"]').waitFor({state:'attached'});
  console.log('OK two working renderers, 2 → 3 Sunburst, $129 → $143 and isolated reset');
}
async function checkSwiftUI(){
  const other=phone(1);
  const key=(name,key)=>other.getByRole('button',{name,exact:true}).press(key);
  const expect=async s=>other.locator('text').filter({hasText:s}).first().waitFor({timeout:12000});
  await key('Add copy','Enter');
  await expect('$84');
  await key('Save stop','Space');
  await expect('180053 saved');
  await shot('both-tests');
  await key('Remove','Enter');
  await key('Remove stop','Space');
  await expect('$42');
  assert.equal(await other.getByText(/180053 saved/).count(),0);
  console.log('OK Cacao accessibility tree, Enter, Space and undo');
}
async function checkCaptures(){
  const choices=await slot(0).locator('.mode option').evaluateAll(nodes=>nodes.map(n=>n.value));
  for(const [mode,n] of [['reader',4],['swift',14],['mysim',5],['full',23],['openkit',7],['sim',1],['isomer',13],['isim',20],['linux',26],['rust',12]]){
    assert(choices.includes(mode));
    await switchTo(0,mode);
    const rows=await slot(0).locator('.route option').evaluateAll(nodes=>nodes.map(n=>n.value));
    assert(rows.length>=n);
    for(const id of rows){
      if(rows.length>1)await screen(0,id);
      if(mode==='isomer'){
        const label=await slot(0).locator('canvas').getAttribute('aria-label');
        assert(label.length>4,id);
        if(id==='3')assert.match(label,/143\.00/);
        if(id==='10')assert.match(label,/180053 saved/);
      }else await slot(0).locator('img').evaluate(img=>img.decode());
    }
  }
  console.log('OK decoded every isim, ios-runtime, SwiftAnywhere, OpenUIKit, MyOpenSim, SimuWeb and Isomer capture');
  if(await p.locator('[data-preset=inventory]').isVisible()){
    await preset('inventory');
    assert.equal(await slot(0).locator('.route option').count(),60);
    assert.equal(await slot(1).locator('.route option').count(),50);
    assert.equal(await slot(0).locator('.route').inputValue(),'linux-add-home');
    assert.equal(await slot(1).locator('.route').inputValue(),'edit-more-copies');
    await shot('both-inventory');
  }
}
try{
  if(opaque){
    // A single DevTools message can exceed Chromium's limit. Keep this
    // document on about:blank with its original opaque origin.
    const html=readFileSync(file,'utf8');
    const chunk=4*1024*1024;
    await p.evaluate(()=>document.open().readyState);
    for(let i=0;i<html.length;i+=chunk)
      await p.evaluate(s=>document.write(s),html.slice(i,i+chunk));
    await p.evaluate(()=>document.close());
    await p.waitForLoadState('domcontentloaded',{timeout:120000});
    assert.equal(await p.evaluate(()=>self.origin),'null');
  }
  else{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    await p.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'domcontentloaded',timeout:120000});
  }
  await checkMap();
  await layout();
  if(opaque){await checkStory();await checkCacao();await checkRune();await checkStateUI();}
  if(!opaque){
    await editBinder(p,phone(1));
    await shot('binder');
    await p.getByLabel('Restart preview B').click();
    await phone(1).locator('[aria-label="Folder BINDERS 2"]').waitFor({state:'attached'});
    await phone(0).getByRole('tab',{name:'Maps'}).click();
    await phone(0).getByTestId('mode-parks').waitFor();
    await preset('maps');
    const first=phone(0),second=phone(1);
    const handle=first.locator('.pg-handle');
    await first.locator('[data-detent=medium]').waitFor();
    await second.getByRole('dialog').first().waitFor();
    assert.equal(await second.getByRole('tablist').count(),0);
    await first.getByLabel(/Explorer\. .*results/).first().waitFor();
    await p.waitForTimeout(1500);
    await shot('maps');
    const bar=await handle.boundingBox();
    await p.mouse.move(bar.x+bar.width/2,bar.y+7);
    await p.mouse.down();
    await p.mouse.move(bar.x+bar.width/2,bar.y-225,{steps:7});
    await p.mouse.up();
    await first.locator('[data-detent=large]').waitFor();
    await handle.press('ArrowDown');
    await first.locator('[data-detent=medium]').waitFor();
    await handle.press('Escape');
    await first.getByRole('dialog').waitFor({state:'hidden'});
    await second.getByRole('dialog').first().waitFor();
    console.log('OK independent sheets and reset');
    await checkStory();
    await checkCacao();
    await checkRune();
    await checkStateUI();
    await preset('project');
    await slot(0).locator('.build-message .subtle').waitFor();
    assert.equal(await slot(0).locator('.badge').innerText(),'Local file');
    await slot(0).locator('.build-message .subtle').click();
    await slot(1).locator('img').evaluate(el=>el.decode());
    await shot('tcger-app');
    assert.equal(await p.locator('[data-preset="native"]').isVisible(),false);
    await preset('isim');
    await p.locator('.slot .stage img').evaluateAll(els=>Promise.all(els.map(el=>el.decode())));
    await shot('isim');
    await screen(0,'isim-updated');
    await shot('isim-edited');
    await preset('iosbuilds');
    await p.locator('.slot .stage img').evaluateAll(els=>Promise.all(els.map(el=>el.decode())));
    await shot('iosbuilds');
    await screen(0,'linux-favorites');
    await screen(1,'full-favorites');
    await p.locator('.slot .stage img').evaluateAll(els=>Promise.all(els.map(el=>el.decode())));
    await shot('iosbinders');
    await preset('rust');
    await p.locator('.slot .stage img').evaluateAll(els=>Promise.all(els.map(el=>el.decode())));
    await shot('rust');
    await preset('icons');
    await shot('icons');
    await preset('ios');
    await phone(0).locator('[aria-label="First editions"]').waitFor({state:'attached'});
    await shot('swift');
    await slot(1).locator('img').click();
    await p.locator('dialog img').evaluate(img=>img.decode());
    await p.keyboard.press('Escape');
    await preset('tests');
    const swift=phone(0);
    if(await slot(0).locator('iframe').count()){
      const tap=async name=>swift.getByText(name,{exact:true}).last().click();
      await tap('Add copy');
      await tap('Save stop');
      await swift.getByText(/Stop 180053 saved/).first().waitFor();
      assert.match(await swift.locator('body').innerText(),/\$84/);
      await checkSwiftUI();
      await shot('tests');
      await tap('Remove');
      await tap('Remove stop');
      await swift.getByText(/\$42/).first().waitFor();
      assert.doesNotMatch(await swift.locator('body').innerText(),/Stop 180053 saved/);
      console.log('OK compiled SwiftOpenUI buttons and state reset');
    }
    await checkCaptures();
    await p.locator('#results').click();
    await p.locator('#findings').getByText('See probes',{exact:true}).click();
    assert.equal(await p.locator('#matrix tr').count(),15);
    assert.equal(await p.locator('#matrix td:nth-child(7)').count(),15);
    for(const [i,count] of [[2,15],[3,15],[4,6],[5,15],[6,15],[7,0],[8,7],[9,5],[10,14],[11,15]])
      assert.equal(await p.locator('#matrix .pass:nth-child('+i+')').count(),count);
    assert.equal(await p.locator('#run tr').count(),4);
    assert.match(await p.locator('#run tr').nth(1).innerText(),/0 of 2/);
    assert.match(await p.locator('#run tr').nth(2).innerText(),/UITabBarDelegate/);
    assert.match(await p.locator('#run tr').last().innerText(),/NSObject tab coordinator/);
    await p.locator('#matrix summary').first().click();
    await p.locator('#matrix pre').first().waitFor();
    await p.locator('#matrix summary').first().click();
    await p.locator('#credits').click();
    await p.locator('#licences pre').getByText(/Apache License/).first().waitFor({state:'attached'});
    await p.locator('#licences summary').click();
    await p.evaluate(()=>scrollTo(0,0));
    await shot('report',true);
    await p.setViewportSize({width:320,height:680});
    await layout();
    await p.setViewportSize({width:390,height:844});
    await layout();
    await p.locator('#findings').getByText('See client',{exact:true}).click();
    await phone(0).locator('[aria-label="First editions"]').waitFor({state:'attached'});
    await layout();
    await shot('mobile',true);
    await p.locator('#phones button').last().click();
    await slot(1).locator('img').waitFor();
    assert.equal(await slot(0).isVisible(),false);
    await layout();
    await shot('mobile-rn',true);
    await p.setViewportSize({width:320,height:680});
    await layout();
    await shot('narrow',true);
    console.log('OK evidence, 15 UIKit checks, phone switch and responsive widths');
    await p.setViewportSize({width:1350,height:960});
    await p.goto('http://127.0.0.1:'+server.address().port+'/?view=project-example-prague',{waitUntil:'domcontentloaded',timeout:120000});
    await checkStory(true);
  }
  assert.deepEqual(errors,[]);
}catch(error){
  console.error('Browser errors',errors);
  await shot('failed').catch(()=>{});
  throw error;
}finally{
  await browser.close();
  server.close();
}
