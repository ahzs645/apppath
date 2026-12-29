// node scripts/apps/research/walk/pg-coverage.js [--json]
// Read-only follow-up to pgmaps.js --report. Parse source, never load the
// mobile app, invoke Maestro, open a browser or modify the capture directory.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parsers as tsx } from 'prettier/plugins/babel';
import { parsers as yaml } from 'prettier/plugins/yaml';

const unique = values => [...new Set(values)].sort();
const surface = new Set(['Modal','FullScreen','Sheet','BottomSheet']);
const handlers = /^(?:onResponderMove|onAccessibilityAction|onTouchStart|onTouchEnd|onSwipe|onScrollEndDrag|onLongPress|onScrub)$/;
const count = items => Object.fromEntries(unique(items).map(item=>[item,items.filter(i=>i===item).length]));

function literals(node) {
  if(node?.type==='JSXExpressionContainer')return literals(node.expression);
  if(node?.type==='StringLiteral')return [node.value];
  if(node?.type==='ConditionalExpression')return [...literals(node.consequent),...literals(node.alternate)];
  return [];
}

// A nested sheet owns its own test IDs. Do not credit the enclosing modal
// for a child or follow component imports, data, spreads or dynamic IDs.
export function sourceSites(text,file) {
  const panels=[],gestures=[];
  if(!/<(?:Modal|FullScreen|Sheet|BottomSheet)\b|\bon(?:ResponderMove|AccessibilityAction|TouchStart|TouchEnd|Swipe|ScrollEndDrag|LongPress|Scrub)/.test(text))
    return {panels,gestures};
  function walk(node,parent) {
    if(!node?.type)return;
    if(node.type==='JSXElement'){
      const tag=node.openingElement;
      const component=text.slice(tag.name.start,tag.name.end);
      const attrs=tag.attributes.filter(a=>a.type==='JSXAttribute');
      const values=name=>unique(literals(attrs.find(a=>a.name.name===name)?.value));
      const site={file,line:tag.loc.start.line,component};
      if(surface.has(component)){
        const owner=parent?.line;
        parent={...site,owner,titles:values('title'),ids:[]};
        panels.push(parent);
      }
      parent?.ids.push(...values('testID'));
      const events=attrs.map(a=>a.name.name).filter(n=>handlers.test(n));
      if(events.length)gestures.push({...site,events,ids:values('testID')});
    }
    if(node.type==='CallExpression'&&node.callee.name==='onLongPressGesture')
      gestures.push({file,line:node.loc.start.line,events:['onLongPressGesture']});
    for(const child of Object.values(node)){
      if(Array.isArray(child))child.forEach(n=>walk(n,parent));
      else if(child?.type)walk(child,parent);
    }
  }
  walk(tsx['babel-ts'].parse(text).program);
  for(const panel of panels)panel.ids=unique(panel.ids);
  return {panels,gestures};
}

// Parse only command nodes in the YAML sequence. One command inside a
// repeat contributes one declaration irrespective of how often it runs.
export function nativeGestures(text) {
  const result=[];
  const entries=node=>(node?.children||[]).filter(n=>n.type==='mappingItem')
    .map(n=>n.children.map(side=>side.children[0]));
  function visit(node) {
    if(node.type==='sequenceItem'){
      for(const [key,args] of entries(node.children[0])){
        const command=key?.value;
        if(!['longPressOn','swipe','doubleTapOn','setOrientation'].includes(command))continue;
        if(command==='setOrientation'&&!/^LANDSCAPE_/.test(args?.value))continue;
        const site={line:key.position.start.line,command};
        if(command==='setOrientation')site.orientation=args.value;
        for(const [field,value] of entries(args)){
          if(['id','point','start','end','direction'].includes(field?.value))site[field.value]=value?.value;
        }
        result.push(site);
      }
    }
    node.children?.forEach(visit);
  }
  visit(yaml.yaml.parse(text));
  return result;
}

export function compareSites({panels,gestures,commands},walks,links) {
  const rows=Object.entries(walks).filter(([,r])=>!r.error&&r.captures?.length);
  const current=new Map(rows);
  const images=rows.flatMap(([,r])=>r.captures);
  const controls=new Map();
  for(const image of images)for(const id of image.controls||[]){
    if(!controls.has(id))controls.set(id,[]);
    controls.get(id).push(image.screen.id);
  }
  const relatives=new Map(links.map(s=>[s.file,s.relatedFlows]));
  const summary={
    completed:rows.length,images:images.length,
    withoutEventLog:rows.filter(([,r])=>!r.events?.length).map(([id])=>id),
    viewports:count(images.map(c=>c.viewport?.join('×')||'unknown')),
    detents:count(images.flatMap(c=>c.sheet?[c.sheet[0]]:[])),
    panels:count(panels.map(p=>p.component)),
    handlers:count(gestures.flatMap(s=>s.events)),
    commands:count(commands.map(c=>c.orientation||c.command)),
    input:count(rows.flatMap(([,r])=>(r.events||[]).map(e=>e.action)))
  };
  const sites=panels.map(site=>({...site,
    possibleImages:unique(site.ids.flatMap(id=>controls.get(id)||[]))
  }));
  const native=commands.map(command=>{
    const related=(relatives.get(command.file)||[]).filter(flow=>current.has(flow));
    const alternatives=[];
    for(const flow of related)for(const e of current.get(flow).events||[]){
      // A keyboard menu shortcut or mouse pan can reach a similar view,
      // but neither establishes native gesture coverage.
      if(command.command==='longPressOn'&&command.id&&command.id===e.id&&['press','tap'].includes(e.action))
        alternatives.push(flow+' '+(e.key||e.action));
      if(command.command==='swipe'&&e.action==='pan')alternatives.push(flow+' mouse pan');
    }
    return {...command,related,alternatives:unique(alternatives)};
  });
  return {
    scope:'Static declarations and recorded extra flows only. A shared ID suggests a possible image. Missing IDs, nested components, dynamic state and the separate baseline require review. Native commands and alternative inputs are not native test results. Direct mouse calls may lack event logs.',
    summary,sites,gestures,native
  };
}

export function scan(root,out) {
  const read=file=>readFileSync(file,'utf8');
  const declarations={panels:[],gestures:[],commands:[]};
  const files=readdirSync(root,{recursive:true}).filter(f=>
    /\.tsx$/.test(f)&&!/(?:^|\/)(?:dev|__tests__)\/|\.(?:android|test|spec)\.tsx$/.test(f)).sort();
  for(const file of files){
    const {panels,gestures}=sourceSites(read(join(root,file)),file);
    declarations.panels.push(...panels);
    declarations.gestures.push(...gestures);
  }
  const folder=join(root,'../test/flows');
  for(const file of readdirSync(folder).filter(f=>/^ios-.*\.yaml$/.test(f)).sort()){
    for(const command of nativeGestures(read(join(folder,file))))declarations.commands.push({file,...command});
  }
  return compareSites(declarations,JSON.parse(read(join(out,'walk.json'))),
    JSON.parse(read(join(out,'native-flows.json'))).flows);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=scan(process.env.PGMAPS_SOURCE||'.sources/mobile/pgmaps/apps/mobile/src',
    process.env.WALK_PG_OUT||'dist/new/walk/pgmaps');
  if(process.argv.includes('--json'))console.log(JSON.stringify(result,null,2));
  else{
    console.log(result.scope);
    console.log(result.summary);
    console.log('Source panels with literal controls absent from completed portrait captures');
    for(const p of result.sites.filter(p=>p.ids.length&&!p.possibleImages.length))
      console.log(p.file+':'+p.line,p.component,p.titles.join(' / '),p.ids.join(', '));
    console.log('Gesture handlers to review');
    for(const g of result.gestures)console.log(g.file+':'+g.line,g.events.join(', '));
    console.log('Long press, double tap and landscape examples');
    for(const n of result.native.filter(n=>n.command!=='swipe'))
      console.log(n.file+':'+n.line,n.orientation||n.command,n.id||n.point||'',n.alternatives.join(', '));
  }
}
