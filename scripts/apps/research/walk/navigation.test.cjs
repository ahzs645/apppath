// node --test scripts/apps/research/walk/navigation.test.cjs
// The fixtures need no browser or app. Set WALK_OUT to check a saved graph too.
const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {identify,label}=require('./uikit-navigation.cjs');
const {compile}=require('./compile-navigation.cjs');
const {tapMap,movements}=require('./tap-map.cjs');

const hash=data=>createHash('sha256').update(data).digest('hex');
const screen=(selected,labels,check)=>({selected,labels:['SwiftUI content',...labels],check});
const copy=data=>JSON.parse(JSON.stringify(data));

// Verify every arrival, including secondary paths that revisit a node.
// A picker can display identical contents under eight different presenters.
// https://developer.apple.com/videos/play/wwdc2022/10054/
// https://github.com/mozilla-mobile/firefox-ios/wiki/Test-Automation-Efficiency-UI-Testing-Guide-for-Firefox-iOS
function verifyArrivals(graph,ui,picture,verified){
  const seen=new Set();
  for(const {from,action,to} of graph.edges){
    const token=JSON.stringify([from,action.name]);
    assert(!seen.has(token),'Repeated source and action '+token);
    seen.add(token);
    const a=graph.nodes[from],b=graph.nodes[to];
    const check=b.selected==='Settings'?String(b.pricing):undefined;
    const inferred=identify({...b,check},a);
    assert.equal(inferred.id,b.id,'Unexpected arrival from '+a.id+' via '+action.name);
    assert.equal(inferred.back,b.back);
    assert.equal(inferred.pricing,b.pricing);
  }
  for(const node of Object.values(graph.nodes)){
    if(!verified.evidence[node.id])continue;
    assert.equal(hash(picture(node.id)),node.digest);
    const reference=ui.visits.find(v=>v.id===node.id);
    if(reference){
      assert.deepEqual(node.labels,reference.labels);
      assert.equal(node.selected,reference.selected);
    }
    for(const e of node.path){
      const previous=graph.nodes[e.from].id;
      assert(verified.evidence[previous],node.id+' relies on an unverified '+previous);
    }
  }
}

// Deduplicate files on purpose. Different return paths can share the same asset.
function gallery(pairs,build='uikit'){
  const assets=[],rows=[];
  for(const [id,digest] of pairs){
    let asset=assets.find(a=>a.digest===digest);
    if(!asset){asset={id,digest};assets.push(asset)}
    rows.push({id,asset:asset.id,build,app:build==='current'?'PGMaps':'TCGer',width:402,height:874});
  }
  return {rows,assets};
}

function fixture(){
  const graph={nodes:{},edges:[],remaining:[],failures:[]};
  const ui={build:'uikit',font:'sf-pro',errors:[],failures:[],blocked:[],visits:[],targets:[]};
  const pictures=new Map();
  const byId={};
  function edge(from,name,to){
    const action={name,x:24+from.hits.length*36,y:100};
    assert(!from.hits.some(a=>a.name===name));
    from.hits.push(action);
    ui.targets.push({...action,reachable:true,disabled:false});
    const movement={from:from.key,to:to.key,action};
    graph.edges.push(movement);
    return movement;
  }
  function visit(id,from,name,state,extra=false){
    id='uikit-'+id;
    const result=identify(state,from);
    assert.equal(result.id,id);
    const key=hash(JSON.stringify([state, state.selected?null:from.id])).slice(0,24);
    assert(!graph.nodes[key]);
    const bytes=Buffer.from(JSON.stringify(state));
    pictures.set(id,bytes);
    const digest=hash(bytes);
    const item={...state,...result,key,hits:[],digest,font:'sf-pro',sf:true,material:!!state.selected,
      keyboard:null,match:extra?null:{id,digest,errors:0}};
    item.path=from?[...from.path,edge(from,name,item)]:[];
    if(!extra)ui.visits.push({id,...state,digest,keyboard:null,actions:[]});
    byId[id]=graph.nodes[key]=item;
    return item;
  }
  const metrics=['Folder BINDERS 2','Rectangle Stack Fill UNIQUE CARDS 8','Square On Square TOTAL COPIES 12'];
  const value='Dollarsign Circle Fill EST. VALUE $129.00';
  const overview=on=>screen('Home',['Overview',...metrics,...(on?[value]:[]),
    'Recent Binders','First editions','Trade binder','Search Cards']);
  const home=visit('home',null,null,overview(true));
  const settings=visit('settings',home,'Settings',screen('Settings',['Settings','Show pricing'],'true'));
  const off=visit('pricing-off',settings,'Show pricing',screen('Settings',['Settings','Show pricing'],'false'));
  const hidden=visit('home-pricing-off',off,'Home',overview(false));
  edge(off,'Show pricing',settings);
  edge(settings,'Home',home);
  edge(hidden,'Settings',off);
  for(const [root,prefs,on] of [[home,settings,true],[hidden,off,false]]){
    const suffix=on?'':'-pricing-off';
    const names=['First editions','Trade binder'];
    const rows=names.map((n,i)=>n+' Forward '+(i?'3 cards':'5 cards')+(on?(i?' $39.00':' $90.00'):''));
    const folders=names.map((n,i)=>'Folder '+n+(i?' 4':' 8')+' copies Forward');
    const list=visit('collections'+suffix,root,'Collections',screen('Collections',['Collections','New Binder',...rows]));
    for(const name of on?[...metrics,value]:metrics)edge(root,name,list);
    edge(prefs,'Collections',list);
    edge(list,'Settings',prefs);
    edge(list,'Home',root);
    const search=visit('search'+suffix,root,'Search Cards',screen(null,['Search Cards','Cancel',...folders]),!on);
    const create=visit('create'+suffix,list,'New Binder',screen(null,['Cancel','New Binder','Create']),!on);
    edge(create,'Cancel',list);
    edge(search,'Cancel',root);
    for(const origin of [root,list])for(const [i,binder] of names.entries()){
      const slug=origin===root&&!on&&!i?'details':i?'trade':'first';
      const id=slug+(origin===root?'':'-collections')+suffix;
      const detail=visit(id,origin,origin===root?binder:rows[i],
        screen(origin.selected,['‹ Back',binder,'Add card',...(on?['$14.00']:[])]),origin!==root||(!on&&!!i));
      if(origin===root)edge(search,folders[i],detail);
      edge(detail,'‹ Back',origin);
      edge(detail,'Settings',prefs);
      edge(detail,origin===root?'Collections':'Home',origin===root?list:root);
      const picker=visit('add-to-'+id,detail,'Add card',screen(null,['Cancel','Add a sample card','Moon']),true);
      edge(picker,'Cancel',detail);
    }
  }
  for(const v of ui.visits)v.actions=byId[v.id].hits.map(a=>a.name);
  return {graph:copy(graph),ui,picture:id=>pictures.get(id)};
}

test('a sheet needs its own presenter and the pricing setting needs an explicit value',()=>{
  const home={id:'uikit-home',pricing:true};
  const list={id:'uikit-collections',pricing:true};
  assert.throws(()=>identify(screen(null,['Cancel','Add a sample card']),home));
  assert.throws(()=>identify(screen(null,['Cancel','New Binder']),home));
  assert.throws(()=>identify(screen(null,['Search Cards','Cancel']),list));
  assert.throws(()=>identify(screen('Settings',['Settings','Show pricing'],'unknown'),home));
  assert.throws(()=>identify(screen('Home',['Overview']),home));
  assert.throws(()=>identify(screen('Home',['‹ Back','Unknown','Add card']),home));
});

test('two tabs, two binders and two pricing settings retain eight distinct picker return paths',()=>{
  const {graph,ui,picture}=fixture();
  const verified=compile(graph,ui,picture);
  verifyArrivals(graph,ui,picture,verified);
  const {evidence,summary}=verified;
  assert.equal(summary.verified,26);
  assert.equal(summary.extra,15);
  assert.equal(summary.changes,81);
  assert.equal(summary.returns,20);
  const pickers=Object.keys(evidence).filter(id=>id.startsWith('uikit-add-to-'));
  assert.equal(pickers.length,8);
  assert.equal(new Set(pickers.map(id=>evidence[id].digest)).size,1);
  const {rows,assets}=gallery(Object.entries(evidence).map(([id,e])=>[id,e.digest]));
  const taps=tapMap(rows,assets,{}, {},verified,{});
  for(const id of pickers){
    const binder=id.replace('add-to-','');
    assert.equal(evidence[id].back,binder);
    assert.deepEqual(taps[id].map(t=>[t.label,t.to]),[['Cancel',binder]]);
    assert.equal(taps[binder].find(t=>t.label==='Add card').to,id);
    assert.equal(taps[binder].find(t=>t.label==='Back').to,evidence[binder].back);
    assert.equal(evidence[id].route.at(-1).pricing,!binder.endsWith('-pricing-off'));
  }
  // Every stored route must reach its own destination by unique, witnessed actions.
  for(const [id,node] of Object.entries(evidence)){
    let at='uikit-home';
    for(const action of node.route){
      const choices=taps[at].filter(t=>t.label===label(action.name));
      assert.equal(choices.length,1);
      at=choices[0].to;
      assert.equal(action.tab,evidence[at].selected);
      assert.equal(action.marker,evidence[at].labels[1]);
    }
    assert.equal(at,id);
  }
});

test('the compiler rejects broken paths, misdirected returns and changed picker screenshots',()=>{
  const {graph,ui,picture}=fixture();
  const find=(g,id)=>Object.values(g.nodes).find(n=>n.id==='uikit-'+id);
  for(const mutate of [
    g=>{find(g,'add-to-first').path[1].from=find(g,'trade').key},
    g=>{find(g,'add-to-first').back='uikit-trade'},
    g=>{g.edges.find(e=>e.action.name==='Cancel').action.x=402},
    g=>{find(g,'add-to-first').pricing=false},
    g=>{find(g,'settings').material=false},
    g=>{find(g,'add-to-trade').digest=hash('changed')},
    g=>{find(g,'trade').keyboard='visible'},
  ]){
    const bad=copy(graph);
    mutate(bad);
    assert.throws(()=>compile(bad,ui,picture));
  }
  find(graph,'search').match.errors=97;
  const {evidence,links}=compile(graph,ui,picture);
  assert(!evidence['uikit-search']);
  assert(!links.some(e=>[e.from,e.to].includes('uikit-search')));
});

test('arrival checks detect swapped identical sheets, conflicting actions and stale prefixes',()=>{
  const {graph,ui,picture}=fixture();
  for(const kind of ['swapped','ambiguous','stale']){
    const g=copy(graph);
    const edge=id=>g.edges.find(e=>g.nodes[e.from].id===id&&e.action.name==='Add card');
    const first=edge('uikit-first'),trade=edge('uikit-trade');
    if(kind==='swapped'){
      [first.to,trade.to]=[trade.to,first.to];
      for(const e of [first,trade])g.nodes[e.to].path=[...g.nodes[e.from].path,e];
    }else if(kind==='ambiguous')g.edges.push({...first,to:trade.to});
    else g.nodes[first.from].match.errors=97;
    if(kind==='stale'){
      const result=compile(g,ui,picture);
      assert(!result.evidence['uikit-add-to-first']);
      verifyArrivals(g,ui,picture,result);
    }else assert.throws(()=>compile(g,ui,picture),assert.AssertionError);
  }
});

test('an asset change invalidates both directions of a tap, even if a nearby control survives',()=>{
  const {graph,ui,picture}=fixture();
  const v=compile(graph,ui,picture);
  const {rows,assets}=gallery(Object.entries(v.evidence).map(([id,e])=>[id,e.digest]));
  assets.find(a=>a.digest===v.evidence['uikit-add-to-first'].digest).digest=hash('stale');
  const taps=tapMap(rows,assets,{}, {},v,{});
  assert(!Object.keys(taps).some(id=>id.startsWith('uikit-add-to-')));
  assert(!Object.values(taps).flat().some(t=>t.label==='Add card'));
  assert(taps['uikit-first'].some(t=>t.label==='Back'));
});

test('recorded text entry requires the empty field, exact input, keyboard and both captures',()=>{
  const from='uikit-search-typing',to='uikit-search-case-space';
  const {rows,assets}=gallery([[from,'a'],[to,'b']]);
  const evidence={[from]:{digest:'a',query:'',keyboard:'abc'},[to]:{digest:'b',query:' ',keyboard:'abc'}};
  const entry={from,to,input:' ',x:219,y:143};
  const points=(before={},after={},edit={})=>tapMap(rows,assets,{}, {},{
    evidence:{[from]:{...evidence[from],...before},[to]:{...evidence[to],...after}},
    fills:[{...entry,...edit},{...entry,...edit}]},{})[from];
  assert.deepEqual(points(),[{to,x:219,y:143,input:' '}]);
  assert.equal(points({query:'s'}),undefined);
  assert.equal(points({digest:'old'}),undefined);
  assert.equal(points({}, {keyboard:null}),undefined);
  assert.equal(points({}, {digest:'new'}),undefined);
  assert.equal(points({}, {}, {input:'twi'}),undefined);
  assert.equal(points({}, {}, {x:402}),undefined);
});

test('multi-input replay requires the complete verified sequence and matching images',()=>{
  const from='uikit-home',to='uikit-tab-drag';
  const visits=[{id:from,digest:'a'},{id:to,digest:'b'}];
  const captures=visits.map(v=>({...v,delta:0,observed:v.digest}));
  const moves=[{from,to,before:'a',after:'b',label:'Drag toward Settings',steps:[
    {kind:'hold',name:'Home',x:80,y:821},{kind:'drag',name:'Settings',x:240,y:821}]}];
  const session={captures,moves,baseline:'base',ok:true};
  const get=s=>movements(s,'base',{visits},id=>visits.find(v=>v.id===id)?.digest);
  assert.deepEqual(get(session),[{...moves[0],x:80,y:821}]);
  for(const mutate of [
    s=>s.ok=false,s=>s.errors=['invalid'],s=>s.baseline='stale',
    s=>s.captures[0].observed='stale',s=>s.captures[1].delta=97,s=>s.captures.reverse(),
    s=>s.moves[0].steps[0].x=410,s=>s.moves[0].steps[1].kind='unknown',
    s=>s.moves[0].from=to,s=>s.moves[0].after='wrong',s=>s.moves[0].steps=[]
  ]){
    const bad=copy(session);
    mutate(bad);
    assert.deepEqual(get(bad),[]);
  }
});

test('a scripted tap and graph edge to the same destination share one point',()=>{
  const {graph,ui,picture}=fixture();
  const v=compile(graph,ui,picture);
  const {rows,assets}=gallery(Object.entries(v.evidence).map(([id,e])=>[id,e.digest]));
  const to='uikit-search';
  const hit=v.links.find(l=>l.from==='uikit-home'&&l.to===to);
  const targets=[];
  targets[10]={name:'Search Cards',x:hit.x+1,y:hit.y,reachable:true};
  const scripted={...ui,targets};
  const get=(g)=>tapMap(rows,assets,{},scripted,g,{})['uikit-home']?.filter(t=>t.to===to)??[];
  assert.equal(get({}).length,1);
  assert.equal(get(v).length,1);
  targets[10].disabled=true;
  assert.equal(get({}).length,0);
  rows.find(r=>r.id===to).build='project';
  assert.equal(get(v).length,0);
});

test('Swift sheets that look alike use the recorded stop, never an ambiguous cross-session guess',()=>{
  const digest=hash('identical sheet');
  function session(owner,picker){
    const action={kind:'tap',x:52,y:72};
    return {ok:true,nodes:{[owner]:{captures:[owner]},sheet:{captures:[picker]}},
      events:[{from:owner,to:'sheet',action,changed:true},{from:'sheet',to:owner,action,changed:true}],
      stops:[{id:owner,state:owner,after:0},{id:picker,state:'sheet',after:1}],
      captures:[{id:owner,hash:hash(owner)},{id:picker,hash:digest}]};
  }
  const a=session('release-binder','release-binder-add-card');
  const b=session('release-empty','release-binder-first-card');
  const c=session('release-third','release-other');
  c.stops.pop();
  c.captures.pop();
  c.nodes.sheet.captures=[];
  const {rows,assets}=gallery([a,b,c].flatMap(s=>s.captures.map(v=>[v.id,v.hash])),'release');
  const trace={release:{sessions:{a,b,c}}};
  const taps=tapMap(rows,assets,trace,{},{},{});
  assert(!taps['release-third']);
  for(const s of [a,b]){
    const [root,sheet]=s.captures.map(v=>v.id);
    assert.deepEqual(taps[sheet].map(t=>t.to),[root]);
    assert.deepEqual(taps[root].map(t=>t.to),[sheet]);
  }
  b.blocked=['request'];
  c.ok=false;
  a.events[0].action={...a.events[0].action,hold:750};
  a.events[1].action={...a.events[1].action,hold:400};
  const held=tapMap(rows,assets,trace,{},{},{});
  assert.deepEqual(held,{'release-binder':[{x:52,y:72,to:'release-binder-add-card',hold:true}]});
});

test('Swift sequences keep intervening inputs and do not invent a tap for pure typing',()=>{
  const ids=['release-home','release-query','release-result'];
  const captures=ids.map(id=>({id,hash:hash(id)}));
  const {rows,assets}=gallery(captures.map(c=>[c.id,c.hash]),'release');
  const run={ok:true,nodes:{a:{captures:[ids[0]]},b:{},c:{captures:[ids[1]]},d:{captures:[ids[2]]}},
    stops:ids.map((id,i)=>({id,state:'acd'[i],after:[0,2,3][i]})),captures,
    events:[{from:'a',to:'b',action:{kind:'scroll',x:100,y:400,dy:250},changed:true},
      {from:'b',to:'c',action:{kind:'tap',x:70,y:230,label:'Search'},changed:true},
      {from:'c',to:'d',action:{kind:'input',value:'Trade'},changed:true}]};
  const get=r=>tapMap(rows,assets,{release:{sessions:{r}}},{},{},{});
  const map=get(run);
  assert.equal(map[ids[0]][0].to,ids[1]);
  assert.deepEqual(map[ids[0]][0].steps.map(s=>s.kind),['scroll','tap']);
  assert.deepEqual(map[ids[1]],[{to:ids[2],listOnly:true,label:'Enter “Trade”',steps:[run.events[2].action]}]);
  for(const mutate of [
    s=>s.events[0].to='d',s=>s.captures[0].hash='stale',s=>s.events[0].action.dy=999999,
    s=>s.events[1].action.x=513,s=>s.events[1].action.kind='invalid',s=>s.blocked=['offline']
  ]){
    const bad=copy(run);
    mutate(bad);
    assert(!get(bad)[ids[0]]);
  }
  run.events[2].action.value='a@b';
  assert(!get(run)[ids[1]]);
});

test('PGMaps requires one visible target, one additional tap and an unchanged playback prefix',()=>{
  const url='?page=parks&focus=1';
  const hit={target:'@show',x:260,y:440,label:'Show'};
  const initial={action:'expand'},tap={action:'tap',target:hit.target};
  const flow={events:[initial,{...tap,x:hit.x,y:hit.y}],captures:[
    {screen:{id:'extra-map',url},eventCount:1,playback:{actions:[initial]},signature:hash('one'),hits:[hit]},
    {screen:{id:'extra-detail',url},eventCount:2,playback:{actions:[initial,tap]},signature:hash('two')},
  ]};
  const {rows,assets}=gallery(flow.captures.map(v=>[v.screen.id,v.signature]),'current');
  const points=flow=>tapMap(rows,assets,{},{},{},{flow});
  assert.deepEqual(points(flow),{'extra-map':[{to:'extra-detail',x:260,y:440,label:'Show'}]});
  for(const mutate of [
    f=>f.captures[0].hits.push({...hit,x:49}),
    f=>{f.captures[1].playback.actions[0].action='center'},
    f=>{f.captures[1].eventCount++},
    f=>{f.captures[1].screen.url+='&chapter=2'},
    f=>{f.events[1].target='@other'},
    f=>{f.events[1].y+=100},
    f=>{f.captures[0].hits[0].bounds=[220,422,320,452];f.events[1].x=204},
    f=>{delete f.events[1].x},
    f=>{f.captures[0].hits[0].y=874},
    f=>{f.captures[1].signature=hash('changed')},
    f=>{f.error='unfinished'},
  ]){
    const bad=copy(flow);
    mutate(bad);
    assert.deepEqual(points(bad),{});
  }
});

test('PGMaps records picker traversal and Escape without a tap on the covered sheet',()=>{
  const url='?page=mode-network&focus=1';
  const view=(key,label,eventCount)=>({
    screen:{id:'extra-'+key,url},choice:{label,items:[{label:'All'}],selected:'All',
      keyboard:true,restored:true,focusedRows:1},
    signature:hash(key),eventCount,playback:{actions:[{action:'tap',target:'@'+key}]},
  });
  const flow={events:[
    {action:'tap',target:'@province'},
    {action:'press',key:'ArrowDown'},
    {action:'press',key:'Home'},{action:'press',key:'ArrowUp'},{action:'press',key:'End'},
    {action:'press',key:'Escape',menu:'Province',option:'All'},
    {action:'tap',target:'@tech',label:'Technology',x:201,y:420},
  ],captures:[view('province','Province',1),view('tech','Technology',7)]};
  const {rows,assets}=gallery(flow.captures.map(v=>[v.screen.id,v.signature]),'current');
  const points=flow=>tapMap(rows,assets,{},{},{},{flow});
  const action=points(flow)['extra-province'][0];
  assert(action.listOnly&&!('x' in action));
  assert.deepEqual(action.steps,[
    {kind:'key',name:'ArrowDown'},{kind:'key',name:'Home'},{kind:'key',name:'ArrowUp'},
    {kind:'key',name:'End'},{kind:'key',name:'Escape'},
    {kind:'tap',name:'Technology',x:201,y:420}
  ]);
  for(const mutate of [
    f=>{f.events[1].key='Backspace'},f=>{f.events[5].menu='Wrong'},
    f=>{f.events[5].key='ArrowUp'},f=>{f.events[6].y=874},
    f=>{f.events[6].target='@other'},f=>{f.captures[0].signature=hash('new')},
    f=>{f.captures[0].choice.restored=false},f=>{f.captures[0].choice.focusedRows=2},
    f=>{f.captures[0].choice.selected='Changed'},
    f=>{f.captures[1].choice.label='Band'},f=>{f.captures[0].eventCount++},
    f=>{f.captures[0].playback.manual='Manual'},f=>{f.captures[1].screen.url+='&reset=1'},
  ]){
    const bad=copy(flow);
    mutate(bad);
    assert.deepEqual(points(bad),{});
  }
});

test('PGMaps validates taps, typed form values, blur and scroll as one transition',()=>{
  const url='?page=site&focus=1';
  const hit={target:'@crossing',label:'Crossing',x:108,y:72,bounds:[80,50,136,94]};
  const initial={action:'expand'},tap={action:'tap',target:hit.target};
  const commands=[initial,tap,{action:'fill',target:'@answer-id',value:'GC-4'},
    {action:'blur',target:'@answer-id'},{action:'center',target:'@answer-width'}];
  const flow={events:[initial,{...tap,x:110,y:74},{action:'fill',id:'answer-id',label:'ID'}],captures:[
    {screen:{id:'extra-start',url},eventCount:1,signature:hash('a'),hits:[hit],playback:{actions:[initial]}},
    {screen:{id:'extra-end',url},eventCount:3,signature:hash('b'),playback:{actions:commands}},
  ]};
  const {rows,assets}=gallery(flow.captures.map(v=>[v.screen.id,v.signature]),'current');
  const points=flow=>tapMap(rows,assets,{},{},{},{flow});
  const link=points(flow)['extra-start'][0];
  assert.equal(link.x,hit.x);
  assert.deepEqual(link.steps,[
    {kind:'tap',name:'Crossing',x:110,y:74},{kind:'input',value:'GC-4',name:'ID'},
    {kind:'blur'},{kind:'center',name:'width'}]);
  for(const mutate of [
    f=>{f.events[1].x=10},f=>{f.events[2].id='answer-name'},
    f=>{f.captures[1].playback.actions[2].value='private@example.org'},
    f=>{f.captures[1].playback.actions[3].target='@answer-name'},
    f=>{f.captures[1].playback.actions[4].target='#iframe'},
    f=>{f.captures[1].eventCount--},f=>{f.captures[1].signature=hash('old')},
  ]){
    const bad=copy(flow);
    mutate(bad);
    assert.deepEqual(points(bad),{});
  }
});

if(process.env.WALK_OUT){
  const {existsSync,readFileSync}=require('node:fs');
  const {join}=require('node:path');
  const dir=join(process.env.WALK_OUT,'uikit-navigation');
  const file=join(dir,'graph.json');
  if(existsSync(file))test('saved graph matches its baseline, all arrivals and all image digests',t=>{
    const graph=JSON.parse(readFileSync(file));
    const base=readFileSync(join(process.env.WALK_OUT,'uikit/checks.json'));
    assert.equal(hash(base),graph.baseline);
    const ui=JSON.parse(base);
    const picture=id=>readFileSync(join(dir,id+'.png'));
    const result=compile(graph,ui,picture);
    verifyArrivals(graph,ui,picture,result);
    t.diagnostic(JSON.stringify(result.summary));
  });
}
