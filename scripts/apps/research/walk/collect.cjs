// Index by a stable screen identity, including app revision and the destination
// inside a story. A project, its full map and each of its chapters are separate.
// Identical PNGs share storage but retain distinct, addressable paths.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {currentMatchCapture}=require('./scan-match.cjs');
const catalogue=require('../../pgmaps/catalogue.json');
const groups=require('../../pgmaps/pages.json');
const projects=require('../../pgmaps/projects.json');
const inventory=require('../../pgmaps/inventory.cjs');
const listings=require('../compare/store.json');
const read=(...args)=>JSON.parse(fs.readFileSync(path.join(...args),'utf8'));
const walk=process.env.WALK_OUT||'dist/new/walk';
const root=process.env.REFERENCE_OUT||'dist/new/reference';
const store=process.env.WALK_STORE||'dist/new/store/verified/chromium';

function collect({draft=false,pack=false}={}){
  const rows=[],ids=new Set(),assets=[],hashes=new Map(),chapterLinks=[];
  const {automatic,known}=require('./launches.cjs').launches();
  const add=(metadata,folder,file,logical=[402,874])=>{
    const {id,app,title,group,steps,build,url}=metadata;
    assert(/^[A-Za-z][A-Za-z0-9_-]+$/.test(id) && !ids.has(id),'Unexpected or duplicate id '+id);
    assert(['PGMaps','TCGer','Samples'].includes(app));
    assert([build,title,group,...steps].every(t=>typeof t==='string'&& t.trim()),id+' missing labels');
    assert(/^\?[a-zA-Z0-9._%=&-]+$/.test(url),id+' local link required');
    assert(!file.includes('..')&&/^[\w.-]+\.png$/.test(file),'Invalid capture '+file);
    const image=path.join(folder,file);
    const data=fs.readFileSync(image);
    assert.equal(data.toString('ascii',1,4),'PNG',image);
    const width=data.readUInt32BE(16),height=data.readUInt32BE(20);
    assert(width>=300&&width<=1440&&height>=620&&height<=3160,image);
    if(logical)assert(Math.abs(width/height-logical[0]/logical[1])<.001,image+' has an unexpected aspect ratio');
    const digest=createHash('sha256').update(data).digest('hex');
    const twin=hashes.get(digest);
    if(!twin){
      // A runner can atomically replace a capture as the gallery builds.
      // Reuse the inspected bytes when writing the file and its range index.
      assets.push({id,image,size:data.length,digest,...(pack?{data}:{})});
      hashes.set(digest,id);
    }
    const [w,h]=logical||[width,height];
    ids.add(id);
    rows.push({...metadata,asset:twin||id,width:w,height:h,pixels:[width,height]});
  };
  const pg=(key,extra='')=>'?page='+key+extra+'&focus=1';
  const appDefaults={app:'PGMaps',build:'current',direct:true};
  const routeFile=path.join(root,'pgmaps-audit.json');
  const audits=read(routeFile);
  if(!draft)assert.equal(Object.keys(audits).length,inventory.entries);
  const chapters=path.join(root,'chapters'),stories=path.join(root,'stories');
  const reader=read(root,'reader/audit.json');
  const chaptersByBook=new Map();
  const contentsFile=path.join(walk,'contents','results.json');
  const checkedMenus=fs.existsSync(contentsFile)?read(contentsFile).visits:{};
  const extras=build=>{
    const index=path.join(walk,build,'screens.json');
    if(draft&&!fs.existsSync(index))return;
    const screens=read(index);
    if(!draft)assert(screens.length,build+' has no verified screens');
    for(const {image,...s} of screens){
      assert.equal(s.app,['pgmaps','controls'].includes(build)?'PGMaps':'TCGer');
      const dir=path.join(walk,build);
      const link=automatic[s.id];
      add({kind:'Interaction',...s,url:link||s.url,direct:!!link},dir,image,s.build==='release'?[440,956]:[402,874]);
    }
  };
  const listing=app=>{
    for(const record of listings.filter(r=>r.name.startsWith(app))){
      for(const view of record.views){
        const {key,title,help}=view;
        const data=read(store,key+'.json');
        assert.equal(data.font,'sf-pro',key+' missing SF Pro');
        add({id:'store-'+key,app,build:'release',group:'App Store comparison',kind:'Release',
          title,note:help,steps:[],direct:true,url:'?scene=store&view='+key+'&focus=1'},
          store,key+'-live.png',[440,956]);
      }
    }
  };
  function route([id,title,detail,via],group,kind){
    const screen=audits[id];
    const target=via||id;
    if(!draft){
      assert(screen && screen.face==='sf-pro' && !screen.loading && !screen.review,id);
      assert(!screen.fallback?.length && !screen.sheet?.overflow && !screen.sheet?.offscreen,id);
      assert(screen.maps.every(map=>map.ready),id+' map still loading');
    }
    const area=kind==='Project'?detail:'';
    const note=kind==='Screen'?detail:'';
    const item={...appDefaults,id,title,group,kind,url:pg(id),steps:[],note,area};
    if(screen){
      item.control=screen.control;
      if(screen.sheet?.title)item.heading=screen.sheet.title;
      if(screen.detent)item.detent=screen.detent;
    }
    if(target!==id)item.via=target;
    add(item,path.join(root,'verified'),id+'.png');
    if(group!=='Map stories')return;
    const full=read(stories,id+'.json');
    assert(full.returned && !full.loading,id);
    const flat=full.controls==='projection';
    const common={...appDefaults,group,parent:id,subtitle:title,area,steps:[]};
    const key=flat?'flat':'map';
    add({...common,id:id+'--'+key,title:full.label||(flat?'Flat map':'Full map'),
      kind:'Map',url:pg(id,'&map='+key)},stories,id+'.png');
    if(flat)return;
    const recorded=path.join(root,'chapter-links',id);
    const dir=fs.existsSync(path.join(recorded,'summary.json'))?recorded:path.join(chapters,id);
    const story=read(dir,'summary.json');
    assert(story.id===id&&story.returned&&story.count===story.chapters.length&&story.count>0,id);
    chaptersByBook.set(id,story.count);
    const {menus,links}=require('./chapter-map.cjs').chapterMap(story);
    chapterLinks.push(...links);
    for(const [i,ch] of story.chapters.entries()){
      assert(ch.visible&&!ch.loading&&!ch.review&&!ch.fallback?.length&&ch.maps.every(m=>m.ready),id+' '+ch.key);
      assert.equal(ch.key,'chapter-'+(i+1));
      add({...common,id:id+'--'+ch.key,title:ch.label,heading:ch.heading,kind:'Chapter',
        chapter:i+1,chapterCount:story.count,url:pg(id,'&chapter='+(i+1))},dir,ch.key+'.png');
      if(story.trace)assert.equal(hashes.get(story.trace.images[ch.key]),rows.at(-1).asset);
      if(id===reader.book&&i===3){
        add({...common,id:id+'--comparison',title:'Historical comparison',group:'Map stories',
          steps:['Drag the divider in the map to compare dates.'],kind:'Interaction',direct:false,
          url:pg(id,'&chapter=4')},path.join(root,'reader'),'divider.png');
      }
    }
    for(const {chapter,key} of menus){
      const name=id+'--'+key,plain=pg(id,'&chapter='+chapter),url=pg(id,'&chapter='+chapter+'&contents=1');
      const proof=checkedMenus[name];
      const direct=process.env.WALK_VERIFY_ALL==='1'||!!(proof?.passed&&proof.closed&&
        proof.menu===chapter&&proof.book===story.chapters[chapter-1].label&&proof.url===url);
      add({...common,id:name,title:'Chapters and sharing · '+chapter,
        heading:story.chapters[chapter-1].label,kind:'Interaction',contents:chapter,direct,
        steps:['Open chapter '+chapter,'Tap the story title in the toolbar'],
        url:direct?url:plain},dir,key+'.png',[402,874]);
      assert.equal(hashes.get(story.trace.images[key]),rows.at(-1).asset);
    }
  }
  for(const [name,items] of Object.entries(groups))for(const entry of items)route(entry,name,'Screen');
  extras('pgmaps');
  if(fs.existsSync(path.join(walk,'controls','screens.json')))extras('controls');
  // Gesture checks require real pointer input and are intentionally kept
  // separate from direct starts and the measured single-tap links.
  const gestures=path.join(walk,'gestures');
  const gesturePaths=[];
  if(fs.existsSync(path.join(gestures,'checks.json'))){
    const starts={flight:'project-flight-paths',cards:'maps',scale:'explore',frame:'data',trails:'store-loop'};
    for(const [name,session] of Object.entries(read(gestures,'checks.json'))){
      if(!session.passed||session.errors?.length)continue;
      assert.equal(session.page,starts[name]);
      assert(session.fonts.some(f=>/^SF Pro/.test(f)));
      const pathIds=[];
      for(const {image,sha,...item} of session.captures){
        assert(/^gesture-[a-z0-9-]+$/.test(item.id)&&item.steps.length>0);
        assert.equal(image,item.id+'-'+sha.slice(0,12)+'.png');
        const sample=name==='trails';
        add({...item,...appDefaults,group:sample?'Sample trails':'Touch gestures',kind:'Interaction',
          ...(sample?{build:'release',url:'?scene=store&view=loop&focus=1'}:{url:pg(session.page)}),
          direct:false},gestures,image,sample?[440,956]:[402,874]);
        assert.equal(hashes.get(sha),rows.at(-1).asset,'Changed gesture capture '+item.id);
        pathIds.push(item.id);
      }
      gesturePaths.push(pathIds);
    }
  }
  listing('PGMaps');
  for(const entry of catalogue)route(entry,'Map catalogue','Map');
  for(const [name,items] of Object.entries(projects))for(const entry of items)route(entry,name,'Project');
  assert.equal(chaptersByBook.size,projects['Map stories'].length-1);
  extras('uikit');
  for(const source of ['uikit-navigation','uikit-search','uikit-picks']){
    const navigation=path.join(walk,source);
    if(!fs.existsSync(path.join(navigation,'verified.json')))continue;
    const graph=read(navigation,'verified.json');
    for(const {image,...entry} of graph.screens){
      const link=automatic[entry.id];
      add({kind:'Interaction',...entry,url:link||entry.url,direct:!!link},navigation,image);
      const digest=graph.evidence[entry.id].digest;
      assert.equal(hashes.get(digest),rows.at(-1).asset,'Verify current captures for '+source);
    }
  }
  listing('TCGer');
  extras('tcger');
  const checked=path.join(walk,'examples','results.json');
  if(fs.existsSync(checked)){
    const valid=new Set(read(checked).items.filter(row=>row.passed).map(row=>row.token));
    for(const {id,build,url,token,active,example} of known){
      if(!active||!example||!valid.has(token))continue;
      const {title,file,declaration}=example;
      add({id,app:'TCGer',build,kind:'Example',direct:true,group:'Swift previews',title,
        subtitle:file.split('/').pop()+' · line '+declaration.line,
        note:'This component opens on its own with local sample data. It is separate from the navigation walkthrough.',
        steps:[],url},path.dirname(checked),id+'.png',build==='release'?[440,956]:[402,874]);
    }
  }
  // These read-only host builds construct views in isolation. Even a good
  // screenshot supplies no navigation route or live app shortcut.
  for(const expanded of [true,false]){
  const isolated=path.join(walk,expanded?'expanded-preview':'','isolated','results.json');
  if(fs.existsSync(isolated)){
    const valid=new Set(read(isolated).items.filter(r=>r.passed&&!r.icons?.length&&
      currentMatchCapture(r,path.dirname(isolated))).map(r=>r.token));
    const probes=require('./launches.cjs').launches({probe:true,isolated:true,expanded});
    // A new host changes every token. Keep the previous set available
    // until all captures in the new build have been checked together.
    const cases=probes.known.filter(r=>r.example?.captureOnly);
    if(expanded&&(!cases.length||cases.some(r=>!valid.has(r.token)||
      !fs.existsSync(path.join(path.dirname(isolated),r.id+'.png')))))continue;
    for(const {id,build,example,token} of probes.known){
      if(!example?.captureOnly||!valid.has(token))continue;
      const {title,file,declaration,component}=example;
      add({id,app:'TCGer',build,kind:'Isolated',direct:false,captureOnly:true,
        group:'Isolated views',title,component,subtitle:file.split('/').pop()+' · line '+declaration.line,
        note:'This view was opened separately with local data and its controls disabled. The app may require a device, a server or a different launch state to reach it.',
        steps:[],url:'?tcger='+build+'&focus=1'},path.dirname(isolated),id+'.png',build==='release'?[440,956]:[402,874]);
    }
    break;
  }
  }
  // Keep the order observed within a single successful walk, including
  // repeated visits to a tab. Never infer an edge from a shared title.
  const registry=new Map(rows.map(r=>[r.id,r]));
  let paths=0;
  const pathOf=ids=>{
    const route=ids.map(id=>registry.get(id));
    if(route.length<2||route.some(r=>!r))return;
    const first=route[0];
    assert.equal(new Set(ids).size,ids.length);
    for(const [i,row] of route.entries()){
      assert(row.app===first.app&&row.build===first.build&&!row.path,row.id);
      row.path={first:first.id,order:i+1,count:ids.length};
    }
    paths++;
  };
  const sessions=name=>fs.existsSync(path.join(walk,name+'.json'))?read(walk,name+'.json'):{};
  for(const flow of Object.values(sessions('pgmaps/walk')))
    pathOf(flow.captures.map(c=>c.screen.id));
  for(const group of gesturePaths)pathOf(group);
  for(const group of Object.values(sessions('tcger/checks')))
    for(const run of Object.values(group.sessions))
      if(run.ok&&!run.blocked?.length&&!run.errors?.length&&!run.pageErrors?.length)
        pathOf(run.captures.map(c=>c.id));
  // The UIKitWeb runner visits these cases in order in one sample session.
  // Keep the shorter exercises separately playable from the search results.
  const visits=sessions('uikit/checks').visits||[];
  const starts=['uikit-home','uikit-search','uikit-first','uikit-tab-drag','uikit-collections'];
  let sequence=[];
  for(const {id} of visits){
    if(starts.includes(id)){pathOf(sequence);sequence=[]}
    sequence.push(id);
  }
  pathOf(sequence);
  for(const id of ['groceries','chats']){
    const title=id==='chats'?'Chats':'Groceries';
    add({id:'sample-'+id,app:'Samples',build:'reference',kind:'Sample',group:'Reference comparison',
      title,steps:[],direct:true,url:'?scene='+id+'&focus=1'},path.join(root,'compare'),id+'-live.png');
  }
  const counts=key=>Object.fromEntries([...new Set(rows.map(r=>r[key]))].map(v=>[v,rows.filter(r=>r[key]===v).length]));
  const stats={screens:rows.length,images:assets.length,paths,byApp:counts('app'),byKind:counts('kind'),
    byBuild:counts('build'),direct:rows.filter(r=>r.direct).length,books:chaptersByBook.size,pgRoutes:inventory.entries};
  return {rows,assets,stats,chapterLinks};
}
module.exports={collect};
if(require.main===module){
  const {rows,stats}=collect({draft:process.argv.includes('--draft')});
  const result={stats,rows};
  if(process.argv.includes('--json'))console.log(JSON.stringify(result));
  else console.log(stats);
}
