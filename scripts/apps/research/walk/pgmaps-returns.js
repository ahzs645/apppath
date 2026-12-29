// node scripts/apps/research/walk/pgmaps-returns.js [maps] [search] [table] [results]
// Use --plan to check the expected stacks against PGMaps without opening a browser.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {observeMaps,settleMaps} from '../../pgmaps/map-ready.js';
import {marker} from '../../pgmaps/markers.js';

// Each group starts on Explore. Only the named UI paths below are allowed.
// A sheet's Close invokes Back. The Explore tab dismisses a library stack.
const settings=[['panel.maps','maps'],['panel.settings','maps/settings']];
const plans={
  maps:[...settings,['popPage.0','maps'],['dismiss','base'],...settings,['dismiss','base']],
  search:[['panel.search','search'],['panel.detail','search/detail'],['panel.tool','search/detail/tool'],
    ['back','search/detail','Details'],['back','search','Search'],['back','base']],
  table:[['panel.table','table'],['panel.detail','table/detail'],['back','table','Table'],['back','base']],
  results:[['panel.results','results'],['panel.table','results/table'],['panel.detail','results/table/detail'],
    ['back','results/table','Table'],['back','results'],['back','base']]
};
const park='Cottonwood Island Park';
const evidence=process.env.PGMAPS_RETURN_EVIDENCE==='1'?'dist/new/walk/team-paths':null;

export function returnPlans(requested=[]){
  const groups=requested.length?[...new Set(requested)]:Object.keys(plans);
  return groups.map(key=>{
    assert(Object.hasOwn(plans,key),'Unknown return group '+key);
    let current='base';
    const steps=plans[key].map(([action,to,label])=>{
      const from=current;
      current=to;
      const control=action==='back'?label||'Close':action==='dismiss'?'Explore':action==='popPage.0'?'Back':null;
      return {from,action,to,label,control};
    });
    assert.equal(current,'base');
    return {key,steps};
  });
}

export function verifyPlan(groups,cases){
  const seen=new Set();
  for(const {steps} of groups)for(const {from,action,to,label,control} of steps){
    const edge=cases.find(row=>row.from===from&&row.action===action);
    assert.equal(edge?.to,to,from+' '+action);
    assert.equal(edge.backLabel,label??null);
    assert(edge.masks.every(mask=>mask==='fixture'),'Review operation '+from+' '+action);
    if(control){
      assert(!seen.has(edge),'Duplicate return '+from+' '+action);
      seen.add(edge);
    }
  }
  return [...seen];
}

function controls(page,scale){
  const sheet=page.locator('.pg-sheet:visible').last();
  const pushed=page.locator('[data-ios-page=pushed]');
  const button=name=>page.getByLabel(name,{exact:true});
  const toolbar=name=>sheet.locator('[data-ios-navigation]').getByRole('button',{name,exact:true});
  const header=page.getByLabel(/Explorer\. .*results/).first();
  const search=sheet.getByPlaceholder('Search places and layers',{exact:true});
  const filter=sheet.getByPlaceholder('Search table',{exact:true});
  const match=sheet.getByTestId('match-place-0').filter({has:page.getByText(park,{exact:true})});
  const row=sheet.getByTestId('table-row-0').and(page.getByLabel(park,{exact:true}));
  const parks=sheet.getByTestId('table-source').filter({hasText:'Parks'});
  const landmark=(name,scope=page)=>marker[name].startsWith('@')?scope.getByTestId(marker[name].slice(1)):
    scope.getByText(marker[name],{exact:true});
  const actionable=locator=>locator.click({trial:true});
  async function fill(input,value){
    await input.fill(value);
    await input.blur();
  }
  const actions={
    'panel.maps':()=>page.getByTestId('tab-maps').click(),
    'panel.settings':async()=>{
      await button('Map options').click();
      await page.locator('dialog.ap-choice-host[open]').getByRole('menuitem',{name:'Settings',exact:true}).click();
    },
    'panel.search':async()=>{
      await button('Search this map').click();
      await landmark('search',sheet).waitFor();
      await sheet.locator('.pg-handle').press('End');
      await page.locator('.pg-sheet[data-detent=large]').waitFor();
      await sheet.getByTestId('search-layer-Parks').click();
      await sheet.getByTestId('clear-search-layer').waitFor();
      await fill(search,'Cottonwood');
    },
    'panel.results':()=>header.click(),
    'panel.table':async from=>{
      await (from==='results'?toolbar('Table'):button('Map table')).click();
      await sheet.getByTestId('table-row-0').waitFor();
      await landmark('table',sheet).click();
      await sheet.getByTestId('source-layer-Parks').click();
      await toolbar('Done').click();
      await parks.waitFor();
      await fill(filter,park);
    },
    'panel.detail':from=>(from==='search'?match:row).click(),
    'panel.tool':()=>sheet.getByTestId('open-parks').click(),
    back:(_,control)=>toolbar(control).click(),
    'popPage.0':(_,control)=>pushed.getByTestId('navigation-back').and(button(control)).click(),
    dismiss:(_,control)=>page.getByTestId('tab-explore').and(button(control)).click()
  };
  // Check the foreground control and the preserved data, since inactive
  // library pages can stay mounted and a row index can refer to a new place.
  const verify={
    base:async()=>{
      await landmark('explore').waitFor();
      await sheet.waitFor({state:'hidden'});
      await header.waitFor();
      await actionable(button('Map table'));
      const state=await settleMaps(page,'explore',scale);
      assert(!state.review,'Explorer map did not settle');
    },
    maps:async()=>{
      await landmark('maps').waitFor();
      await pushed.waitFor({state:'hidden'});
      await page.getByTestId('mode-parks').waitFor();
      await actionable(button('Map options'));
    },
    settings:async()=>{
      await landmark('settings',pushed).waitFor();
      await actionable(pushed.getByTestId('navigation-back'));
    },
    search:async()=>{
      await landmark('search',sheet).waitFor();
      await sheet.getByTestId('clear-search-layer').getByText('Parks',{exact:true}).waitFor();
      await actionable(match);
      assert.equal(await search.inputValue(),'Cottonwood');
    },
    results:async()=>{
      await landmark('results',sheet).waitFor();
      await actionable(toolbar('Table'));
    },
    table:async()=>{
      await parks.waitFor();
      await actionable(row);
      assert.equal(await filter.inputValue(),park);
    },
    detail:async()=>{
      await sheet.getByText(park,{exact:true}).first().waitFor();
      await actionable(sheet.getByTestId('open-parks'));
    },
    tool:async()=>{
      await landmark('tool',sheet).waitFor();
      await sheet.getByTestId('choose-first').waitFor();
      await actionable(toolbar('Details'));
    }
  };
  return {actions,verify};
}

async function run(browser,{key,steps},root,scale){
  const context=await browser.newContext({viewport:{width:402,height:874},hasTouch:true,
    acceptDownloads:false,permissions:[],serviceWorkers:'block'});
  const errors=[];
  const page=await context.newPage();
  const shot=async name=>{
    if(evidence)await page.screenshot({path:evidence+'/'+key+'-'+name+'.png',timeout:20000*scale});
  };
  try{
    await context.route('**/*',route=>{
      const req=route.request();
      if(!['GET','HEAD','OPTIONS'].includes(req.method())||
        req.isNavigationRequest()&&new URL(req.url()).origin!==root.origin)return route.abort();
      return route.continue();
    });
    page.setDefaultTimeout(45000*scale);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('dialog',async dialog=>{errors.push('Unexpected dialog');await dialog.dismiss()});
    page.on('download',async file=>{errors.push('Unexpected download');await file.cancel()});
    page.on('popup',()=>errors.push('Unexpected popup'));
    await observeMaps(page);
    await page.goto(new URL('?page=explore',root).href,{waitUntil:'domcontentloaded',timeout:45000*scale});
    await page.waitForFunction(()=>window.appPathUIKit?.name==='UIKitWeb');
    const {actions,verify}=controls(page,scale);
    await verify.base();
    for(const [index,{from,action,to,control}] of steps.entries()){
      console.log('CHECK',key,from,action,control||'',to);
      await actions[action](from,control);
      await verify[to.split('/').at(-1)]();
      if(control)await shot(index+1);
      assert.deepEqual(errors,[]);
      if(control)console.log('PASS',from,action,'→',to);
    }
  }catch(error){
    await shot('failed').catch(()=>{});
    throw error;
  }finally{await context.close()}
}

async function main(args){
  const groups=returnPlans(args.filter(key=>key!=='--plan'));
  if(args.includes('--plan')){
    const {checkEdges}=await import('./pgmaps-edges.js');
    const edges=verifyPlan(groups,(await checkEdges()).cases);
    for(const {key,steps} of groups)console.log('MODEL',key,steps.length,'transitions.');
    console.log(edges.length,'distinct modeled returns. No UI visits.');
    return;
  }
  const root=new URL('lab/pgmaps-uikit/',process.env.PAGES_URL||'http://127.0.0.1:4677/');
  const scale=Number(process.env.PGMAPS_TEST_SCALE||1);
  assert(Number.isFinite(scale)&&scale>=1&&scale<=6);
  if(evidence)mkdirSync(evidence,{recursive:true,mode:0o700});
  const {chromium}=await import('playwright-core');
  const {chromePath}=await import('../../../../src/runtimes/web.js');
  const browser=await chromium.launch({executablePath:chromePath(),args:['--enable-unsafe-swiftshader','--mute-audio'],
    ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'localhost,127.0.0.1'}}:{})});
  try{for(const group of groups)await run(browser,group,root,scale)}
  finally{await browser.close()}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main(process.argv.slice(2));
