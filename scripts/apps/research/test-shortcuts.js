// Check the actual PGMaps views after selecting each secondary screen.
// The host's ready signal alone does not prove navigation.
import {chromium,webkit} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {chromePath} from '../../../src/runtimes/web.js';
import {checkLibraryDesk,clearLibraryDesk} from '../pgmaps/test-library-desk.js';
const lab=process.argv.includes('--lab');
const wk=process.argv.includes('--webkit');
const engine=wk?'webkit':'chromium';
const url=new URL(lab?'AppPath-lab.html':'AppPath-Glass.html', process.env.PREVIEW_URL||'http://127.0.0.1:4832/');
const folder=process.env.SHORTCUT_OUT||'dist/new/reference/shortcuts-'+engine+(lab?'-lab':'');
const pages=Object.values(JSON.parse(readFileSync(new URL('../pgmaps/pages.json',import.meta.url),'utf8'))).flat();
const keys=pages.filter(item=>item[3]).map(item=>item[0]);
const marks={appearance:'Accent colour',regional:'Hide BC layers',forecast:'@forecast-layer',imagery:'@imagery-source',
  'trip-place':'Remove from trip','trip-library':'Saved places, routes and areas',blocks:'@forestry-online-blocks',road:'@forestry-online-road',
  favourite:'@open-favourite',downloadInfo:'@open-download','unbc-search':'Suggested places','unbc-info':'@indoor-make-default',
  'unbc-directions':'@indoor-example-0','unbc-from':'Starting point','unbc-to':'Destination','unbc-entrances':'Entrances',
  'unbc-route':'Start','unbc-steps':'@indoor-step-0','unbc-follow':'@indoor-maneuver',
  'map-credits':'MapLibre Native iOS','unbc-credits':'MapLibre Native iOS','unbc-sources':'@indoor-basemap-credits',
  'unbc-floor-picker':'@indoor-floor-campus','unbc-outdoors':'Campus','unbc-floor-2':'Floor 2','unbc-flat':'3D',
  'unbc-paths':'@indoor-floor','unbc-sport-centre':'@indoor-floor','unbc-library-desk':'!Clear place',
  'ski-last-spike':'!Pause ride','ski-last-spike-paused':'@ride-resume',
  'ski-last-spike-options':'Ride options','ski-last-spike-expanded':'Ride options',
  'ski-hills':'@ski-hill-hart','ski-runs':'Runs and lifts','ski-details':'Check signs at the hill for current closures.',
  'ski-options':'@ski-plan','ski-route':'@ski-swap','ski-forecast':'Avalanche forecast',
  'maps-filter':'@mode-parks',options:'Manage downloads',query:'@match-place-0',columns:'Restore default columns',summary:'Median'};
assert.deepEqual(keys.toSorted(),Object.keys(marks).toSorted());
const ids=process.env.SHORTCUTS?process.env.SHORTCUTS.split(','):keys;
mkdirSync(folder,{recursive:true});
const browser=await (wk?webkit:chromium).launch({
 ...(wk?{executablePath:process.env.WEBKIT_PATH}:{executablePath:chromePath(),args:['--enable-unsafe-swiftshader']}),
 ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'127.0.0.1,localhost'}}:{})});
let page;
let key;
const audit=[];
const errors=[];
const newPage=async()=>{
  await page?.close();
  page=await browser.newPage({viewport:{width:1290,height:1180}});
  page.on('pageerror',e=>{errors.push([key,e.message]);console.log('ERROR',key,e.message);});
  const link=new URL(url);link.searchParams.set(lab?'view':'page',key);link.searchParams.set('size','1');
  await page.goto(link.href,{waitUntil:'domcontentloaded',timeout:90000});
};
try{
  for(const [index,id] of ids.entries()){
    assert(keys.includes(id),id);key=id;
    const time=Number(process.env.SHORTCUT_TIMEOUT||(id.startsWith('ski-last-spike')?415000:id.startsWith('unbc-')?270000:52000));
    const start=Date.now();
    const initial=index%7===0||!page||page.isClosed();
    if(initial)await newPage();
    const dropdown=page.locator(lab?'.route':'#route').first();
    if(initial)assert.equal(await dropdown.inputValue(),id);
    else await dropdown.selectOption(id);
    const host=page.locator(lab?'.stage iframe':'#left iframe').first();
    const frame=host.contentFrame();
    const expected=marks[id];
    const marker=expected.startsWith('@')?frame.getByTestId(expected.slice(1)).first():
      expected.startsWith('!')?frame.getByLabel(expected.slice(1),{exact:true}).last():frame.getByText(expected,{exact:true}).last();
    try{
      await marker.waitFor({timeout:time});
      await frame.locator('html[data-shortcut=ready]').waitFor({state:'attached',timeout:time});
      if(id==='unbc-floor-picker'){
        const menu=frame.locator('dialog[open] [data-ios-surface=floor]');
        assert(await menu.isVisible());
        const campus=menu.getByTestId('indoor-floor-campus');
        assert.equal(await campus.getAttribute('aria-pressed'),'true');
        assert(await campus.locator(':scope > canvas[data-uikit=UIButton]').isVisible());
        assert.equal(await frame.getByTestId('indoor-floor').getAttribute('aria-label'),'Floor, Campus');
        assert(await frame.getByLabel('Fit campus',{exact:true}).isVisible());
      }else if(id==='unbc-paths'||id==='unbc-sport-centre'){
        assert.equal(await marker.getAttribute('aria-label'),id==='unbc-paths'?'Floor, Campus':'Floor, Main');
        assert(!(await frame.getByTestId('indoor-paths').isVisible()));
      }else if(id.startsWith('ski-last-spike')){
        assert(await frame.frameLocator('iframe[data-widget=SkiRide]').locator('canvas.ride-canvas').isVisible());
        if(id.endsWith('-options')||id.endsWith('-expanded'))
          assert.equal(await frame.locator('.pg-sheet[aria-label="Ride options"]').getAttribute('data-detent'),id.endsWith('-expanded')?'large':'medium');
      }else if(id==='maps-filter'){
        assert.equal(await frame.getByPlaceholder('Find a map').inputValue(),'parks');
        assert(!(await frame.getByTestId('mode-food').isVisible()));
      }else if(id==='query')assert.equal(await frame.getByPlaceholder('Search places and layers').inputValue(),'Park');
      await page.waitForTimeout(460);
      assert(await marker.isVisible());
      if(id==='unbc-library-desk') await checkLibraryDesk(frame,true);
      if(!process.env.NO_CAPTURE)await host.screenshot({path:folder+'/'+id+'.png',timeout:20000});
      if(id==='unbc-library-desk') await clearLibraryDesk(frame);
      audit.push({id,mark:expected,ok:true,ms:Date.now()-start});console.log('OK',id,Date.now()-start);
    }catch(error){
      const details=await frame.locator('body').evaluate(el=>({text:el.innerText.slice(-280),status:el.ownerDocument.documentElement.dataset.shortcut,
        controls:[...el.querySelectorAll('[data-testid],[aria-label]')].slice(-14).map(el=>el.dataset.testid||el.ariaLabel)}),null,{timeout:2000}).catch(()=>({}));
      console.log('FAIL',id,error.message.slice(0,130),details);
      await host.screenshot({path:folder+'/failed-'+id+'.png',timeout:3000}).catch(()=>{});
      audit.push({id,ok:false,ms:Date.now()-start});
    }
    writeFileSync(folder+'/audit.json',JSON.stringify({engine,lab,audit,errors},null,2));
  }
  console.log('RESULT',engine,lab?'lab':'glass',audit.filter(r=>r.ok).length,ids.length,'failed',audit.filter(r=>!r.ok).map(r=>r.id).join(','),'errors',errors.length);
  if(audit.some(r=>!r.ok)||errors.length)process.exitCode=1;
}finally{await browser.close()}
