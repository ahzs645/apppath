// Verify the offline comparison report independently of AppPath-lab.html.
import {mkdirSync,readFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {chromePath} from '../../../src/runtimes/web.js';

const out=process.env.REPORT_OUT||'dist/report';
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:chromePath()});
const p=await browser.newPage({viewport:{width:1400,height:1090}});
p.setDefaultTimeout(15000);
const errors=[],urls=[];
p.on('pageerror',e=>errors.push(e.message.slice(0,180)));
await p.route('**/*',async r=>{urls.push(r.request().url().slice(0,100));await r.abort()});
const $=s=>p.locator(s);
async function layout(){
  const size=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
  assert.equal(size[0],size[1],'page overflow');
}
const shot=(name)=>p.screenshot({path:out+'/'+name+'.png'});
const decode=async()=>assert.deepEqual(await $('figure img').evaluateAll(els=>Promise.all(els.map(async img=>{
  await img.decode();return img.naturalHeight>600 && img.naturalWidth>280;
}))),[true,true]);
try{
  await p.setContent(readFileSync(process.env.REPORT_FILE||'dist/AppPath-results.html','utf8'),{waitUntil:'domcontentloaded'});
  await layout();
  await decode();
  await shot('report');
  const count=await $('#example option').count();
  assert(count>=10);
  const options=new Set();
  for(let i=0;i<count;i++){
    const title=await $('#title').innerText();
    assert(!options.has(title));
    options.add(title);
    assert.match(await $('#compare').getAttribute('href'),/AppPath-(lab\.html\?compare=[\w-]+|Glass\.html\?(scene=(chats|groceries)|page=(maps|settings)))/);
    await decode();
    if(title.endsWith('with SF Pro'))await shot('reference-'+i);
    await $('#next').click();
  }
  assert.equal(await $('#example').inputValue(),'0');
  if(await $('#fidelity').isVisible()){
    assert(await $('#store').isVisible());
    assert.equal(await $('#release-table tr').count(),10);
    const releases=await $('#release-screen option').evaluateAll(els=>els.map(el=>el.value));
    assert.equal(new Set(releases).size,10);
    for(const browser of ['WebKit','Chromium']){
      await $('#release-engine').selectOption(browser);
      let visited=0;
      for(const key of releases){
        await $('#release-screen').selectOption(key);
        assert.deepEqual(await $('#release-phone img').evaluate(async img=>{
          await img.decode();
          return [img.naturalWidth,img.naturalHeight];
        }),[440,956]);
        assert.equal(await $('#release-live').getAttribute('href'),'AppPath-Glass.html?scene=store&view='+key+'&layout=overlay');
        assert.equal(await $('#release-pair').getAttribute('href'),'AppPath-Glass.html?scene=store&view='+key);
        assert.match(await $('#release-source').getAttribute('href'),/^https:\/\/apps\.apple\.com\/us\/app\//);
        for(const button of await $('#release-areas button').all()){
          await button.evaluate(el=>el.click());
          const current=await $('#release-areas [aria-current="true"] button').textContent();
          assert.equal(current,await button.textContent());
          assert(await $('#release-phone i').evaluate(el=>{
            const r=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect();
            return r.width>0 && r.height>0 && r.left>=p.left && r.right<=p.right && r.top>=p.top && r.bottom<=p.bottom;
          }));
          visited++;
        }
      }
      assert.equal(visited,45);
      await $('#release-mode').selectOption('type');
      let labels=0;
      for(const key of releases){
        await $('#release-screen').selectOption(key);
        assert.deepEqual(await $('#release-crop img').evaluate(async img=>{
          await img.decode();
          return [img.naturalWidth,img.naturalHeight];
        }),[1320,2868]);
        // Exercise every label and verify that both outlines fit the
        // magnified live image, including at a reduced browser width.
        labels+=await $('#release-areas button').evaluateAll(buttons=>{
          for(const button of buttons){
            button.click();
            const sample=document.querySelector('#release-crop');
            const box=sample.getBoundingClientRect();
            const fits=[...sample.querySelectorAll('b,i')].every(e=>{
              const r=e.getBoundingClientRect();
              return r.width>0 && r.height>0 && r.left>=box.left-.1 && r.right<=box.right+.1 &&
                r.top>=box.top-.1 && r.bottom<=box.bottom+.1;
            });
            if(!fits||document.querySelector('#release-word').textContent!==button.textContent)
              throw Error('Bad text crop for '+button.textContent);
            const strokes=document.querySelector('#release-strokes');
            if(strokes.hidden||!/% by brightness/.test(strokes.textContent)||/NaN|Infinity/.test(strokes.textContent))
              throw Error('Missing stroke comparison for '+button.textContent);
            if(button.textContent==='Last Opened'&&!strokes.textContent.includes('% by color'))
              throw Error('Missing tinted comparison');
            if(button.textContent==='3 trails'&&!strokes.textContent.includes('% with local background'))
              throw Error('Missing local background comparison');
          }
          return buttons.length;
        });
      }
      assert.equal(labels,120);
      await $('#release-mode').selectOption('area');
    }
    await $('#release-screen').selectOption('parks');
    await $('#release-areas button').nth(2).click();
    await $('#store').evaluate(el=>el.scrollIntoView());
    await shot('release');
    await $('#release-mode').selectOption('type');
    await $('#release-lines').check();
    await $('#release-areas button').nth(3).click();
    await $('#store').evaluate(el=>el.scrollIntoView());
    await shot('release-type');
    await $('#release-mode').selectOption('area');
    await $('#release-all summary').click();
    await $('#release-all').evaluate(el=>el.scrollIntoView());
    await shot('release-method');
    assert.match(await $('#release-total').textContent(),/45 of 45/);
    await $('#release-all summary').click();
    console.log('PASS 10 App Store pairs, 20 live screenshots, 90 interactive placements');
    assert.equal(await $('#measured tr').count(),4);
    assert.equal(await $('#font-rows tr').count(),4);
    assert.equal(await $('#font-rows tr').first().locator('td').nth(1).textContent(),'76 / 76');
    assert.equal(await $('#font-rows tr').first().locator('td').nth(3).textContent(),'76 / 76');
    await $('#face-test summary').click();
    await $('#fidelity').evaluate(el=>el.scrollIntoView());
    await shot('typefaces');
    await $('#face-test summary').click();
    await $('#positions summary').click();
    for(const [scene,n] of [['chats',39],['groceries',37]]){
      await $('#sample').selectOption(scene);
      assert.equal(await $('#label-table tr').count(),n);
      assert.equal(await $('#focus-label option').count(),n);
      assert((await $('#color-table tr').count())>=6);
      for(const label of await $('#focus-label option').allTextContents()){
        await $('#focus-label').selectOption(label);
        await p.waitForFunction((name)=>document.getElementById('inspect').dataset.label===name,label);
        const visible=await $('#inspect canvas').evaluateAll(nodes=>nodes.map(canvas=>{
          const ctx=canvas.getContext('2d');
          const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
          let min=255,max=0;
          for(let i=0;i<pixels.length;i+=16){
            min=Math.min(min,pixels[i]);max=Math.max(max,pixels[i]);
          }
          return max-min>15;
        }));
        assert.deepEqual(visible,[true,true,true],label+' has a blank sample');
      }
      await $('#label-table button').nth(2).click();
      assert.equal(await $('#focus-label').inputValue(),await $('#label-table button').nth(2).textContent());
      await p.waitForFunction(()=>document.getElementById('inspect').dataset.label);
      await $('#fidelity').evaluate(el=>el.scrollIntoView());
      await shot('labels-'+scene);
      assert.equal(await $('#overlay').getAttribute('href'),'AppPath-Glass.html?scene='+scene+'&layout=overlay&size=1');
    }
    await $('#positions summary').click();
  }
  await $('#prev').click();
  assert.equal(await $('#example').inputValue(),String(count-1));
  await $('.shot').first().click();
  await $('dialog img').evaluate(el=>el.decode());
  await p.keyboard.press('Escape');
  await $('#example').selectOption('1');
  await decode();
  await shot('binder');
  assert.equal(await $('#calls tr').count(),4);
  assert.equal(await $('.score').count(),10);
  assert.equal(await $('#matrix tbody tr').count(),15);
  await $('#diff').check();
  assert.equal(await $('#matrix tbody tr').count(),9);
  await $('#left').selectOption('isim');
  await $('#right').selectOption('isim26');
  assert.equal(await $('#matrix tbody tr').count(),1);
  assert.match(await $('#matrix tbody').innerText(),/UIGlassEffect/);
  await $('#matrix summary').first().click();
  await $('#matrix pre').waitFor();
  await $('#diff').uncheck();
  await $('#matrix').scrollIntoViewIfNeeded();
  const scores=await $('.scores').evaluate(e=>e.getBoundingClientRect().top+scrollY);
  await p.evaluate(y=>scrollTo(0,y-165),scores);
  await shot('checks');
  const all=await $('#records .row').count();
  let total=0;
  for(const evidence of ['prior','recent','read']){
    await $('#kind').selectOption(evidence);
    const n=await $('#records .row').count();
    assert(n>=4);
    total+=n;
  }
  assert.equal(total,all);
  await $('#kind').selectOption('');
  await $('#search').fill('ios-runtime');
  assert.equal(await $('#records .row').count(),1);
  await $('#search').fill('No such 2590');
  assert.equal(await $('#records .row').count(),0);
  await $('#search').clear();
  assert.equal(await $('#records .row').count(),all);
  await $('#example').selectOption('0');
  for(const width of [840,390,320]){
    await p.setViewportSize({width,height:910});
    await p.evaluate(()=>scrollTo(0,0));
    await decode();await layout();
    await shot('phone-'+width);
    if(await $('#store').isVisible()){
      await $('#store').evaluate(el=>el.scrollIntoView());
      await layout();
      await shot('release-'+width);
      await $('#release-mode').selectOption('type');
      await $('#release-areas button').nth(3).click();
      await $('#release-crop img').evaluate(img=>img.decode());
      await $('#release-sample').evaluate(el=>el.scrollIntoView({block:'center'}));
      await layout();
      await shot('release-type-'+width);
      await $('#release-mode').selectOption('area');
    }
    await $('#projects').scrollIntoViewIfNeeded();
    await layout();
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(urls,[]);
  console.log('PASS',count,'pairs',all,'research rows, 150 checks, 4 widths, filters and no network calls');
} catch(e) {
  console.error(errors,urls);
  await shot('failed').catch(()=>{});
  throw e;
} finally{await browser.close()}
