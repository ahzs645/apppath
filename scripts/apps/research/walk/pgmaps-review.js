// Read-only review of the extra portrait walk. Run after pgmaps.js --report.
// node scripts/apps/research/walk/pgmaps-review.js > dist/new/walk/pgmaps/review/coverage.md
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {tapMap} from './tap-map.cjs';

const root=process.env.WALK_PG_OUT||'dist/new/walk/pgmaps';
const json=file=>JSON.parse(readFileSync(join(root,file+'.json'),'utf8'));
const walk=json('walk'),replay=json('playback'),report=json('coverage');
const {baseline,extra,reducer}=json('navigation');
const source=json('source-controls'),native=json('native-flows'),choices=json('next-choices');
const rows=[],assets=[],samples=[],revisit=new Map();
const current=report.paths.filter(p=>p.status==='verified');
const issues=report.paths.filter(p=>p.status==='review');
const unvisited=report.paths.filter(p=>p.status==='unvisited');
const count=paths=>paths.reduce((n,p)=>n+p.views.length,0);
const stale='Run pgmaps.js --report after the recorder finishes.';
assert.equal(extra.completed,current.length,stale);
assert.equal(extra.attempted,Object.keys(walk).length,stale);
for(const {flow,status,views} of report.paths){
  const branch=walk[flow];
  assert.equal(status,!branch?'unvisited':branch.error?'review':'verified',stale);
  assert.deepEqual(views,branch?.captures.map(c=>c.screen.id)||[],stale);
  for(const c of branch?.captures||[]){
    const {id,image,app,build}=c.screen;
    assert.match(id,/^extra-[a-z0-9-]+$/);
    assert.equal(image,id+'.png');
    const bytes=readFileSync(join(root,image));
    const digest=createHash('sha256').update(bytes).digest('hex');
    assert.equal(digest,c.signature,'Image changed for '+id);
    rows.push({id,app,build,asset:id,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)});
    assets.push({id,digest});
    if(!branch.error)samples.push(c);
  }
}
assert.equal(rows.length,report.captures,stale);
const links=tapMap(rows,assets,{},{},{},walk);
const pairs=Object.values(links).flat().length;
// Rank older walks by how many adjacent images are one tap apart in
// their playback recipe. These are recapture opportunities only. Some
// taps may need an intervening scroll or may be covered by a sheet.
for(const {flow,views} of current){
  for(let i=1;i<views.length;i++){
    const a=replay[views[i-1]],b=replay[views[i]];
    if(a.url!==b.url||a.manual||b.manual||b.actions.length!==a.actions.length+1)continue;
    if(b.actions.at(-1).action!=='tap'||JSON.stringify(a.actions)!==JSON.stringify(b.actions.slice(0,-1)))continue;
    if(walk[flow].captures[i-1].hits)continue;
    revisit.set(flow,(revisit.get(flow)||0)+1);
  }
}
const line=console.log;
const ticks=value=>'\`'+value+'\`';
const list=items=>items.length?items.map(ticks).join(', '):'None';
line('# PGMaps coverage review\n');
line('**'+current.length+' of '+report.paths.length+' additional flows completed.** The '+
  samples.length+' portrait images from these flows match their recorded hashes. '+
  issues.length+' flows need review and '+unvisited.length+' await a first run.\n');
line('The [baseline](../navigation.json) has '+baseline.existing+' of '+baseline.listed+
  ' named pages. Its '+baseline.storyReturns+' recorded story returns and '+baseline.chapterMarkers+
  ' chapter markers are separate checks. The [extra walk](../screens.json) includes '+
  report.unique+' distinct PNGs, including '+count(issues)+' from flows now marked for review. '+
  'A failed revisit can retain earlier images.\n');
line('## Evidence in completed flows\n');
const menus=samples.filter(c=>c.choice);
const measured=samples.map(c=>c.textPaint||c.menuPaint).filter(p=>p?.fonts?.length);
const panels=samples.filter(c=>c.menuPaint?.sampled!==undefined);
const cardMenus=samples.filter(c=>c.overlay?.cards);
line('- '+menus.length+' pickers displayed '+menus.reduce((n,c)=>n+c.choice.options,0)+
  ' rows. Keyboard checks reached '+menus.reduce((n,c)=>n+(c.choice.focusedRows||0),0)+
  ' rows. Focus and selection are different checks.');
line('- '+cardMenus.reduce((n,c)=>n+c.overlay.cards.length,0)+' map cards opened '+
  cardMenus.length+' distinct action lists.');
line('- '+measured.length+' screenshots have an actual text sample from Chromium. Observed families include '+
  [...new Set(measured.flatMap(m=>m.fonts.map(f=>f.familyName)))].join(', ')+
  '. The check covers one visible row per sample.');
line('- '+panels.filter(c=>c.menuPaint.sampled).length+' of '+panels.length+
  ' inspected menu surfaces used the sampled glass material.');
line('- '+samples.filter(c=>c.hits).length+' frames include stable visible controls. '+
  pairs+' consecutive image pairs have a single matching press, location and image hashes.');
line('- '+samples.filter(c=>!replay[c.screen.id].manual).length+
  ' images have replay recipes. Launch verification is separate.\n');
line('## Remaining checks\n');
if(issues.length){
  line('| Flow | Retained frames | Last attempt in this recorder |\n| --- | ---: | --- |');
  for(const {flow,views} of issues){
    const {reason,heading='',text='',errors=[]}=walk[flow].error;
    const message=heading.match(/The (?:campus map|source) took too long[^.]*\./)?.[0]||
      (text.includes('Carrier tiles unavailable')&&'The carrier layer offered Retry. Site filters remained visible.')||
      (errors.includes('Renderer crashed')&&'The renderer stopped before the control became available.')||
      reason.split('Call log:')[0];
    line('| '+ticks(flow)+' | '+views.length+' | '+message.trim().replaceAll('|','\\|')+' |');
  }
  line('');
  if(issues.some(p=>/^cloud-(gallery|settings)$/.test(p.flow))&&
    ['cloud-Gallery','cloud-Map-settings'].every(id=>existsSync(join(root,'..',id+'.png')))){
    line('Separate [Gallery](../../cloud-Gallery.png) and [Map settings](../../cloud-Map-settings.png) checks show both Cloudburst sheets in front. The table records the older walk until those same steps run again.\n');
  }
}
const missing=native.flows.filter(f=>!f.completedFlows.length);
if(missing.length){
  line('These extra walks could fill gaps in the comparison with the upstream iOS scenarios. A browser run can only check the corresponding on-screen behaviour.\n');
  line('| iOS scenario | Related flows |\n| --- | --- |');
  for(const f of missing)line('| '+ticks(f.file)+' | '+list(f.relatedFlows)+' |');
  line('');
}
const older=[...revisit].sort(([a,n],[b,m])=>m-n||a.localeCompare(b));
if(older.length)line('For more direct links, revisit these older flows first. The numbers count pairs with one additional tap in the recipe. Each needs a real visible press before linking.\n\n'+
  older.slice(0,10).map(([flow,n])=>ticks(flow)+' ('+n+')').join(', ')+'.\n');
if(unvisited.length){
  line('| Awaiting a first run | Flows |\n| --- | --- |');
  for(const [group,paths] of Object.entries(Object.groupBy(unvisited,p=>p.group))){
    line('| '+group+' | '+list(paths.map(p=>p.flow))+' |');
  }
  line('');
}
line('## What the counts cover\n');
const profiles=report.featureProfiles;
line('- '+profiles.filter(p=>p.status==='verified').length+' of '+profiles.length+
  ' feature detail profiles have a completed related flow. Some record types require live data.');
if(reducer)line('- The [route model](../route-model.json) found '+reducer.stacks+
  ' return stacks. The browser verified '+reducer.returnChecks.filter(r=>r.checks.some(c=>!walk[c.flow].error)).length+
  ' of '+reducer.returnChecks.length+' combinations of an open panel and a return label in completed extra walks.');
line('- '+native.flows.filter(f=>f.completedFlows.length).length+' of '+native.flows.length+
  ' upstream iOS scenarios have related completed portrait flows. These are [comparisons](../native-flows.json) with test definitions. Executing native tests requires a device or simulator.');
line('- The [source audit](../source-controls.json) found '+source.literalIDs+' literal test IDs across '+source.files+
  ' files. '+source.unobserved.length+' have no matching identifier in this extra walk. An ID can label a control, a screen or a shared component.');
line('- The [choice queue](../next-choices.json) lists '+choices.byKind.picker+' picker triggers, '+
  choices.byKind.segment+' segment options and '+choices.byKind.radio+
  ' menu options with no observed open or selected state in their flow. Data-dependent labels can change.');
line('- [Device and service limits](../gated.json) include location, camera, storage and third-party data. See [the methods](../search.md) for reproduction steps.');
