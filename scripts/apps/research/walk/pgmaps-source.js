// Compare declared React Native test IDs against the local walk. A test ID is
// a discovery hint, not a screen, an action, or proof of a unique destination.
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {parsers} from 'prettier/plugins/babel';

// Executed in Chromium on the settled phone. Inspect only controls whose
// centre can actually be hit. A picker behind another sheet is not visible.
export function visibleChoices(){
  const reachable=el=>{
    const box=el.getBoundingClientRect();
    if(!box.width||!box.height)return false;
    const target=document.elementFromPoint(box.left+box.width/2,box.top+box.height/2);
    return !!target&&el.contains(target);
  };
  const segments=[...document.querySelectorAll('.pg-segments[role=group]')].filter(reachable)
    .map(el=>({
      id:el.dataset.testid,label:el.ariaLabel,
      items:[...el.querySelectorAll('button')].map(button=>({
        label:button.ariaLabel||button.innerText.trim(),selected:button.ariaPressed==='true',disabled:button.disabled
      }))
    }));
  const pickers=[...document.querySelectorAll('button.ap-picker')].filter(reachable)
    .map(el=>({id:el.dataset.testid,label:el.ariaLabel,caption:el.innerText.trim(),disabled:el.disabled}));
  return {segments,pickers};
}

export function auditChoices(walks){
  const groups=new Map(),pickers=new Map();
  let samples=0;
  for(const [flow,row] of Object.entries(walks)){
    const opened=row.captures.map(c=>c.choice).filter(Boolean);
    for(const {screen,choices} of row.captures){
      if(!choices)continue;
      samples++;
      for(const {id,label,items} of choices.segments){
        const key=JSON.stringify([flow,id,label,items.map(i=>i.label)]);
        if(!groups.has(key))groups.set(key,{flow,id,label,
          items:items.map(({label})=>({label,selectedIn:[],availableIn:[]}))});
        const group=groups.get(key);
        items.forEach((item,i)=>{
          if(item.selected)group.items[i].selectedIn.push(screen.id);
          if(!item.disabled)group.items[i].availableIn.push(screen.id);
        });
      }
      for(const {id,label,caption,disabled} of choices.pickers){
        const key=JSON.stringify([flow,id,label,label||id?undefined:caption]);
        if(!pickers.has(key))pickers.set(key,{flow,id,label,examples:[],opened:opened.some(c=>
          id?c.testID===id:c.label===(label||caption))});
        pickers.get(key).examples.push({screen:screen.id,caption,disabled});
      }
    }
  }
  return {
    scope:'Visible choices sampled on settled views, grouped by flow and label. A selection may be the default. An unopened picker is a review candidate in that flow only.',
    samples,segments:[...groups.values()],pickers:[...pickers.values()]
  };
}

// Parse JSX rather than searching strings or comments. Retain alternative
// prefixes in expressions like (browse ? 'project-feature-' : 'pick-') + i.
// Never execute app code or treat a wildcard match as proof of coverage.
function patterns(node){
  switch(node?.type){
    case 'JSXExpressionContainer':return patterns(node.expression);
    case 'ConditionalExpression':return [...patterns(node.consequent),...patterns(node.alternate)];
    case 'StringLiteral':return [node.value];
    case 'NullLiteral':return [];
    case 'Identifier':return node.name==='undefined'?[]:['*'];
    case 'BinaryExpression':
      if(node.operator==='+'){
        const right=patterns(node.right);
        return patterns(node.left).flatMap(prefix=>right.map(suffix=>prefix+suffix));
      }
      break;
    case 'TemplateLiteral':return [node.quasis.map(q=>q.value.cooked).join('*')];
  }
  return ['*'];
}

const menuKinds=new Map([
  ['Picker','choices'],['Menu','menu'],['OptionalMenu','choices'],
  ['ChoicePopover','popover'],['InfoPopover','popover'],['RoundMenu','actions']
]);

export function testSites(text,visit,menu){
  function walk(node){
    if(!node?.type)return;
    if(node.type==='JSXOpeningElement'){
      const attributes=node.attributes.filter(prop=>prop.type==='JSXAttribute');
      const testID=attributes.find(prop=>prop.name.name==='testID');
      const component=text.slice(node.name.start,node.name.end);
      if(menu&&menuKinds.has(component)){
        const property=name=>attributes.find(a=>a.name.name===name)?.value;
        const title=property('accessibilityLabel')||property('title')||property('label');
        const kind=component==='Menu'&&property('options')?'choices':menuKinds.get(component);
        menu({
          line:node.loc.start.line,component,kind,
          labels:title?[...new Set(patterns(title))]:[],
          ids:testID?[...new Set(patterns(testID.value))]:[]
        });
      }
      if(testID){
        const controls=attributes.map(a=>a.name.name)
          .filter(name=>/^on(?:Press|LongPress|Change|ChangeText|ValueChange|Select|Click)$/.test(name));
        visit({
          line:testID.loc.start.line,
          component,
          ...(controls.length?{handlers:controls}:{})
        },new Set(patterns(testID.value)));
      }
    }
    for(const item of Object.values(node)){
      if(Array.isArray(item))item.forEach(walk);
      else if(item?.type)walk(item);
    }
  }
  walk(parsers['babel-ts'].parse(text).program);
}

export function sourceControls(root,observed,actions,captures=[]){
  if(!existsSync(root))return;
  const sites=new Map(),computed=[],menus=[];
  const record=(id,source)=>{
    if(!sites.has(id))sites.set(id,[]);
    sites.get(id).push(source);
  };
  const files=readdirSync(root,{recursive:true}).filter(f=>
    /\.tsx$/.test(f)&&!/(?:^|\/)(?:dev|__tests__)\/|\.(?:android|test|spec)\.tsx$/.test(f)
  ).sort();
  for(const file of files){
    const text=readFileSync(join(root,file),'utf8');
    testSites(text,(site,patterns)=>{
      const location={file,...site};
      const dynamic=[];
      for(const pattern of patterns){
        if(pattern.includes('*'))dynamic.push(pattern);
        else record(pattern,location);
      }
      if(dynamic.length)computed.push({...location,patterns:dynamic});
    },site=>{
      const matches=captures.filter(c=>
        site.labels.includes(c.label)||c.testID&&site.ids.includes(c.testID));
      menus.push({file,...site,possibleViews:matches.map(c=>c.id)});
    });
  }
  const seen=new Map();
  for(const {flow,exact} of observed)for(const {testID,states,actedOn} of exact){
    if(!seen.has(testID))seen.set(testID,[]);
    seen.get(testID).push({flow,states,actedOn});
  }
  const ids=new Set([...seen.keys(),...actions.keys()]);
  for(const site of computed){
    const matchers=site.patterns.filter(pattern=>/[\w]/.test(pattern)).map(pattern=>
      new RegExp('^'+pattern.split('*').map(s=>s.replace(/[^\w-]/g,'\\$&')).join('.+')+'$'));
    if(!matchers.length)continue;
    site.possibleIDs=[...ids].filter(id=>matchers.some(re=>re.test(id))).sort();
  }
  const controls=[...sites].map(([testID,locations])=>({
    testID,locations,visible:seen.get(testID)||[],actions:actions.get(testID)||[]
  }));
  return {
    scope:'JSX test IDs from app TSX files matched to extra portrait walks by exact ID. Excludes development, test and Android-only TSX files. Computed ID patterns list possible matches for review only. The baseline screenshots are not indexed here.',
    files:files.length,
    literalIDs:controls.length,
    unobserved:controls.filter(c=>!c.visible.length&&!c.actions.length).map(c=>c.testID),
    computed,controls,
    menus:{
      scope:'JSX choice, action and information menus. Possible views share an exact label or a test ID with an opened menu. They may come from a shared component. Dynamic titles and conditional branches require review.',
      sites:menus
    }
  };
}

// Find unobserved destinations without trying arbitrary buttons. A visible
// state may be the default. Sending focus to a menu row does not select it.
// The handoff names the shortest captured example of this opportunity in
// the flow, so a reviewer can inspect the image before writing a test.
export function nextChoices(walks,visible=auditChoices(walks)){
  const views=new Map(),menus=new Map(),targets=[];
  for(const [flow,walk] of Object.entries(walks)){
    for(const {screen,choice} of walk.captures){
      views.set(screen.id,screen);
      if(!choice?.items)continue;
      const {testID:id,label,items}=choice;
      const key=JSON.stringify([flow,id,label,items.map(row=>row.label)]);
      if(!menus.has(key))menus.set(key,{flow,id,label,items:items.map(row=>
        ({index:row.index,label:row.label,availableIn:[],selectedIn:[]}))});
      const group=menus.get(key);
      items.forEach((row,i)=>{
        if(row.selected)group.items[i].selectedIn.push(screen.id);
        if(!row.disabled)group.items[i].availableIn.push(screen.id);
      });
    }
  }
  const length=id=>views.get(id).steps?.length||0;
  function add(kind,{flow,id,label,examples},ids,option){
    if(!ids.length)return;
    const example=ids.reduce((a,b)=>length(b)<length(a)?b:a);
    // Committing a menu choice may immediately close the menu. Keep
    // the row in the review queue until its selection is visible, but
    // distinguish an observed tap from an option we never touched.
    const matchedTaps=kind==='radio'&&label&&walks[flow].events?.filter(e=>
      e.action==='tap'&&e.role==='menuitemradio'&&e.menu===label&&e.option===option.label).length;
    const caption=!label&&!id&&examples?.find(item=>item.screen===example)?.caption;
    targets.push({flow,kind,example,id,label,...(caption?{caption}:{}),
      ...(option?{option}:{}),...(matchedTaps?{matchedTaps}:{}),steps:length(example)});
  }
  for(const group of visible.pickers){
    if(!group.opened)add('picker',group,group.examples.filter(e=>!e.disabled).map(e=>e.screen));
  }
  for(const [kind,groups] of [['segment',visible.segments],['radio',[...menus.values()]]]){
    for(const group of groups){
      group.items.forEach((item,index)=>{
        if(!item.selectedIn.length)add(kind,group,item.availableIn,{index,label:item.label});
      });
    }
  }
  targets.sort((a,b)=>(a.kind==='picker'?0:1)-(b.kind==='picker'?0:1)||
    Number(!!a.matchedTaps)-Number(!!b.matchedTaps)||
    a.steps-b.steps||a.flow.localeCompare(b.flow)||a.example.localeCompare(b.example));
  return {
    scope:'Manual review queue. Pickers have no observed open menu in this flow. Other options have no capture where they are selected in this group. matchedTaps counts recorded taps with the same menu and option labels in this flow. A tapped row can disappear when the menu closes. Defaults, labels and option lists may change with data. Each example points to a captured view with directions in screens.json.',
    byKind:Object.fromEntries(['picker','segment','radio'].map(key=>[key,targets.filter(t=>t.kind===key).length])),
    targets
  };
}
