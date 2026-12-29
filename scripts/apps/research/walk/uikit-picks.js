// nice -n 9 node scripts/apps/research/walk/uikit-picks.js --resume [--limit 3]
// Each ordered pair gets a disposable, credential-free browser context.
// --verify checks a saved sweep without launching the browser.
// --verify --complete also checks the published route definitions against every selection.
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {hash} from './uikit-search-model.js';
import {demo,note,color,picker,pairs,pickId,fixture,expected,statistics,screen,checkTarget,checkRows,link} from './uikit-picks-model.js';

const root=fileURLToPath(new URL('../../../../dist/new/walk/',import.meta.url));
const dir=join(root,'uikit-picks'),reference=join(root,'uikit');
const entry=new URL('http://127.0.0.1:4683/lab/tcger-ios/');
const viewport={width:402,height:874};
const initial=readFileSync(join(reference,'checks.json')),base=JSON.parse(initial);
assert.deepEqual([base.errors,base.blocked,base.failures],[[],[],[]]);
const refs=new Map(base.visits.map(v=>[v.id,v])),sample=refs.get(picker);
const model=fixture(readFileSync(new URL('../../ios/App.swift',import.meta.url),'utf8'),sample);
const {options,cards,sourceSHA256}=model;
const nameField='Binder Name',noteField='Description (optional)',add='Add a sample card';
const {values}=parseArgs({options:{verify:{type:'boolean'},complete:{type:'boolean'},resume:{type:'boolean'},limit:{type:'string'}}});
const verify=values.verify,resume=values.resume||verify;
assert(!values.complete||verify,'Use --complete with --verify after the sweep');
const limit=Number(values.limit??64);
assert(Number.isInteger(limit)&&limit>=1&&limit<=64,'--limit must be an integer from 1 to 64');
mkdirSync(dir,{recursive:true,mode:0o700});
const save=(file,data)=>{
  const path=join(dir,file);
  writeFileSync(path+'.next',Buffer.isBuffer(data)?data:JSON.stringify(data,null,2)+'\n',{mode:0o600});
  renameSync(path+'.next',path);
};
const file=join(dir,'checks.json');
if(verify)assert(existsSync(file),'No checkpoint');
const metadata={app:'TCGer',build:'uikit',font:'sf-pro',viewport,baseline:hash(initial),sourceSHA256};
const checks=resume&&existsSync(file)?JSON.parse(readFileSync(file)):
  {...metadata,visits:[],sessions:[],issues:[],errors:[],blocked:[],failures:[]};
for(const [k,v] of Object.entries(metadata))assert.deepEqual(checks[k],v);
if(!verify&&checks.failures.length)checks.issues.push(...checks.failures.splice(0));
const clean=()=>{
  assert.deepEqual(checks.errors,[]);
  assert.deepEqual(checks.blocked,[]);
  assert.deepEqual(checks.failures,[]);
};
const visits=new Map(checks.visits.map(v=>[v.id,v]));
const seen=new Set(checks.sessions.map(s=>pickId(s.picks)));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const byId=(a,b)=>a.id.localeCompare(b.id,'en');
const images=new Set();
function image(folder,v){
  if(images.has(v.id))return;
  const bytes=readFileSync(join(folder,v.id+'.png'));
  assert.equal(hash(bytes),v.digest,'Changed image '+v.id);
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[402,874]);
  images.add(v.id);
}
function controls(v){
  const {digest,labels,actions,selected,keyboard,fields={}}=v;
  return {digest,labels,actions,selected,keyboard,fields};
}
function assertSurface(v,selected){
  assert.equal(v.font,'sf-pro');
  assert(v.sf&&(!selected||v.material));
  assert.equal(v.selected,selected);
  assert.equal(v.keyboard,null);
  assert.deepEqual(v.canvas,[804,1748]);
  assert.deepEqual(v.paintErrors,[]);
  assert.equal(v.width,402);
}
function assertHome(v,totals,updated){
  assertSurface(v,'Home');
  assert.deepEqual(v.actions.filter(t=>/ (BINDERS|UNIQUE CARDS|TOTAL COPIES|EST\. VALUE) /.test(t)),statistics(totals));
  assert.equal(v.labels.includes(demo),updated);
  assert(v.labels.includes('Overview'));
}
function compile(){
  clean();
  image(reference,sample);
  assert.equal(visits.size,checks.visits.length);
  assert.equal(seen.size,checks.sessions.length);
  const evidence={[picker]:controls(sample)},screens=[],edges=new Map();
  let taps=0,scrolls=0,duplicates=0;
  for(const v of [...visits.values()].sort(byId)){
    const aim=expected(model,v.picks);
    assert.equal(v.id,aim.id);
    assertSurface(v,'Collections');
    checkRows(v,aim);
    assert(v.tree.includes('Add card')&&aim.rows.every(r=>v.tree.includes(r.name)));
    image(dir,v);
    const {rows,totals,picks}=aim;
    evidence[v.id]={...controls(v),picks,rows,totals,totalsVerified:picks.length===2};
    screens.push(screen(model,picks));
  }
  for(const s of checks.sessions){
    const [a,b]=s.picks;
    assert.equal(s.picks.length,2);
    const first=expected(model,[a]),second=expected(model,[a,b]);
    if(a===b)duplicates++;
    assertHome(s.start,model.initial,false);
    assertHome(s.dashboard,second.totals,true);
    const {targets,stops}=s;
    assert.deepEqual(stops.map(t=>[t.id,t.digest]),[picker,first.id,second.id].map(id=>[id,evidence[id].digest]));
    for(const t of targets){
      checkTarget(t);
      if(t.kind==='tap')taps++;
      if(t.kind==='scroll')scrolls++;
    }
    const [start,middle,end]=stops.map(t=>t.after);
    const addHit=visits.get(first.id).hits.find(h=>h.name==='Add card');
    assert(addHit?.reachable&&!addHit.disabled);
    assert.deepEqual([targets[middle]?.x,targets[middle]?.y],[addHit.x,addHit.y]);
    assert.deepEqual(targets.slice(0,start).map(t=>[t.kind,t.name,t.value]),[
      ['tap','Collections',undefined],['tap','New Binder',undefined],['fill',nameField,demo],
      ['fill',noteField,note],['blur',noteField,undefined],['tap',color,undefined],['tap','Create',undefined],
      ['tap',add,undefined]]);
    assert.deepEqual(targets.slice(end).map(t=>[t.kind,t.name]),[['tap','Home']]);
    for(const edge of [link(model,picker,[a],targets.slice(start,middle)),
      link(model,first.id,[a,b],targets.slice(middle,end))]){
      if(edges.has(edge.to))assert.deepEqual(edges.get(edge.to),edge);
      else edges.set(edge.to,edge);
    }
  }
  const links=screens.map(row=>edges.get(row.id));
  assert.equal(links.length,edges.size);
  assert(links.every(Boolean));
  const count=checks.sessions.length,first=screens.length-count;
  const summary={complete:count===64,first,pairs:count,duplicates,screens:screens.length,links:links.length,
    taps,scrolls,dashboards:count};
  if(summary.complete)assert.deepEqual([first,duplicates,links.length,scrolls],[8,8,72,16]);
  return {baseline:checks.baseline,sourceSHA256,cards,options,screens,evidence,links,summary};
}
function checkpoint(){
  const graph=compile();
  save('checks.json',checks);
  save('screens.json',graph.screens);
  save('verified.json',graph);
  return graph.summary;
}

function inspect(){
  const app=document.getElementById('app'),canvas=app.querySelector('canvas');
  const bar=document.querySelector('.ap-tabs'),keyboard=document.querySelector('.ap-keyboard');
  const visible=e=>!!e&&!e.hidden&&e.getBoundingClientRect().height>0&&getComputedStyle(e).visibility==='visible';
  const controls=[...app.querySelectorAll('button[aria-label],input[aria-label],textarea[aria-label]')];
  const hits=controls.map(el=>{
    const r=el.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);
    const hit=document.elementFromPoint(x,y);
    return {name:el.ariaLabel,x,y,bottom:r.bottom,hit:hit?.tagName,
      disabled:el.matches(':disabled,[aria-disabled=true]'),
      reachable:visible(el)&&r.width>0&&!!hit&&(el.contains(hit)||hit.tagName==='CANVAS'&&app.contains(hit))};
  });
  return {labels:[...app.querySelectorAll('[aria-label]')].map(e=>e.ariaLabel).filter(Boolean),
    actions:controls.map(el=>el.ariaLabel),hits,
    fields:Object.fromEntries(controls.filter(el=>el.matches('input,textarea')).map(el=>[el.ariaLabel,el.value])),
    selected:visible(bar)?bar.querySelector('[aria-selected=true]')?.ariaLabel:null,
    keyboard:visible(keyboard)?keyboard.dataset.mode:null,
    material:visible(bar)&&bar.dataset.iosSampled==='true'&&getComputedStyle(bar).backdropFilter.includes('url('),
    sf:[...document.fonts].some(f=>f.family.includes('AppPath SF Pro')&&f.status==='loaded'),
    font:document.documentElement.dataset.appFont,width:document.documentElement.scrollWidth,
    canvas:[canvas?.width,canvas?.height],renderer:window.__swiftuiwebGL?.using,
    paintErrors:window.__swiftuiwebGL?.errors||[]};
}
let active='startup';
async function run(browser,picks){
  const ctx=await browser.newContext({viewport,deviceScaleFactor:2,hasTouch:true,locale:'en-CA',
    colorScheme:'light',serviceWorkers:'block',permissions:[],acceptDownloads:false,
    storageState:{cookies:[],origins:[]}});
  try{
    await ctx.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url()),headers=await req.allHeaders();
      if((url.origin===entry.origin||url.protocol==='data:')&&['GET','HEAD'].includes(req.method())&&
        !url.username&&!url.password&&!headers.cookie&&!headers.authorization&&!headers['proxy-authorization'])
        return route.continue();
      checks.blocked.push(url.origin);
      return route.abort();
    });
    await ctx.routeWebSocket('**/*',s=>{checks.blocked.push('socket');return s.close()});
    const page=await ctx.newPage();
    page.setDefaultTimeout(95000);
    page.on('pageerror',e=>checks.errors.push(e.message.slice(0,160)));
    page.on('response',r=>{if(r.status()>=400)checks.errors.push(r.status()+' '+new URL(r.url()).pathname)});
    page.on('dialog',d=>d.dismiss());
    await page.addInitScript(()=>{
      const events=[];
      Object.defineProperty(window,'__pickInputs',{value:events});
      for(const type of ['pointerdown','input','blur','wheel']){
        addEventListener(type,e=>events.push({type,trusted:e.isTrusted,pointer:e.pointerType,
          x:e.clientX,y:e.clientY,dx:e.deltaX,dy:e.deltaY,tag:e.target.tagName,
          name:e.target.ariaLabel,value:e.type==='input'?e.target.value:undefined}),{capture:true,passive:true});
      }
    });
    const targets=[],stops=[],shots=[];
    const label=name=>page.locator('#app [aria-label="'+name+'"]');
    const tab=name=>page.getByRole('tab',{name,exact:true});
    const wait=name=>label(name).waitFor({state:'attached'});
    async function settled(name,selected,test=()=>true){
      active=pickId(picks)+' • '+name;
      const start=Date.now();
      let previous;
      do{
        clean();
        const v=await page.evaluate(inspect);
        if(v.selected===selected&&!v.keyboard&&v.sf&&(!selected||v.material)&&test(v)&&
           previous&&same(previous.hits,v.hits)&&same(previous.labels,v.labels)){
          assertSurface(v,selected);
          return v;
        }
        if(Date.now()-start>90000)throw Error('Unexpected state '+JSON.stringify({
          labels:v.labels,selected:v.selected,keyboard:v.keyboard,sf:v.sf,material:v.material}));
        previous=v;
        await page.waitForTimeout(120);
      }while(true);
    }
    async function action(kind,name,value){
      active=pickId(picks)+' • '+kind+' '+name;
      const item=['Collections','Home'].includes(name)?tab(name):label(name);
      let hit;
      if(kind==='scroll')hit={x:179,y:420,dx:0,dy:90,reachable:true,disabled:false};
      else{
        await item.waitFor({state:'attached'});
        hit=await item.evaluate(el=>{
          const r=el.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);
          const top=document.elementFromPoint(x,y);
          return {x,y,hit:top?.tagName,disabled:el.matches(':disabled,[aria-disabled=true]'),
            reachable:!!(r.width&&r.height&&top&&(el.contains(top)||top.tagName==='CANVAS'&&el.closest('#app')?.contains(top)))};
        });
      }
      assert(hit.reachable&&!hit.disabled,'Unreachable '+name+' '+JSON.stringify(hit));
      const at=await page.evaluate(()=>window.__pickInputs.length);
      if(kind==='tap')await page.touchscreen.tap(hit.x,hit.y);
      else if(kind==='fill')await item.fill(value);
      else if(kind==='blur')await item.blur();
      else{
        await page.mouse.move(hit.x,hit.y);
        await page.mouse.wheel(0,180);
      }
      const type={tap:'pointerdown',fill:'input',blur:'blur',scroll:'wheel'}[kind];
      // This log is filled synchronously by capture listeners. Poll it even
      // when slow software compositing has delayed the next animation frame.
      await page.waitForFunction(({at,type})=>window.__pickInputs.slice(at).some(e=>e.type===type),{at,type},{timeout:60000,polling:100});
      const touch=await page.evaluate(({at,type})=>window.__pickInputs.slice(at).find(e=>e.type===type),{at,type});
      const result={kind,name,...hit,touch,...value!==undefined?{value}:{}};
      checkTarget(result);
      targets.push(result);
      return result;
    }
    const tap=name=>action('tap',name);
    const png=async()=>{
      const bytes=await page.screenshot({scale:'css',timeout:95000});
      assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[402,874]);
      return bytes;
    };
    async function capture(id,state,known){
      let bytes,digest;
      for(let n=0;n<3;n++){
        await page.waitForTimeout(380);
        bytes=await png();
        digest=hash(bytes);
        if(!known||known.digest===digest)break;
      }
      if(known)assert.equal(digest,known.digest,'Origin changed '+id);
      const after=await page.evaluate(inspect);
      assert.deepEqual(after.hits,state.hits);
      assert.deepEqual(after.labels,state.labels);
      assertSurface(after,state.selected);
      stops.push({id,digest,after:targets.length});
      return {bytes,digest};
    }
    async function choose(prefix){
      const aim=expected(model,prefix),n=prefix.at(-1),name=options[n-1];
      const button=prefix.length===1?add:'Add card';
      await tap(button);
      await wait(name);
      const menu=await settled('Picker',null,v=>same(v.labels,sample.labels));
      const choices=menu.hits.filter(h=>h.name.endsWith(' Add'));
      assert.deepEqual(choices.map(h=>h.name),options);
      assert(choices.every((h,i)=>!i||h.y>choices[i-1].y));
      if(prefix.length===1)await capture(picker,menu,sample);
      if(n===8){
        await action('scroll','Scroll down');
        await settled('Flame',null,v=>v.hits.some(h=>h.name===name&&h.reachable&&h.bottom<846&&h.y<choices[n-1].y));
      }
      await tap(name);
      await wait('Add card');
      const result=await settled(aim.id,'Collections',v=>v.labels.includes(aim.rows.at(-1).name));
      checkRows(result,aim);
      const tree=await page.locator('#app').ariaSnapshot();
      const {bytes,digest}=await capture(aim.id,result,visits.get(aim.id));
      shots.push({bytes,visit:{id:aim.id,picks:prefix,tree,digest,...result}});
    }
    active=pickId(picks)+' • cold start';
    await page.goto(entry.href,{waitUntil:'domcontentloaded',timeout:150000});
    await wait('Search Cards');
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    const start=await settled('Overview','Home',v=>same(v.labels,refs.get('uikit-home').labels));
    assertHome(start,model.initial,false);
    await tap('Collections');
    await wait('New Binder');
    await tap('New Binder');
    await wait(nameField);
    await action('fill',nameField,demo);
    await action('fill',noteField,note);
    await action('blur',noteField);
    await settled('Binder fields',null,v=>v.fields[nameField]===demo&&v.fields[noteField]===note);
    await tap(color);
    await page.waitForTimeout(250);
    await tap('Create');
    await wait('No cards yet');
    await settled('Empty binder','Collections',v=>same(v.labels,refs.get('uikit-empty').labels));
    await choose([picks[0]]);
    await choose(picks);
    await tap('Home');
    await wait('Overview');
    const dashboard=await settled('Updated dashboard','Home',v=>v.labels.includes(demo));
    assertHome(dashboard,expected(model,picks).totals,true);
    assert.deepEqual(await ctx.cookies(),[]);
    clean();
    return {shots,session:{picks,start,targets,stops,dashboard}};
  }finally{
    await ctx.close();
  }
}

const previous=compile();
const todo=pairs.filter(p=>!seen.has(pickId(p))).slice(0,limit);
if(verify){
  assert.deepEqual(JSON.parse(readFileSync(join(dir,'verified.json'))),previous);
  assert.deepEqual(JSON.parse(readFileSync(join(dir,'screens.json'))),previous.screens);
  if(values.complete){
    assert(previous.summary.complete,'Incomplete sweep. Run with --resume first');
    const library=JSON.parse(readFileSync(new URL('../../views/library.json',import.meta.url),'utf8'));
    const routes=library.filter(([id])=>id.startsWith('uikit-pick-'));
    const verified=previous.screens.map(({id,title,picks})=>{
      const evidence=previous.evidence[id];
      assert.deepEqual(evidence.picks,picks);
      assert.equal(evidence.totalsVerified,picks.length===2);
      return [id,title,'Card picker',{picks}];
    });
    const compare=([a],[b])=>a.localeCompare(b,'en');
    assert.deepEqual(routes.sort(compare),verified.sort(compare),'Public routes differ from the verified selections');
  }
  console.log('Verified',previous.summary);
}else if(!todo.length){
  console.log('Verified',checkpoint());
}else{
  const {chromium}=await import('playwright-core');
  const {chromePath}=await import('../../../../src/runtimes/web.js');
  const browser=await chromium.launch({executablePath:chromePath(),args:[
    '--disable-dev-shm-usage','--enable-unsafe-swiftshader','--disable-background-networking',
    '--disable-component-update','--disable-sync','--mute-audio','--no-first-run',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'
  ]});
  try{
    for(const picks of todo){
      const time=Date.now(),id=pickId(picks);
      console.log('START',id);
      const {shots,session}=await run(browser,picks);
      for(const {bytes,visit} of shots)if(!visits.has(visit.id)){
        save(visit.id+'.png',bytes);
        visits.set(visit.id,visit);
        checks.visits.push(visit);
      }
      checks.sessions.push(session);
      seen.add(id);
      const result=checkpoint();
      console.log('OK',id,result.pairs+'/64 pairs',result.first+'/8 first choices',Math.round((Date.now()-time)/1000)+'s');
    }
  }catch(e){
    checks.failures.push({at:active,message:e.message.slice(0,500)});
    save('checks.json',checks);
    console.error('Failed',active,e.message.slice(0,650));
    throw e;
  }finally{
    await browser.close();
  }
}
