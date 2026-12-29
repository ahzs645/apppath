// Audit the tested routes against the app's actual navigation definitions.
// An observed control is a review candidate only. Never click it automatically.
import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import inventory from '../../pgmaps/inventory.cjs';
import {auditChoices,nextChoices,sourceControls} from './pgmaps-source.js';
import {paintedScene} from './pgmaps-paint.js';

const gates=[
  {type:'scope',views:['Landscape','Split view','Native gesture recognizers'],reason:'This walk uses a 402 × 874 portrait phone in Chromium. Native device flows have separate platform requirements.'},
  {type:'device',views:['GPS fixes and navigation','Background tracks','Camera and photo library'],reason:'Depend on hardware, operating system permissions and live position. The review uses map taps and the bundled walking examples.'},
  {type:'device',views:['Share sheet and exports','Document picker','Storage provider','Tile pack transfers'],reason:'Require native providers or transfers. The review stops at the controls.'},
  {type:'external',views:['Team delivery','Original articles','Online workspace interactions','Account changes'],reason:'Outside this local phone. The review avoids navigating to external sites, messaging and server mutations.'},
  {type:'external',views:['Forecast times','Forecast map imagery','Legend graphic'],reason:'These require live MSC GeoMet responses. The forecast picker and attribution can open independently of that service.'},
  {type:'scope',views:['All record combinations','Arbitrary map coordinates','Every possible slider value and weight'],reason:'Representative interactions cover screen layouts. Counts are bounded by the paths listed in the report.'}
];

const exists=(base,name)=>existsSync(join(base,name));
const json=(base,name)=>JSON.parse(readFileSync(join(base,name),'utf8'));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export function names(text,name) {
  const def=text.match(new RegExp('export type '+name+' =([^\\n]*(?:\\n  \\|[^\\n]+)*)'));
  assert(def,'Missing source declaration for '+name);
  return [...def[1].matchAll(/'([^']+)'/g)].map(match=>match[1]);
}
export function report({out,walks,flowList,save}) {
  const root=process.env.PGMAPS_SOURCE || '.sources/mobile/pgmaps/apps/mobile/src';
  const evidence=process.env.WALK_PG_BASELINE || 'dist/new/reference';
  const read=file=>readFileSync(join(root,file),'utf8');
  const reference=(id)=>exists(evidence,'verified/'+id+'.png');
  const available=new Set(inventory.all.map(([id])=>id));
  const route=id=>({id,listed:available.has(id),baseline:reference(id)});
  const groups={};
  if(exists(root,'navigation/routes.ts')) {
    const definition=read('navigation/routes.ts');
    for(const type of ['Panel','FieldSheet','PageName'])groups[type]=names(definition,type).map(route);
    groups.Tab=[...read('components/native/MapNavigation.types.ts').matchAll(/\{ id: '([^']+)'/g)].map(m=>route(m[1]));
    groups.Indoor=names(read('indoor/model.ts'),'Panel').map(id=>route('unbc-'+(id==='about'?'info':id)));
    const hills=read('ski/SkiMap.tsx').match(/const \[panel, show\] = useState<([^>]+)>/);
    if(hills)groups.Ski=[...hills[1].matchAll(/'([^']+)'/g)].map(m=>route('ski-'+m[1]));
  }
  const missing=[...available].filter(id=>!reference(id));
  const stories=exists(evidence,'stories')?readdirSync(join(evidence,'stories')).filter(n=>n.endsWith('.json')).map(n=>json(evidence,'stories/'+n)):[];
  const chapters=exists(evidence,'chapters')?readdirSync(join(evidence,'chapters')).filter(n=>exists(evidence,'chapters/'+n+'/summary.json')).flatMap(n=>json(evidence,'chapters/'+n+'/summary.json').chapters || []):[];
  const edges=[];
  const observed=[];
  const actions=new Map();
  const signatures=new Map();
  const evidenceGroups=new Map();
  const collapse=id=>id.replace(/-[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i,'-#').replace(/-\d+$/,'-#');
  const screens=[];
  const playback=json(out,'playback.json');
  const paths=[];
  const fallback=[];
  const choices=[];
  const overlays=[];
  const menuActions=[];
  const menuPaint=[],textPaint=[],canvasPaint=[];
  let size=0;
  for(const [key,entry] of flowList){
    assert(available.has(entry.page),'Unlisted route '+entry.page);
    const walk=walks[key];
    paths.push({
      flow:key,
      page:entry.page,
      group:entry.group,
      status:!walk?'unvisited':walk.error?'review':'verified',
      views:walk?.captures.map(c=>c.screen.id)||[]
    });
    if(!walk)continue;
    let prior;
    let priorEvent=0;
    // Separate sibling flows even when their shared component emits the
    // same testID. An inspection picker tap cannot cover a transit picker.
    const families=new Map();
    const tapped=new Set();
    for(const event of walk.events || []){
      if(event.id)tapped.add(event.id);
      if(event.menu&&event.action==='tap'){
        menuActions.push({flow:key,menu:event.menu,option:event.option,role:event.role});
      }
    }
    for(const node of walk.captures){
      const {screen:s,signature}=node;
      assert.match(s.id,/^extra-[a-z0-9-]+$/);
      assert.equal(s.image,s.id+'.png');
      const bytes=readFileSync(join(out,s.image));
      size+=bytes.length;
      assert.equal(digest(bytes),signature,s.image+' differs from its recorded capture');
      assert(bytes.readUInt32BE(16)===402 && bytes.readUInt32BE(20)===874,s.image+' has the wrong dimensions');
      assert.deepEqual(node.viewport,[402,874]);
      if(node.hits){
        assert(Number.isInteger(node.eventCount)&&node.eventCount>=priorEvent&&
          node.eventCount<=walk.events.length,'Unexpected input boundary for '+s.id);
        priorEvent=node.eventCount;
        assert.equal(new Set(node.hits.map(h=>h.target)).size,node.hits.length,'Ambiguous hit for '+s.id);
        for(const {target,x,y,bounds} of node.hits){
          if(bounds){
            const [l,t,r,b]=bounds;
            assert(bounds.length===4&&bounds.every(Number.isInteger)&&l>=0&&t>=0&&l<=x&&t<=y&&
              r>x&&b>y&&r<=402&&b<=874,'Invalid control bounds for '+s.id);
          }
          assert(target&&Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<402&&y>=0&&y<874,
            'Out-of-view hit for '+s.id);
        }
      }
      const replay=playback[s.id];
      assert(replay&&replay.url===s.url,s.id+' does not match its playback entry');
      assert(replay.manual||replay.marker&&replay.actions.length,s.id+' requires a manual explanation or a replay path');
      for(const action of replay.actions){
        if(['tap','fill','press'].includes(action.action)&&action.target?.startsWith('@')){
          tapped.add(action.target.slice(1));
        }
      }
      const routeKey=new URLSearchParams(s.url).get('page');
      assert(available.has(routeKey),s.id+' starts on a missing page');
      assert(s.steps.length>0 && s.steps.every(item=>typeof item==='string' && item.trim()),s.id+' has missing instructions');
      assert.equal(node.font,'sf-pro');
      assert.equal(node.loading,false);
      assert(!node.maps.some(m=>!m.ready));
      if(node.fallback?.length)fallback.push({id:s.id,symbols:node.fallback});
      if(!signatures.has(signature))signatures.set(signature,[]);
      signatures.get(signature).push(s.id);
      // Different pixels can come from a moving map or animation. Flag
      // ambiguous destinations even when their PNG digests are different.
      if(!replay.manual){
        const evidence=JSON.stringify([s.url,replay.marker,node.active||[],node.values||{},node.sheet?.[0],
          node.visibleWidgets||node.widgets||[],node.controls||[]]);
        if(!evidenceGroups.has(evidence))evidenceGroups.set(evidence,[]);
        evidenceGroups.get(evidence).push(s.id);
      }
      for(const id of node.controls || []){
        const family=collapse(id);
        if(!families.has(family))families.set(family,new Map());
        const instances=families.get(family);
        if(!instances.has(id))instances.set(id,new Set());
        instances.get(id).add(s.id);
      }
      if(node.choice)choices.push({id:s.id,...node.choice});
      if(node.overlay)overlays.push({id:s.id,...node.overlay});
      if(node.menuPaint)menuPaint.push({id:s.id,...node.menuPaint});
      if(node.textPaint)textPaint.push({id:s.id,...node.textPaint});
      if(node.wheelPaint){
        assert(node.wheelPaint.fraction>=.12&&node.wheelPaint.hueBins>=4,'Blank wheel in '+s.id);
        canvasPaint.push({id:s.id,widget:'WheelDOM',...node.wheelPaint});
      }
      if(node.scenePaint){
        assert(paintedScene(node.scenePaint),'Blank terrain in '+s.id);
        canvasPaint.push({id:s.id,widget:'SceneDOM',...node.scenePaint});
      }
      // Independent menus can share a starting sheet. If the new route
      // diverges, describe the steps from that sheet instead of appending
      // steps to a sibling menu that has already been dismissed.
      const follows=prior?.url===s.url && prior.steps.every((step,i)=>step===s.steps[i]);
      const from=follows?prior.id:s.url.replace(/^\?page=/,'').replace(/&focus=1$/,'');
      const steps=follows?s.steps.slice(prior.steps.length):s.steps;
      edges.push({flow:key,from,to:s.id,steps,...(node.active ? {active:node.active}:{})});
      prior=s;
      screens.push(s);
    }
    for(const id of tapped){
      if(!actions.has(id))actions.set(id,[]);
      actions.get(id).push({flow:key,verified:!walk.error});
    }
    for(const [id,instances] of families){
      const exact=[...instances].map(([testID,states])=>({testID,states:[...states],actedOn:tapped.has(testID)}));
      observed.push({
        flow:key,page:entry.page,id,example:exact[0].states[0],
        actedOn:exact.some(item=>item.actedOn),exact
      });
    }
  }
  const repeats=[...signatures.values()].filter(v=>v.length>1);
  // The phone gallery also includes the baseline. Flag cases that would
  // count the same PNG as both a new interaction and an existing screen.
  const baselineTwins=[];
  for(const key of available){
    if(!reference(key))continue;
    const hash=digest(readFileSync(join(evidence,'verified',key+'.png')));
    if(signatures.has(hash))baselineTwins.push({route:key,views:signatures.get(hash)});
  }
  const manual=Object.entries(playback).filter(([,route])=>route.manual)
    .map(([id,route])=>({id,reason:route.manual}));
  const tools=exists(root,'tools/registry.ts')?
    [...read('tools/registry.ts').matchAll(/^  '?([a-z-]+)'?: \{ icon: '[^']+', Panel: ([A-Za-z]+)/gm)]
      .map(([,id,panel])=>{
        const related=paths.filter(path=>path.flow==='tool-'+id||
          id==='food-spinner'&&path.flow==='wheel-result'||
          id==='parks'&&path.flow==='park-details'||
          id==='stories'&&['Stories','Research','Index Lab'].includes(path.group));
        return {id,panel,related:related.map(path=>path.flow),completed:related.filter(path=>path.status==='verified').length};
      }):[];
  const profileFile='../../../src/lib/mapApps/featureDetails.ts';
  const profiles=exists(root,profileFile)?read(profileFile).match(/const profiles:[^=]+=[^{]*\{([\s\S]*?)\n\}/)?.[1]:'';
  const featureProfiles=[...(profiles||'').matchAll(/^  (\w+): \{/gm)].map(([,mode])=>{
    const key={
      explorer:'search',food:'wheel-result',parks:'table-layers',projects:'chapter-tools',
      heatShade:'feature-heat',openLitterMap:'feature-litter',walkability:'feature-walk',
      water:'inspect-water',bcer:'inspect-bcer',assessment:'inspect-assessment',remediation:'inspect-remediation'
    }[mode]||'feature-'+mode;
    const flow=paths.find(p=>p.flow===key);
    return {mode,related:key,status:flow?.status??'unmapped',views:flow?.views??[]};
  });
  const extraPanels=[
    ['Library',{'home':'library','item':'extra-library-point','list':'extra-library-list'}],
    ['Cloudburst',{'gallery':'extra-cloud-gallery','settings':'extra-cloud-settings'}],
    ['Ski Hills',{'route':'ski-route','ride':'extra-ski-ride','pause':'extra-ski-paused','options':'extra-ski-ride-options',
      'times':'extra-ski-times','controls':'extra-ski-controls'}],
  ].flatMap(([group,panels])=>Object.entries(panels).map(([panel,id])=>({
    group,panel,id,available:available.has(id)?reference(id):screens.some(s=>s.id===id)
  })));
  const cards=overlays.flatMap(o=>(o.cards||[]).map(card=>({...card,example:o.id})));
  const opened=new Set(cards.map(c=>c.id));
  const direct=exists(root,'features/map/MapBrowser.tsx')&&
    /<ListItem\s+testID="open-cloudburst"/.test(read('features/map/MapBrowser.tsx'))?['open-cloudburst']:[];
  save('coverage',{
    scope:'Local portrait interactions recorded in Chromium. A playback candidate still needs a separate launch test. Manual steps remain in the gallery.',
    captures:screens.length,unique:signatures.size,bytes:size,baselineTwins,fallback,
    indistinguishableMarkers:[...evidenceGroups.values()].filter(group=>group.length>1),
    pickerChecks:{
      menus:choices.length,
      options:choices.reduce((n,c)=>n+c.options,0),
      keyboardTraversal:choices.filter(c=>c.focusedRows).length,
      rowsFocused:choices.reduce((n,c)=>n+(c.focusedRows||0),0),
      focusRestored:choices.filter(c=>c.restored).length,
      scope:'Keyboard traversal focuses enabled options without committing a new selection. Each opened picker is one view.'
    },
    mapCardChecks:{
      cards:opened.size,examples:cards,direct,
      untested:[...available].filter(id=>/^(?:mode-|open-)/.test(id)&&!direct.includes(id)&&!opened.has(id)),
      layouts:overlays.filter(o=>o.cards?.length).length,
      scope:'Menus opened with Arrow Down and closed with Escape. Ordered action lists group equivalent menus. Direct entries use a plain list row. No map defaults, downloads or saved copies are changed.'
    },
    textPaint:{
      scope:'One Chromium text-node sample per inspected non-menu view. Canvas and SVG glyphs require separate verification.',
      inspected:textPaint.length,measured:textPaint.filter(m=>m.fonts?.length).length,
      families:[...new Set(textPaint.flatMap(m=>(m.fonts||[]).map(f=>f.familyName)))],
      samples:textPaint
    },
    canvasPaint:{
      scope:'Pixels in selected regions of saved phone PNGs. WheelDOM must show several hues. SceneDOM must have a varied surface even when the marker is visible.',
      inspected:canvasPaint.length,samples:canvasPaint
    },
    menuPaint:{
      scope:'One Chromium text-node sample per inspected menu. Platform fonts report glyph use, while backdrop and radius record the computed panel style. Samples do not establish native screenshot parity.',
      inspected:menuPaint.length,measured:menuPaint.filter(m=>m.fonts?.length).length,
      families:[...new Set(menuPaint.flatMap(m=>(m.fonts||[]).map(f=>f.familyName)))],
      sampledGlass:menuPaint.filter(m=>m.sampled).length,
      cssOnly:menuPaint.filter(m=>m.sampled===false).map(m=>m.id),
      samples:menuPaint
    },
    playback:{candidates:screens.length-manual.length,manual},
    tools,featureProfiles,extraPanels,choices,overlays,menuActions,paths,
  });
  save('native-flows',{
    scope:'Native iOS scenarios reviewed as a source of interaction ideas. The links show related portrait examples and do not claim a native replay.',
    flows:nativeAudit(root,walks,observed,actions)
  });
  const carriers=screens.find(s=>s.id==='extra-key-network-sites');
  save('gated',carriers?.note?[...gates,{type:'data',views:['Individual carrier maps'],reason:carriers.note}]:gates);
  const model=exists(out,'route-model.json')?json(out,'route-model.json'):undefined;
  const current=model&&exists(root,'navigation/routes.ts')&&model.sourceHash===digest(read('navigation/routes.ts'))&&
    exists(root,'navigation/useNavigation.ts')&&model.producersHash===digest(read('navigation/useNavigation.ts'));
  const checkedReturns=Object.entries(walks).flatMap(([flow,row])=>
    (row.returns||[]).map(check=>({flow,...check})));
  save('navigation',{
    scope:'Named app routes and additional tested states. Counts of existing references and this walk are separate.',
    groups,
    ...(current?{reducer:{
      scope:model.scope,...model.summary,
      returnChecks:model.returns.map(item=>({...item,checks:checkedReturns.filter(
        check=>check.top===item.top&&check.label===item.label)}))
    }}:{}),
    baseline:{
      listed:inventory.entries,existing:available.size-missing.length,missing,
      app:inventory.app,maps:inventory.maps,projects:inventory.project,
      storyReports:stories.length,storyReturns:stories.filter(s=>s.returned).length,
      chapterReports:chapters.length,chapterMarkers:chapters.filter(c=>c.visible && !c.loading).length
    },
    extra:{defined:flowList.size,attempted:[...flowList.keys()].filter(k=>walks[k]).length,
      completed:[...flowList.keys()].filter(k=>walks[k]&&!walks[k].error).length,
      states:screens.length,startingLinks:new Set(screens.map(s=>s.url)).size,duplicateImages:repeats},
    edges
  });
  save('candidates',{
    scope:'Visible test IDs per flow and control family. A family is marked acted on only when that flow used an observed ID. The exact list distinguishes each indexed row and its source screens. Review candidates before adding actions. Some are descriptive or lead to a gated operation.',
    observed
  });
  const controls=sourceControls(root,observed,actions,[...choices,...overlays]);
  if(controls)save('source-controls',controls);
  const visible=auditChoices(walks);
  save('visible-choices',visible);
  save('next-choices',nextChoices(walks,visible));
  assert.equal(repeats.length,0,'Review identical screenshots in navigation.json');
  assert.equal(baselineTwins.length,0,'Review duplicate baseline images in coverage.json');
}

// Link the upstream Maestro scenarios to equivalent portrait interactions.
// A link describes overlap in intent only. The native flows require iOS, and
// can exercise device permissions, rotations and file writes outside this run.
const nativeLinks={
  startup:['tab-loop'],
  navigation:['tab-loop','settings-weather','tool-food-spinner','wheel-result'],
  'basemap-area':['area-basemap','area-data','frame-polygon'],
  boundaries:['legend','key-monitoring'],
  'catalogue-origin':['catalogue-lower'],
  'download-frame':['frame-preview','frame-polygon'],
  'field-coordinates':['entry'],
  'food-detail':['tool-inspections','wheel-result'],
  'index-lab':['lab-index','model-controls'],
  'library-navigation':['saved-list','field-library','library-filters'],
  'map-catalogue':['catalogue-lower','preferences','map-card-menus'],
  'map-controls':['map-photo','field-place','shape-line','shape-polygon'],
  'map-display':['expanded-key','food-hazard'],
  'map-offline-menu':['area-basemap','area-data','map-card-menus','settings-weather'],
  'map-overlap':['search'],
  'map-picker':['table-layers'],
  'map-scale':['map-information','map-scale'],
  'map-search':['search'],
  'map-subpages':['preferences'],
  'map-table':['table-layers','table-columns','table-options','table-reorder','table-summary','table-layout'],
  'map-table-edges':['table-layers','table-columns','table-scope'],
  'map-table-rotation':['table-layers'],
  'map-table-sheet':['table-options'],
  'map-tabs':['map-tabs','preferences'],
  'map-view-switch':['food-hazard','tool-drought'],
  'measure-menu':['field-menu','track','track-policy'],
  'saved-page':['saved-list'],
  'scale-options':['map-scale'],
  'story-area':['chapter-tools'],
  'story-boundaries':['chapter-tools'],
  'story-reader':['chapter-tools','chapter-list','chapter-continuous','chapter-compare'],
  'story-scroll':['chapter-list'],
  'story-strip':['model-strip'],
  'project-download':['model-offline'],
  'tab-drag':['tab-drag'],
  'table-return':['table-layers']
};
function nativeAudit(root,walks,observed,actions){
  const folder=join(root,'../test/flows');
  if(!existsSync(folder))return [];
  const seen=new Map();
  for(const {flow,exact} of observed)for(const {testID} of exact){
    if(!seen.has(testID))seen.set(testID,[]);
    seen.get(testID).push(flow);
  }
  return readdirSync(folder).filter(f=>f.startsWith('ios-')&&f.endsWith('.yaml')).map(file=>{
    const name=file.slice(4,-5);
    const yaml=readFileSync(join(folder,file),'utf8');
    const equivalents=nativeLinks[name]||[];
    // Literal Maestro identifiers only. A matching ID is a lead for parity
    // checks. It does not mean we executed the native test or its assertion.
    const ids=new Set([...yaml.matchAll(/^\s+id:\s*["']?([\w-]+)["']?\s*$/gm)].map(m=>m[1]));
    return {file,
      identifiers:[...ids].map(id=>({id,visibleIn:seen.get(id)||[],actions:actions.get(id)||[]})),
      screenshotLabels:[...yaml.matchAll(/^\s*- takeScreenshot:\s*(\S+)/gm)].map(m=>m[1]),
      relatedFlows:equivalents,
      completedFlows:equivalents.filter(id=>walks[id]&&!walks[id].error),
      availableExamples:equivalents.flatMap(id=>(walks[id]?.captures||[]).map(c=>c.screen.id))
    };
  });
}
