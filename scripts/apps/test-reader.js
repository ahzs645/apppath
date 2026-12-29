// Catch the bugs that simply opening a project cannot detect. Exercise the
// original chapter callbacks and browser gestures with the real online book.
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {chromePath} from '../../src/runtimes/web.js';
import {observeMaps,settleMaps} from './pgmaps/map-ready.js';

const root=new URL('lab/pgmaps-uikit/',process.env.PAGES_URL||'http://127.0.0.1:4677/');
const output=process.env.READER_OUT || 'dist/new/reader';
const book='project-example-prague';
mkdirSync(output,{recursive:true});
const browser=await chromium.launch({
  executablePath:chromePath(),args:['--enable-unsafe-swiftshader'],
  ...(process.env.LAB_PROXY ? {proxy:{server:process.env.LAB_PROXY,bypass:'localhost,127.0.0.1'}} : {})
});
const page=await browser.newPage({viewport:{width:402,height:874},hasTouch:true});
const errors=[];
const records=[];
page.setDefaultTimeout(30000);
page.on('pageerror',e=>errors.push(e.message));
const byId=id=>page.getByTestId(id);
const tab=i=>byId('story-tab-'+i);
const mode=byId('story-mode');

async function expectChapter(index,jump=true){
  await page.waitForFunction(([i,jump])=>{
    const id=t=>document.querySelector('[data-testid="story-'+t+'"]');
    const tab=id('tab-'+i);
    if(!tab || getComputedStyle(tab).borderBottomColor==='rgba(0, 0, 0, 0)')return false;
    if(!jump)return true;
    const panel=id('narrative')?.getBoundingClientRect();
    const target=id('chapter-'+i)?.getBoundingClientRect();
    return panel?.height>100 && panel.height<window.innerHeight && target && Math.abs(target.top-panel.top)<5;
  },[index,jump],{timeout:11000});
}
async function record(id){
  const mapState=await settleMaps(page,book);
  console.log(id,'maps',mapState.maps.map(m=>[m.ready,m.features]));
  const state=await page.evaluate(()=>{
    const icons=[...document.querySelectorAll('img[data-icon]')];
    const size=el=>Math.round(el.getBoundingClientRect().height);
    const story=document.querySelector('[data-testid="story-narrative"]');
    const bounds=story.getBoundingClientRect();
    const titles=[...document.querySelectorAll('[data-testid^="story-tab-"]')];
    const selected=titles.find(el=>getComputedStyle(el).borderBottomColor!=='rgba(0, 0, 0, 0)');
    const button=document.querySelector('[data-testid="story-mode"]').getBoundingClientRect();
    const boundsOf=el=>{const {top,left,width,height}=el.getBoundingClientRect();return [left,top,width,height].map(Math.round)};
    // The compare view covers the previous map. Test the credits on
    // the maps actually being shown, including both halves of a swipe.
    const inFront=el=>{
      const owner=el.closest('.maplibregl-map');
      const r=el.getBoundingClientRect();
      return [0.1,0.5,0.9].some(t=>document.elementsFromPoint(r.left+r.width*t,r.top+r.height/2)
        .find(node=>node.classList.contains('maplibregl-map'))===owner);
    };
    const credits=[...document.querySelectorAll('.maplibregl-ctrl-attrib')].filter(inFront).map(boundsOf).filter(c=>c[2]&&c[3]);
    return {maxIcon:Math.max(...icons.map(size)),height:size(story),
      selection:selected?.ariaLabel,top:bounds.top,
      credits,fullMap:boundsOf(document.querySelector('[data-testid="story-mode"]')),
      overlaps:credits.some(([x,y,w,h])=>button.left<x+w && button.right>x && y<button.bottom && button.top<y+h)};
  });
  assert(!mapState.loading,id+' visible map still loading');
  if(id==='chapter-4'){
    assert.equal(mapState.maps.length,3,'comparison maps');
    assert(state.credits.length>0,'missing credits on the comparison map');
  }
  assert(state.maxIcon>0 && state.maxIcon<=50,id+' stretched toolbar');
  assert(state.height>100 && state.height<874,id+' invalid article height');
  if(state.overlaps)console.log(state);
  assert(!state.overlaps,id+' covered credits');
  records.push({id,...state,...mapState});
  await page.screenshot({path:output+'/'+id+'.png'});
  console.log('OK',id,state.selection,state.height,state.maxIcon);
}
async function go(index){
  await tab(index).tap();
  await expectChapter(index);
}
async function swipe(dx,divider=false){
  const r=await byId(divider?'comparison-divider':'story-narrative').boundingBox();
  const input=await page.context().newCDPSession(page);
  const x=r.x+r.width*(divider?0.5:dx>0?0.18:0.82), y=r.y+(divider?r.height/2:74);
  const send=(type,touchPoints)=>input.send('Input.dispatchTouchEvent',{type,touchPoints});
  await send('touchStart',[{x,y}]);
  for(let i=1;i<=10;i++)await send('touchMove',[{x:x+dx*i/10,y:y+i/2}]);
  await send('touchEnd',[]);
  await input.detach();
}
try{
  await observeMaps(page);
  await page.goto(new URL('?page='+book,root).href,{waitUntil:'domcontentloaded'});
  await tab(0).waitFor({timeout:50000});
  await byId('story-chapter-0').waitFor();
  await expectChapter(0);
  const widget=page.locator('iframe[data-widget=StoryDOM]').first();
  await widget.waitFor({state:'attached'});
  const media=await widget.evaluate(f=>{
    const el=f.contentDocument.querySelector('img,video');
    return {kind:el?.tagName,frameH:f.clientHeight,contentH:el?.getBoundingClientRect().height,
      noScripts:!f.sandbox.contains('allow-scripts')};
  });
  assert(media.kind && media.noScripts && media.frameH>0 && Math.abs(media.frameH-media.contentH)<1);
  await record('intro');
  assert.equal(await tab(6).count(),1);
  await mode.tap();
  await page.getByLabel('Story',{exact:true}).first().waitFor();
  await settleMaps(page,book);
  await page.screenshot({path:output+'/full-map.png'});
  await mode.tap();
  await page.getByLabel('Full map',{exact:true}).first().waitFor();
  for(let index=0;index<7;index++){
    await go(index);
    await record('chapter-'+(index+1));
    if(index===3){
      const slider=byId('comparison-divider');
      const value=async()=>Number(await slider.getAttribute('aria-valuenow'));
      assert.equal(await value(),50);
      await swipe(100,true);
      await page.waitForFunction(()=>+document.querySelector('[data-testid="comparison-divider"]').getAttribute('aria-valuenow')>68,null,{timeout:4500});
      const dragged=await value();
      await slider.press('ArrowLeft');
      await page.waitForFunction(v=>+document.querySelector('[data-testid="comparison-divider"]').getAttribute('aria-valuenow')<v,dragged);
      assert(Math.abs(await value()-dragged+10)<=1);
      await page.screenshot({path:output+'/divider.png'});
      await slider.press('ArrowRight');
      assert.equal(await value(),dragged);
      await expectChapter(index);
      records.at(-1).divider={initial:50,dragged,keyboardStep:10};
      console.log('OK comparison divider, touch and arrows',dragged);
    }
  }
  await go(1);
  const pane=await byId('story-narrative').boundingBox();
  const h=(await byId('story-chapter-1').boundingBox()).height;
  await page.mouse.move(180,pane.y+111);
  await page.mouse.wheel(0,Math.round(h+80));
  await expectChapter(2,false);
  await record('scroll-to-third');
  await swipe(-216);
  await expectChapter(3);
  await record('swipe-next');
  await swipe(216);
  await expectChapter(2);
  await record('swipe-back');
  await go(0);
  await record('return');
  await page.setViewportSize({width:360,height:780});
  await expectChapter(0);
  await go(1);
  await record('resized');
  assert.deepEqual(errors,[]);
  writeFileSync(output+'/audit.json',JSON.stringify({book,media,records,errors},null,2)+'\n');
} catch (error) {
  await page.screenshot({path:output+'/failed.png'}).catch(()=>{});
  console.error('Browser errors',errors);
  console.error('Reader geometry',await page.evaluate(()=>{
    const info=n=>[n.dataset.testid,n.offsetTop,n.offsetHeight,Math.round(n.getBoundingClientRect().top),n.scrollTop];
    return [...document.querySelectorAll('[data-testid^="story-chapter-"],[data-testid="story-narrative"]')].map(info);
  }).catch(()=>null));
  throw error;
} finally {
  await browser.close();
}
