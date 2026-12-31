// A title or a valid tile count alone can't tell us whether the story controls work.
// Discover chapter labels from the app's menu and select each one using its visible controls.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { observeMaps, settleMaps } from './pgmaps/map-ready.js';
import { chapterTrace } from './research/walk/chapter-trace.js';

const root=new URL('lab/pgmaps-uikit/',process.env.PAGES_URL||'http://127.0.0.1:4677/');
const output=process.env.CHAPTERS_OUT || 'dist/new/chapters';
const record=process.env.CHAPTER_TAPS==='1';
if(record)assert(['localhost','127.0.0.1'].includes(root.hostname),'Use the local app for recording');
// Flight paths uses projection controls instead of chapters. It is covered in test-stories.
const app=JSON.parse(readFileSync('scripts/apps/pgmaps/projects.json','utf8'))['Map stories'].filter(([id])=>id!=='project-flight-paths');
const ids=process.argv.slice(2);
for(const id of ids)assert(app.some(r=>r[0]===id),'Unknown story '+id);
const browser=await chromium.launch({executablePath:chromePath(),args:['--enable-unsafe-swiftshader'],
  ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'localhost,127.0.0.1'}}:{})});
const failures=[];
async function read(page,id,title,folder) {
  const byId=key=>page.getByTestId('story-'+key);
  const menu=byId('chapters');
  const button=label=>page.getByRole('button',{name:label,exact:true});
  const labels=page.locator('dialog[open] [role=menuitem],dialog[open] [role=menuitemradio],[role=button][aria-label]');
  const list=async()=>labels.evaluateAll(nodes=>nodes.map(n=>(n.ariaLabel||n.textContent).trim()).filter(s=>/^\d+ · /.test(s)));
  const chapter=name=>page.getByRole('menuitem',{name,exact:true})
    .or(page.getByRole('menuitemradio',{name,exact:true})).or(button(name));
  const dismiss=button('Dismiss sheet').or(page.locator('dialog[open] [role=menu]'));
  const close=async()=>{
    if(await page.locator('dialog[open] [role=menu]').count())await page.keyboard.press('Escape');
    else await button('Dismiss sheet').last().tap();
  };
  async function open(){
    await menu.tap();
    await dismiss.last().waitFor();
    await page.waitForTimeout(220);
  }
  const save=key=>page.screenshot({path:folder+'/'+key+'.png'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message.slice(0,180)));
  // A touch delivered to MapLibre can take another compositor frame while
  // the WASM guest finishes drawing the chapter menu on a software GPU.
  page.setDefaultTimeout(record?240000:35000);
  await observeMaps(page);
  await page.goto(new URL('?page='+id,root).href,{waitUntil:'domcontentloaded',timeout:record?122000:45000});
  await menu.waitFor({timeout:record?240000:52000});
  await page.waitForFunction(t=>document.body.innerText.includes(t),title);
  const report={id,title,chapters:[]};
  const trace=record?chapterTrace(page,save,report):null;
  if(trace)assert.equal(await page.locator('html').getAttribute('data-app-font'),'sf-pro');
  const audit=key=>{
    const target=folder+'/'+key+'.json';
    writeFileSync(target+'.next',JSON.stringify(report,null,2)+'\n',{mode:0o600});
    renameSync(target+'.next',target);
  };
  const tabs=page.locator('[data-testid^=story-tab-]');
  const steps=page.locator('[data-testid^=story-step-]');
  const expand=byId('expand');
  const start=button('Start reading');
  await page.waitForTimeout(1100);
  await open();
  const names=await list();
  assert(names.length>0,'No chapters were available in '+title);
  const layout=(await expand.count())?'panel':(await tabs.count())?'tabs':(await steps.count())?'pages':'article';
  report.layout=layout;
  for (const [i,name] of names.entries())assert(name.startsWith((i+1)+' · '),id+' chapter numbering');
  if(layout==='tabs')assert.equal(names.length,await tabs.count());
  if(layout==='pages')assert.equal(names.length,await steps.count());
  await close();
  await dismiss.last().waitFor({state:'detached'});
  await page.waitForTimeout(400);
  report.count=names.length;
  console.log('START',id,layout,names.length);
  if(await start.count()){
    const colors=await page.evaluate(()=>{
      const cover=document.querySelector('[data-testid="story-article"]');
      const color=(n,k)=>getComputedStyle(n)[k].match(/\d+/g).slice(0,3).map(Number);
      const luminance=c=>c.map(v=>v/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4)
        .reduce((s,v,i)=>s+v*[0.2126,0.7152,0.0722][i],0);
      const ratio=(c1,c2)=>(Math.max(c1,c2)+0.05)/(Math.min(c1,c2)+0.05);
      // UIView draws the real background into a canvas and deliberately
      // makes the DOM wrapper transparent after it has painted.
      const backing=cover.querySelector(':scope > canvas[data-uikit=UIView]');
      const background=backing?color(backing,'color'):color(cover,'backgroundColor');
      // The Start button has its own colours.
      const text=[...cover.querySelectorAll('span')].filter(n=>n.textContent && !n.childElementCount && !n.closest('[role=button],button'))
        .map(n=>color(n.parentElement,'color'));
      return {background,text,ratio:Math.round(100*Math.min(...text.map(v=>ratio(luminance(v),luminance(background)))))/100};
    });
    assert(colors.text.length>=2 && colors.ratio>=4.5,'Check cover contrast '+JSON.stringify(colors));
    report.cover=colors;
    await start.tap();
    await start.waitFor({state:'detached'});
  }else if(layout==='panel' && !(await byId('narrative').count())){
    await expand.tap();
    await byId('narrative').waitFor();
  }
  // Keep chapter buttons reachable even when the introductory hint disappears.
  if(await page.getByText('Swipe to navigate',{exact:true}).count())await button('OK').first().tap();
  const next=byId('next');
  async function check(index) {
    await page.waitForFunction(({index,layout})=>{
      const el=s=>document.querySelector('[data-testid="story-'+s+'"]');
      if(layout==='tabs'){
        const tab=el('tab-'+index);
        if(!tab||getComputedStyle(tab).borderBottomColor==='rgba(0, 0, 0, 0)')return false;
      }
      if(layout==='pages' && !el('step-'+index)?.ariaLabel?.endsWith(', selected'))return false;
      const article=el('narrative')?.getBoundingClientRect(), chapter=el('chapter-'+index)?.getBoundingClientRect();
      if(!article || !chapter)return false;
      return article.height>75 && article.height<innerHeight && chapter.height>15 &&
        Math.abs(article.top-chapter.top)<6;
    // Poll the selection and actual paragraph position independently of
    // the frame clock. A large thematic layer can occupy the GPU for
    // several frames while the DOM is already at its new scroll position.
    },{index,layout},{polling:240,timeout:record?240000:14500});
  }
  async function choose(previous,target){
    await open();
    const row=chapter(names[target]);
    if(trace){
      await page.waitForTimeout(420);
      await trace.capture('contents-'+(previous+1),row,'row-'+(target+1),'Chapter '+(target+1));
    }
    await row.tap();
    await dismiss.last().waitFor({state:'detached'});
  }
  let tabTap;
  for(let i=0;i<names.length;i++){
    if(i){
      if(layout==='tabs')await byId('tab-'+i).tap(tabTap);
      else if(layout==='article')await choose(i-1,i);
      else await next.tap();
    }
    await check(i);
    await page.waitForTimeout(660);
    let rendering=await settleMaps(page,id,record?3:1);
    if(record&&rendering.review){
      // A compare chapter sometimes replaces the map with two new ones
      // after loading the guide. Keep the same readiness checks on retry.
      console.log('SETTLING',id,i+1);
      rendering=await settleMaps(page,id,3);
    }
    await check(i);
    const metrics=await page.evaluate(({i,layout})=>{
      const el=id=>document.querySelector('[data-testid="story-'+id+'"]');
      const bounds=n=>n?.getBoundingClientRect();
      const panel=bounds(el('narrative')), chapter=el('chapter-'+i);
      const step=bounds(el('step-'+i) || el('tab-'+i) || el('expand'));
      const icons=[...document.querySelectorAll('img[data-icon]')];
      return {
        size:Math.round(panel.height),chapterTop:Math.round(bounds(chapter).top-panel.top),
        chapterHeight:Math.round(bounds(chapter).height),
        heading:chapter.innerText.split('\n').filter(Boolean).slice(0,2).join(' ').slice(0,120),
        visible:!step || (step.right>15 && step.left<innerWidth-15 && step.top>=0 && step.bottom<=innerHeight),
        hasNext:!!el('next'),
        maxIcon:Math.max(0,...icons.map(n=>n.height)),
        fallback:[...new Set(icons.filter(n=>n.dataset.fallback).map(n=>n.dataset.icon))],
      }
    },{i,layout});
    assert(metrics.visible && metrics.maxIcon<80, 'Hidden control or stretched icon');
    assert(!rendering.loading,'Visible loader');
    assert(metrics.chapterHeight<200000,'Unbounded chapter');
    if(rendering.review)console.warn('REVIEW',id,i+1,JSON.stringify(rendering));
    const key='chapter-'+(i+1);
    if(!trace)await save(key);
    else if(i===names.length-1||layout==='article')
      await trace.capture(key,menu,'chapters','Chapters and sharing');
    else if(layout==='tabs')
      tabTap=await trace.capture(key,byId('tab-'+(i+1)),'tab-'+(i+2),'Chapter '+(i+2));
    else await trace.capture(key,next,'next','Next chapter');
    report.chapters.push({key:'chapter-'+(i+1),label:names[i],...metrics,...rendering});
    audit('progress');
    console.log('CHAPTER',id,i+1,names.length,metrics.size,rendering.maps.map(m=>m.overlays).join('/'));
  }
  {
    if(!trace&&layout==='tabs' && names.length>1)await byId('tab-0').tap();
    else await choose(names.length-1,0);
    await check(0);
    if(trace){
      await trace.arrive('chapter-1');
      assert(report.chapters.every(c=>!c.loading&&!c.review&&!c.fallback?.length&&c.maps.length&&c.maps.every(m=>m.ready)));
      console.log('LINKS',id,report.trace.links.length,'direct,',report.trace.skipped.length,'omitted');
    }
    report.returned=true;
  }
  assert.deepEqual(errors,[]);
  audit('summary');
  console.log('OK',id,layout,names.length);
}
try {
  for(const [id,title] of app){
    if(ids.length && !ids.includes(id))continue;
    const folder=output+'/'+id;
    if(process.env.RESUME_CHAPTERS && existsSync(folder+'/summary.json')&&
      (!record||JSON.parse(readFileSync(folder+'/summary.json')).trace))continue;
    mkdirSync(folder,{recursive:true});
    const page=await browser.newPage({viewport:{width:402,height:874},hasTouch:true});
    try{await read(page,id,title,folder)}
    catch(error){
      failures.push(id);
      console.error('Failed',id,error.message.split('\n')[0].slice(0,210));
      writeFileSync(folder+'/details.txt',error.stack);
      // Read the pre-capture layout. The compositor can stall long enough
      // for the selected tab and the chapter to change during a screenshot.
      const diagnostic=await page.evaluate(()=>[...document.querySelectorAll('[data-testid^="story-"]')].map(n=>
        [n.dataset.testid,n.ariaLabel,Math.round(n.getBoundingClientRect().top),n.offsetHeight,
          n.getAttribute('aria-selected'),getComputedStyle(n).borderBottomColor])).catch(()=>[]);
      writeFileSync(folder+'/layout.json',JSON.stringify(diagnostic,null,2));
      await page.screenshot({path:folder+'/failed.png'}).catch(()=>{});
    } finally{await page.close()}
  }
  assert.deepEqual(failures,[]);
}finally{await browser.close()}
