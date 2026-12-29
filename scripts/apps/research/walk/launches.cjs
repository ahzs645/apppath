// Only the checked, local sessions in this review can be opened automatically.
// The page accepts a screen identifier. All selectors, paths, gestures and
// example values are fixed at packaging time, never supplied in a URL.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const directory=process.env.WALK_OUT||'dist/new/walk';
const read=(file,fallback={})=>{
 const p=path.join(directory,file+'.json');
 return fs.existsSync(p)?JSON.parse(fs.readFileSync(p,'utf8')):fallback;
};
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0,24);
const home=new Set(['uikit-home','release-dashboard','project-dashboard']);
const release=new Set(['release-collections','release-wishlists','release-binder','release-sets']);
const gesture=new Set(['uikit-tab-drag','uikit-keyboard-accents']);
const movement=new Set(['tap','fill','wait','press','expand','center','point','pan','blur']);

function pgActions(id,item,capture){
 if(item.manual || !item.marker || !item.actions?.length)return;
 assert.match(id,/^extra-[A-Za-z0-9-]+$/);
 assert.match(item.url,/^\?page=([A-Za-z0-9-]+)(?:&chapter=[1-9][0-9]*)?&focus=1$/);
 assert(item.actions.length<=30,id+' unexpected path length');
 assert(typeof item.marker==='string'&&item.marker.trim()&&item.marker.length<320,id+' invalid final marker');
 const params=new URLSearchParams(item.url);
 const page=params.get('page');
 for(const a of item.actions){
   assert(movement.has(a.action),id+' unsupported '+a.action);
   if(a.target!==undefined)assert(typeof a.target==='string'&&a.target.trim()&&a.target.length<320,id);
   if(['tap','center','fill','press','blur'].includes(a.action))assert(a.target,id+' missing control');
   if(['point','pan'].includes(a.action))assert(Number.isFinite(a.x)&&Number.isFinite(a.y),id+' missing coordinates');
   if(a.action==='pan')assert(Number.isFinite(a.toX)&&Number.isFinite(a.toY),id+' missing destination');
   if(a.action==='fill')assert(typeof a.value==='string'&&a.value.length<=256,id);
   if(a.action==='press')assert(['Home','End','Enter','Escape','Tab','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(a.value),id+' unknown key');
   for(const p of ['x','y','toX','toY'])if(p in a){
     assert(Number.isFinite(a[p])&&a[p]>=0&&a[p]<=('xX'.includes(p.at(-1))?402:874),id+' invalid point');
   }
 }
 // A route and its final control alone cannot distinguish a toggle, a sort
 // direction or the two sides of a comparison. Require recorded evidence.
 const expect={};
 if(capture?.active)expect.active=capture.active;
 if(capture?.values&&Object.keys(capture.values).length)expect.values=capture.values;
 if(capture?.visibleWidgets)expect.visibleWidgets=capture.visibleWidgets;
 return {page,...(params.has('chapter')?{chapter:params.get('chapter')}:{}),marker:item.marker,actions:item.actions,
   ...(Object.keys(expect).length?{expect}:{})};
}
function launches({probe=process.env.WALK_VERIFY_ALL==='1',isolated=process.env.APPPATH_SWIFT_ISOLATED==='1',
                   expanded=process.env.APPPATH_SWIFT_EXPANDED==='1'}={}){
 const pg=read('pgmaps/playback'),swift=read('swift-routes'),verified=read('ready');
 const captures=new Map(Object.values(read('pgmaps/walk')).flatMap(flow=>
    flow.captures.map(c=>[c.screen.id,c])));
 const automatic={},map={},uikit={},canvas={release:{},project:{}},known=[];
 for(const group of ['uikit','pgmaps','tcger']){
   for(const {id,url,build,title} of read(group+'/screens',[])){
     assert.match(id,/^(uikit|project|release|extra)-[A-Za-z0-9-]+$/);
     const base=home.has(id),native=release.has(id);
     const payload=base?'home':native?'tcger-'+id.slice(8):
       group==='uikit'?(gesture.has(id)?null:'uikit'):
       group==='pgmaps'?(pg[id]&&url===pg[id].url&&pgActions(id,pg[id],captures.get(id))):
       swift[build]?.[id];
     if(!payload)continue;
     const token=digest({id,build,url,payload});
     const active=probe||base||native||verified[id]===token;
     const target=base?url:url+'&jump='+id;
     known.push({id,build,title,url:target,active,token});
     if(!active)continue;
     automatic[id]=target;
     if(!base&&!native){
       if(group==='pgmaps')map[id]=payload;
       if(group==='tcger')canvas[build][id]=payload;
     }
   }
 }
 // A changed path for a tab or a sheet needs a new direct launch check.
 const graph=read('uikit-navigation/verified');
 for(const {id,title,url,build} of graph.screens||[]){
   const item=graph.evidence[id];
   assert.match(id,/^uikit-[a-z-]+$/);
   assert(build==='uikit'&&url==='?tcger=uikit&focus=1'&&item.route.length>0&&item.route.length<=8);
   assert(!known.some(row=>row.id===id));
   const token=digest({id,build,url,route:item.route,back:item.back,labels:item.labels});
   const active=probe||verified[id]===token;
   const target=url+'&jump='+id;
   known.push({id,title,build,url:target,active,token});
   if(!active)continue;
   automatic[id]=target;
   uikit[id]=item.route;
 }
 // Only replay the verified sample-binder query for the specified screen.
 const search=read('uikit-search/verified');
 for(const {id,title,url,build} of search.screens||[]){
   const {query,labels,digest:picture}=search.evidence[id];
   assert.match(query,/^(?:[a-z]{1,2}| )$/);
   assert.equal(id,'uikit-search-case-'+(query===' '?'space':query));
   assert(build==='uikit'&&url==='?tcger=uikit&focus=1'&&!known.some(row=>row.id===id));
   const token=digest({id,build,url,query,labels,picture});
   const active=probe||verified[id]===token;
   const target=url+'&jump='+id;
   known.push({id,title,build,url:target,active,token});
   if(!active)continue;
   automatic[id]=target;
   uikit[id]={query};
 }
 // Source-declared examples run on the real Swift target in isolation.
 // They are separate from screens reached by navigation. Only freshly
 // checked examples are listed in the regular gallery.
 // Only accept the one- and two-card choices exercised in a fresh sample.
 // The URL can select an approved ID, never a series of arbitrary edits.
 const picks=read('uikit-picks/verified');
 for(const {id,title,url,build} of picks.screens||[]){
   const {picks:indices,labels,digest:picture,rows}=picks.evidence[id];
   assert(Array.isArray(indices)&&[1,2].includes(indices.length));
   assert(indices.every(i=>Number.isInteger(i)&&i>=1&&i<=8));
   assert.equal(id,'uikit-pick-'+indices.join('-'));
   assert(build==='uikit'&&url==='?tcger=uikit&focus=1'&&!known.some(row=>row.id===id));
   const token=digest({id,build,url,indices,labels,picture,rows,source:picks.sourceSHA256});
   const active=probe||verified[id]===token;
   const target=url+'&jump='+id;
   known.push({id,title,build,url:target,active,token});
   if(!active)continue;
   automatic[id]=target;
   uikit[id]={picks:indices};
 }
 const examples={project:{},release:{}};
 const manifests=['swift-previews'];
 if(probe&&isolated)manifests.push(expanded?'expanded-preview':'extra-previews');
 for(const manifest of manifests)for(const [build,bundle] of Object.entries(read(manifest+'/summary').builds||{})){
   assert(Object.hasOwn(examples,build));
   for(const example of bundle.previews){
     assert.match(example.id,/^[a-z][a-z0-9-]+$/);
     const id=build+'-example-'+example.id;
     if(manifest!=='swift-previews'){
       assert.equal(example.captureOnly,true);
       assert.match(example.id,/^isolated-/);
       assert(example.markers?.length);
     }
     const url='?tcger='+build+'&focus=1&jump='+id;
     const token=digest({id,build,url,source:bundle.sha256,expression:example.expression.sha256});
     const active=probe||verified[id]===token;
     known.push({id,build,url,title:example.title,token,active,example});
     if(!active)continue;
     examples[build][id]=example.id;
     automatic[id]=url;
   }
 }
 return {automatic,map,uikit,canvas,examples,known};
}
module.exports={launches,read,directory,digest,pgActions};
if(require.main===module){
 const {known}=launches();
 for(const k of ['current','uikit','release','project']){
  const rows=known.filter(r=>r.build===k);
  console.log(k,rows.filter(r=>r.active).length,'enabled of',rows.length,'candidates');
 }
}
