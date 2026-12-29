import inventory from '../pgmaps/inventory.cjs';
import projects from '../pgmaps/projects.json' with {type:'json'};
import inputs from './guide-inputs.cjs';
// Verify filtering, keyboard controls, deep links and every embedded PNG.
import assert from 'node:assert/strict';
import { createReadStream, readFileSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import { chromePath } from '../../../src/runtimes/web.js';

const file=process.env.GUIDE_FILE||'dist/PGMaps-guide.html';
const output=process.env.GUIDE_OUT||'dist/gallery';
const stories=projects['Map stories'];
const titles=new Map(stories.map(([id,title])=>[id,title]));
const tour=JSON.parse(readFileSync(inputs.reader+'/audit.json','utf8'));
const tourChapters=tour.records.filter(row=>/^chapter-\d+$/.test(row.id));
const heading=tourChapters.find(row=>row.id==='chapter-4').selection.replace(/^Chapter \d+ of \d+, /,'');
const appViews=inventory.app+inventory.maps;
mkdirSync(output,{recursive:true});
const browser=await chromium.launch({executablePath:chromePath()});
// Stream the 100+ MB guide instead of serializing it as one DevTools command.
const server=createServer((req,res)=>{
  if(req.url!=='/'){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
  createReadStream(file).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+server.address().port+'/';
const page=await browser.newPage({viewport:{width:1280,height:1010}});
const external=[], errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,140)));
page.setDefaultTimeout(24000);
await page.route('**/*',async route=>{
  if(route.request().url()===url && route.request().isNavigationRequest())return route.continue();
  external.push(route.request().url().split('?')[0].slice(0,100));
  await route.abort();
});
const articles=page.locator('article');
const count=async n=>assert.equal(await articles.count(),n);
const input=page.locator('input');
const layout=async()=>{
  const size=await page.evaluate(()=>[document.documentElement.scrollWidth,window.innerWidth]);
  assert.equal(size[0],size[1],'overflow at '+size[1]);
};
const save=name=>page.screenshot({path:output+'/'+name+'.png'});
try {
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:120000});
  await articles.first().waitFor();
  await count(inventory.entries);
  await layout();
  const rows=await articles.evaluateAll(async nodes=>{
    const all=[];
    for(let i=0;i<nodes.length;i+=10) {
      const part=await Promise.all(nodes.slice(i,i+10).map(async node=>{
        const img=node.querySelector('img');
        img.loading='eager';
        await img.decode();
        return [img.naturalWidth,img.naturalHeight,node.querySelector('a').getAttribute('href')];
      }));
      all.push(...part);
    }
    return all;
  });
  assert(rows.every(([w,h,url])=>w===402 && h===874 && /^AppPath-lab\.html\?view=[\w-]+$/.test(url)));
  assert.deepEqual(rows.map(r=>r[2]),inventory.all.map(([id])=>'AppPath-lab.html?view='+id));
  await save('overview');
  await page.locator('#apps').click();
  await count(appViews);
  for(const id of ['unbc-floor-picker','unbc-library-desk','ski-last-spike','ski-last-spike-options','ski-last-spike-expanded']){
    const link='AppPath-lab.html?view='+id;
    await articles.filter({has:page.locator('a[href="'+link+'"]')}).locator('.capture').click();
    await page.locator('dialog img').evaluate(img=>img.decode());
    assert.equal(await page.locator('dialog a').first().getAttribute('href'),link);
    if(await page.locator('#open-app').count()){
      assert.equal(await page.locator('#open-app').getAttribute('href'),'AppPath-Glass.html?page='+id+'&focus=1');
    }
    await page.keyboard.press('Escape');
  }
  await page.locator('.jump a').nth(1).click();
  await count(inventory.maps);
  await page.locator('#projects').click();
  await count(inventory.project);
  // Use the same images the dialog lets visitors select.
  const additional=await page.evaluate(async()=>{
    const all=[];
    const picker=document.querySelector('#picture');
    const img=document.querySelector('dialog img');
    for(const button of document.querySelectorAll('article .extras .map-preview:first-child')){
      button.click();
      for(const option of picker.options){
        if(option.value==='opening')continue;
        picker.value=option.value;
        picker.dispatchEvent(new Event('change'));
        await img.decode();
        if(img.naturalWidth!==402 || img.naturalHeight!==874)throw Error(option.text);
        const link=document.querySelector('dialog a').getAttribute('href');
        if(option.value.startsWith('chapter-') && !link.endsWith('&chapter='+option.value.slice(8)))throw Error(link);
        if(['map','flat'].includes(option.value) && !link.endsWith('&map='+option.value))throw Error(link);
        all.push({key:option.value});
      }
      document.querySelector('#close').click();
    }
    return {flat:all.filter(x=>x.key==='flat').length,maps:all.filter(x=>x.key==='map').length,chapters:all.filter(x=>x.key.startsWith('chapter-')).length,total:all.length};
  });
  assert.equal(additional.maps,stories.length-1);
  assert.equal(additional.flat,1);
  const declared=Number((await page.title()).match(/(\d+) chapters/)[1]);
  assert.equal(additional.chapters,declared);
  if(!process.env.DRAFT_GUIDE) {
    const counts=stories.filter(([id])=>id!=='project-flight-paths').map(([id])=>JSON.parse(readFileSync(inputs.chapterFolder(id)+'/summary.json','utf8')).count);
    assert.equal(counts.length,additional.maps);
    assert.equal(declared,counts.reduce((a,b)=>a+b,0));
  }
  assert.equal(additional.total,additional.maps+additional.chapters+2);
  console.log('OK extra gallery images',additional);
  await page.locator('#stories').click();
  await count(stories.length);
  await articles.first().locator('.map-preview').first().click();
  assert.equal(await page.locator('#picture').inputValue(),'map');
  await page.locator('dialog img').evaluate(el=>el.decode());
  await save('full-map');
  await page.locator('#close').click();
  await page.locator('#projects').click();
  await articles.first().locator('.capture').click();
  const name=()=>page.locator('#name').textContent();
  const first=await name();
  await page.locator('#next').click();
  assert.notEqual(await name(),first);
  await page.keyboard.press('ArrowLeft');
  assert.equal(await name(),first);
  await page.keyboard.press('ArrowLeft');
  assert.equal(await name(),await articles.last().locator('h2').textContent());
  await page.keyboard.press('ArrowRight');
  assert.equal(await name(),first);
  await page.locator('#close').click();
  await input.fill('zzzzzz');
  await count(0);
  await input.fill(titles.get(tour.book).toLowerCase());
  await count(1);
  await page.locator('.capture').click();
  assert.equal(await name(),titles.get(tour.book));
  assert.equal(await page.locator('dialog a').first().getAttribute('href'),'AppPath-lab.html?view='+tour.book);
  await page.locator('dialog img').evaluate(el=>el.decode());
  await save('prague');
  const picture=page.locator('#picture');
  await picture.selectOption('chapter-4');
  await page.locator('dialog img').evaluate(el=>el.decode());
  assert((await page.locator('dialog img').getAttribute('alt')).includes(heading));
  await save('chapter');
  await page.locator('#later').click();
  assert.equal(await picture.inputValue(),'chapter-5');
  await page.locator('#earlier').click();
  assert.equal(await picture.inputValue(),'chapter-4');
  assert.equal(await page.locator('#stepStatus').textContent(),'4 of '+tourChapters.length);
  await page.setViewportSize({width:320,height:740});
  await layout();
  await picture.selectOption('comparison');
  if(await page.locator('#open-app').count()){
    assert.equal(await page.locator('#open-app').getAttribute('href'),'AppPath-Glass.html?page='+tour.book+'&chapter=4&focus=1');
    await layout();
  }
  await page.locator('dialog img').evaluate(el=>el.decode());
  await save('chapter-phone');
  await page.setViewportSize({width:1280,height:1010});
  await page.keyboard.press('Escape');
  await input.fill(heading.toLowerCase());
  await count(1);
  const links=page.locator('article > a');
  assert.equal(await links.getAttribute('href'),'AppPath-lab.html?view='+tour.book+'&chapter=4');
  await page.locator('.capture').click();
  assert.equal(await picture.inputValue(),'chapter-4');
  await page.locator('#close').click();
  const flight=titles.get('project-flight-paths');
  await input.fill(flight.toLowerCase());
  await articles.filter({has:page.getByRole('heading',{name:flight,exact:true})}).locator('.map-preview').click();
  assert.equal(await picture.inputValue(),'flat');
  assert((await page.locator('dialog a').first().getAttribute('href')).endsWith('&map=flat'));
  await page.locator('#close').click();
  await page.locator('#apps').click();
  await count(appViews);
  for(const width of [390,320]){
    await page.setViewportSize({width,height:804});
    await page.evaluate(()=>window.scrollTo(0,0));
    await layout();
    await save('phone-'+width);
    await articles.first().locator('.capture').click();
    await layout();
    await save('dialog-'+width);
    await page.keyboard.press('Escape');
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  console.log('OK '+inventory.entries+' offline images and unique links, filters, search, keyboard and widths 1280/390/320');
} catch (error) {
  await save('failed').catch(()=>{});
  console.error({errors,external});
  throw error;
} finally {await browser.close();server.close();}
