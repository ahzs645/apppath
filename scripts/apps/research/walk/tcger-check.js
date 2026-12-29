// Verify the Swift walks without starting a browser. This checks the actions,
// saved images and observed states. Live jumps are tested by test-launch.js.
// Run node scripts/apps/research/walk/tcger-check.js [release|project].
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {decode} from 'fast-png';
import {graph} from './tcger-graph.js';
import {sharedRoute} from './tcger-shared.js';
import {missingBackdrop,observedLink,observedMetric,linkedMetric} from './tcger-inventory.js';
import {tapMap} from './tap-map.cjs';
import compiler from './compile-swift.cjs';

const base=resolve(process.env.TCGER_OUT||resolve(process.env.WALK_OUT||'dist/new/walk','tcger'));
const read=file=>JSON.parse(readFileSync(resolve(base,file+'.json'),'utf8'));
const checks=read('checks'),screens=read('screens'),graphs=read('graph');
const rebuilt=graph(checks);
const partial=process.argv.includes('--partial');
const modes=process.argv.slice(2).filter(mode=>mode!=='--partial');
if(!modes.length)modes.push('release','project');
// Decoding the first app's captures can take seconds. During a partial
// audit the walker may already have replaced a second app's screenshots.
// Read the completed captures up front alongside their observed hashes.
const pngs=new Map();
if(partial)for(const mode of modes){
  for(const session of Object.values(checks[mode]?.sessions||{})){
    if(!session.ok)continue;
    for(const {id} of session.captures){
      assert(/^(release|project)-[a-z0-9-]+$/.test(id),'Invalid capture name');
      pngs.set(id,readFileSync(resolve(base,id+'.png')));
    }
  }
}
const builtin=new Set(['release-dashboard','release-binder','release-sets','release-collections',
  'release-wishlists','project-dashboard']);
for(const mode of modes){
  const seen=new Map(),sharedBodies=[];
  assert(['release','project'].includes(mode),'Unknown mode '+mode);
  const {flows,order}=await import('./tcger-'+mode+'.js');
  const {sessions,size}=checks[mode];
  const logged=graphs[mode];
  assert.deepEqual(logged,rebuilt[mode],'Stale graph for '+mode);
  assert.deepEqual(size,mode==='project'?[402,874]:[440,956]);
  assert.deepEqual(Object.keys(flows).sort(),[...order].sort(),mode+' missing a flow');
  if(!partial)assert.deepEqual(Object.keys(sessions).sort(),[...order].sort(),mode+' missing a session');
  const tested=partial?order.filter(name=>{
    const session=sessions[name];
    const first=logged.groups[name]?.start;
    return session?.ok&&session.stops?.length&&session.nodes[first]?.titles.includes('Dashboard')&&!missingBackdrop(session);
  }):order;
  const listed=screens.filter(s=>s.build===mode&&(!partial||tested.includes(logged.routes[s.id]?.group)));
  assert.deepEqual(listed,tested.flatMap(group=>sessions[group].rows),mode+' index is stale');
  const compiled=compiler.compile(checks,mode);
  const issues=[],icons=new Set(),ids=new Set(),assets=[];
  const paint={sampled:0,sfPro:0,glass:0,backdrop:0,textRuns:0,sfProRuns:0,otherFonts:[]};
  let longest=0;
  for(const name of tested){
    const session=sessions[name];
    const {rows,captures,events,nodes,stops,ok,missing,blocked,errors,pageErrors}=session;
    const fail=message=>issues.push(mode+'/'+name+' '+message);
    if(!ok||blocked?.length||errors.length||pageErrors?.length)fail(JSON.stringify({ok,blocked,errors,pageErrors}));
    if(!stops?.length||!events||!nodes){
      fail('Missing observations');
      continue;
    }
    if(stops.length!==rows.length||captures.length!==rows.length)fail('Inconsistent counts');
    if(missingBackdrop(session))fail('Missing sample camera surface');
    for(const hit of session.discovery||[])if(!observedLink(session,hit))
      fail('Missing tap or checked return for '+hit.label);
    for(const item of session.metrics||[])if(!observedMetric(session,item))
      fail('Incomplete Dashboard round trip for '+item.label);
    for(const icon of missing)icons.add(icon);
    const start=logged.groups[name]?.start;
    if(!nodes[start]?.titles?.includes('Dashboard'))fail('Not launched from the Dashboard');
    let here=start;
    const states=[here];
    for(const e of events){
      if(e.from!==here||!nodes[e.to]||e.changed!==(e.from!==e.to))fail('Disconnected trace');
      here=e.to;
      states.push(here);
      const a=e.action;
      if(['tap','scroll','drag'].includes(a.kind)){
        if(!(a.x>=0&&a.x<size[0]&&a.y>=0&&a.y<size[1]))fail('Invalid position');
        if(a.kind==='drag'&&!(a.x2>=0&&a.x2<size[0]&&a.y2>=0&&a.y2<size[1]))fail('Invalid drag');
      }
      if(a.hold!==undefined&&(a.kind!=='tap'||a.hold!==750))fail('Invalid long press');
      if(a.kind==='scroll'&&!(Math.abs(a.dy)<=5*size[1]))fail('Invalid scroll');
      if(a.kind==='key'&&!['Escape','Enter','Control+a','Tab','Backspace'].includes(a.name))fail('Invalid key');
      if(a.kind==='input'&&(!a.value||/https?:|@/.test(a.value)))fail('Invalid text');
    }
    for(const [i,{id,after,state}] of stops.entries()){
      assert(!ids.has(id)&&id===rows[i]?.id&&id===captures[i]?.id,id+' id collision');
      ids.add(id);
      if(states[after]!==state||!nodes[state]?.captures.includes(id))fail(id+' missing stop');
      const {expected,absent,hash,bytes,canvas}=captures[i];
      if(!expected?.length||!Array.isArray(absent)||[...expected,...absent].some(t=>
        typeof t!=='string'||!t.length||t.length>180||/^\/.+\/$/.test(t)))fail(id+' invalid markers');
      if(expected.some(t=>absent.includes(t)))fail(id+' contradictory markers');
      if(canvas?.some((value,i)=>value!==size[i]*2))fail(id+' wrong backing scale');
      const ops=captures[i].paint;
      if(ops){
        paint.sampled++;
        if(ops.sf>0&&ops.sf<=ops.text)paint.sfPro++;
        else fail(id+' missing SF Pro text');
        paint.textRuns+=ops.text;
        paint.sfProRuns+=ops.sf;
        for(const font of ops.otherFonts||[])if(!paint.otherFonts.includes(font))paint.otherFonts.push(font);
        if(ops.glass>0)paint.glass++;
        if(ops.backdrops>0)paint.backdrop++;
      }
      const sheet=captures[i].sheet;
      if(sheet&&(!sheet.visible||!sheet.settled||sheet.rect[1]>=size[1]))fail(id+' sheet is offscreen');
      if(sheet?.markers&&!sheet.markers.some(t=>expected.includes(t)))fail(id+' missing foreground marker');
      if(!rows[i].steps?.length||rows[i].app!=='TCGer'||rows[i].image!==id+'.png')fail(id+' metadata');
      const png=pngs.get(id)||readFileSync(resolve(base,id+'.png'));
      const digest=createHash('sha256').update(png).digest('hex');
      assets.push({id,digest});
      if(png.toString('ascii',1,4)!=='PNG'||png.readUInt32BE(16)!==size[0]||
        png.readUInt32BE(20)!==size[1]||png.length!==bytes||
        digest!==hash)fail(id+' image mismatch');
      // Clock values change on the project build. Compare the actual app
      // pixels below the status bar to catch otherwise identical views.
      const pixels=decode(png);
      const body=pixels.data.subarray(pixels.width*pixels.channels*57);
      const fingerprint=createHash('sha256').update(body).digest('hex');
      const stop={id,state,after,events},first=seen.get(fingerprint);
      if(first){
        const why=sharedRoute(first,stop);
        if(!why)fail(id+' repeats '+first.id);
        else sharedBodies.push({ids:[first.id,id],why});
      }else seen.set(fingerprint,stop);
      if(!builtin.has(id)&&!compiled[id])fail(id+' could not compile a launch recipe');
      const route=logged.routes[id];
      assert.deepEqual(route.actions,events.slice(0,after).map(e=>e.action).filter(a=>a.kind!=='settle'),id+' prefix');
      if(!route.actions.length&&id!==mode+'-dashboard')fail(id+' no user actions');
      longest=Math.max(longest,route.actions.length);
    }
  }
  // Use the same map builder as the site, with this review's PNG digests.
  const points=tapMap(listed.map(row=>({...row,asset:row.id,width:size[0],height:size[1]})),
    assets,checks,{},{},{});
  const metrics=tested.includes('dashboard')?sessions.dashboard.metrics||[]:[];
  const overview=metrics.filter(m=>linkedMetric(points,mode,m)).map(m=>m.label);
  if(overview.length!==metrics.length&&(!partial||tested.includes('collections')))
    issues.push(mode+'/dashboard incomplete Tap map round trip');
  const summary=logged.summary;
  console.log(mode,JSON.stringify({groups:tested.length,screens:listed.length,uniqueBodies:seen.size,sharedBodies,
    overview,longest,icons:[...icons],paint,...summary}));
  if(issues.length){
    process.exitCode=1;
    for(const issue of issues)console.error(issue);
  }
}
