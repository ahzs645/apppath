// Read only the index of a finished private gallery. Nothing executes
// from the HTML. No capture bytes, host paths or live services are needed.
const {openSync,readSync,closeSync,fstatSync,existsSync}=require('node:fs');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {tapPlan,tapTour,routeTree}=require('./tap-plan.cjs');

function readIndex(file,{verify=false}={}){
  const fd=openSync(file,'r');
  try{
    const header=Buffer.alloc(256*1024);
    const n=readSync(fd,header,0,header.length,0);
    const end=header.subarray(0,n).indexOf(10);
    const first=header.toString('utf8',0,Math.max(0,end));
    const tag='<!-- AppPath views 1 ';
    assert(end>0&&first.startsWith(tag)&&first.endsWith(' -->'),'Expected an AppPath screen archive');
    const [length,total,offsets]=JSON.parse(first.slice(tag.length,-4));
    assert(Number.isInteger(length)&&length>0&&length<8*1024*1024,'Invalid index size');
    const bytes=Buffer.alloc(length);
    for(let start=0;start<length;){
      const count=readSync(fd,bytes,start,length-start,end+1+start);
      assert(count>0,'Incomplete screen archive');
      start+=count;
    }
    const index=bytes.toString('utf8');
    const name='<script id="manifest" type="application/json">';
    const at=index.indexOf(name),until=index.indexOf('</script>',at);
    assert(at>=0&&until>at,'Missing manifest');
    const data=JSON.parse(index.slice(at+name.length,until));
    if(verify)checkImages(fd,end+1+length,total,offsets,data);
    return data;
  }finally{closeSync(fd)}
}

// Check each distinct embedded image once and each row's reference. This
// works offline and keeps only one PNG and the short index in memory.
function checkImages(fd,base,total,offsets,{rows,imageHashes}){
  assert(imageHashes,'Rebuild the gallery with image digests before using --verify');
  assert(Number.isSafeInteger(total)&&total>0&&base+total<fstatSync(fd).size,'Incomplete gallery');
  const assets=new Map();
  for(const {id,asset,pixels} of rows){
    assert(Object.hasOwn(offsets,asset)&&Object.hasOwn(imageHashes,asset),'Missing image '+id);
    if(assets.has(asset))assert.deepEqual(assets.get(asset),pixels,'Alias has different dimensions '+id);
    else assets.set(asset,pixels);
  }
  assert.equal(Object.keys(offsets).length,assets.size,'Unexpected image in the archive');
  assert.equal(Object.keys(imageHashes).length,assets.size,'Unexpected image hash');
  let position=0;
  const end='</script>\n';
  for(const [key,pixels] of assets){
    assert.match(key,/^[a-zA-Z][a-zA-Z0-9_-]*$/);
    const tag='<script type="application/octet-stream" id="capture-'+key+'">';
    const [offset,length]=offsets[key];
    assert(offset===position+tag.length&&Number.isSafeInteger(length)&&length>0&&
      length%4===0&&length<12582912&&offset+length+end.length<=total,'Invalid range '+key);
    const bytes=Buffer.alloc(tag.length+length+end.length);
    for(let i=0;i<bytes.length;){
      const n=readSync(fd,bytes,i,bytes.length-i,base+position+i);
      assert(n>0,'Incomplete image '+key);
      i+=n;
    }
    assert(bytes.toString('utf8',0,tag.length)===tag&&bytes.toString('utf8',bytes.length-end.length)===end,
      'Wrong image boundary '+key);
    const encoded=bytes.toString('latin1',tag.length,tag.length+length);
    const png=Buffer.from(encoded,'base64');
    assert.equal(png.toString('base64')===encoded,true,'Invalid base64 '+key);
    assert.equal(createHash('sha256').update(png).digest('hex'),imageHashes[key],'Changed image '+key);
    assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a','Invalid PNG '+key);
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],pixels,'Wrong image dimensions '+key);
    position+=bytes.length;
  }
  assert.equal(position,total,'Unexpected trailing image data');
}

// Capture iteration is separate from action traversal. Unlinked destinations,
// isolated studies and multiple paths to one image belong in the inventory.
function* views({rows,imageHashes={}},{app,build,live=false,unique=false,after}={}){
  const scope=app?rows.filter(r=>r.app.toLowerCase()===app.toLowerCase()):rows;
  if(app)assert(scope.length,'Unknown app '+app);
  if(build)assert(scope.some(r=>r.build===build),'Unknown build '+build);
  const selected=scope.filter(r=>(!build||r.build===build)&&(!live||r.direct&&!r.captureOnly));
  const groups=new Map();
  for(const row of selected){
    const key=unique?row.asset:row.id;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(row);
  }
  let skipping=after!==undefined;
  for(const group of groups.values()){
    const [r]=group;
    if(skipping){
      if(group.some(v=>v.id===after))skipping=false;
      continue;
    }
    yield {id:r.id,app:r.app,build:r.build,kind:r.kind,title:r.title,group:r.group,
      access:r.captureOnly?'capture':r.direct?'direct':'steps',steps:r.steps,
      capture:'AppPath-Views.html#'+r.id,
      ...(r.direct&&!r.captureOnly?{live:'AppPath-Views.html#live='+r.id}:{}),
      pixels:r.pixels,sha256:imageHashes[r.asset],
      ...(unique?{aliases:group.slice(1).map(v=>v.id)}:{})};
  }
  assert(!skipping,'Unknown resume point in the selection '+after);
}

function coverage({rows,taps,destinations=[]},from,to){
  const index=new Map(rows.map(r=>[r.id,r]));
  assert.equal(index.size,rows.length,'Duplicate screen IDs');
  const builds=new Map(),linked=new Set();
  for(const row of rows){
    const key=row.app+' / '+row.build;
    if(!builds.has(key))builds.set(key,[]);
    builds.get(key).push(row);
  }
  // Never infer an edge from a title, shared screenshot or jump URL.
  const entries=Object.create(null);
  for(const [id,actions] of Object.entries(taps)){
    const row=index.get(id);
    assert(row&&Array.isArray(actions),'Unknown action origin');
    for(const a of actions){
      const target=index.get(a.to);
      assert(target&&target.app===row.app&&target.build===row.build,'Invalid cross-build action');
      if(a.listOnly)assert(['key','input'].includes(a.steps?.[0]?.kind)&&!('x' in a||'y' in a),
        'Only a keyboard operation can omit the marker');
      else assert(Number.isFinite(a.x)&&a.x>=0&&a.x<row.width&&
             Number.isFinite(a.y)&&a.y>=0&&a.y<row.height,'Action outside phone');
      assert(!row.captureOnly&&!target.captureOnly,'Isolated example in action graph');
      if('input' in a)assert(typeof a.input==='string'&&a.input.length&&a.input.length<=48&&!a.hold,
        'Invalid text entry');
      linked.add(id);
      linked.add(a.to);
    }
    entries[id]=actions;
  }
  const summaries=[];
  for(const [name,items] of builds){
    const actions=items.flatMap(r=>entries[r.id]||[]);
    summaries.push({name,entries:items.length,images:new Set(items.map(r=>r.asset)).size,
      direct:items.filter(r=>r.direct).length,manual:items.filter(r=>!r.direct&&!r.captureOnly).length,
      isolated:items.filter(r=>r.captureOnly).length,linked:items.filter(r=>linked.has(r.id)).length,
      taps:actions.filter(a=>!a.hold&&!a.input&&!a.steps).length,holds:actions.filter(a=>a.hold).length,
      textEntries:actions.filter(a=>a.input||a.steps?.length===1&&a.listOnly).length,
      gestures:actions.filter(a=>a.steps?.length===1&&!a.listOnly).length,
      sequences:actions.filter(a=>a.steps?.length>1).length});
  }
  const source=[];
  for(const key of new Set(destinations.map(row=>row.build))){
    const all=destinations.filter(r=>r.build===key);
    const missing=all.filter(r=>!r.captures.length);
    const study=missing.filter(r=>r.study);
    source.push({build:key,candidates:all.length,observed:all.length-missing.length,
      isolatedOnly:study.length,unmatched:missing.length-study.length});
  }
  const report={summaries,source};
  if(!from){
    assert(!to,'Provide --from with --to');
    return report;
  }
  const root=index.get(from);
  assert(root,'Unknown starting screen');
  const ids=rows.filter(r=>root.app===r.app&&root.build===r.build).map(r=>r.id);
  const step=s=>s.restart?{from:s.from,to:s.to,action:'viewer restart'}:{
    from:s.from,to:s.to,action:s.action.steps?(s.action.steps.length===1?s.action.steps[0].kind:'sequence'):
      s.action.input?'type':s.action.hold?'hold':'tap',number:s.number,
    ...(s.action.steps?{steps:s.action.steps}:{}),
    ...(s.action.input?{value:s.action.input}:{}),
    ...(s.action.listOnly?{}:{x:s.action.x,y:s.action.y}),...(s.action.label?{label:s.action.label}:{})};
  if(to){
    assert(index.has(to),'Unknown destination');
    const route=routeTree(entries,from)(to);
    return {...report,from,to,route:route?route.steps.map(step):null};
  }
  const plan=tapPlan(entries,from);
  const tour=tapTour(entries,from,ids);
  return {...report,from,reachable:plan.ids,actions:tour.total,
    restarts:tour.steps.length-tour.total,tour:tour.steps.map(step),
    outsideTour:ids.filter(id=>!linked.has(id))};
}

module.exports={coverage,readIndex,views};
if(require.main===module){
  const {values}=require('node:util').parseArgs({options:{
    file:{type:'string',default:process.env.WALK_FILE||(existsSync('AppPath-Views.html')?'AppPath-Views.html':'dist/AppPath-Views.html')},
    app:{type:'string'},
    from:{type:'string'},to:{type:'string'},json:{type:'boolean'},verify:{type:'boolean'},
    views:{type:'boolean'},build:{type:'string'},live:{type:'boolean'},unique:{type:'boolean'},after:{type:'string'}
  }});
  const data=readIndex(values.file,values);
  if(values.views){
    assert(!values.from&&!values.to,'Use --from and --to for action paths, or --views for the inventory');
    const list=views(data,values);
    if(values.json)console.log(JSON.stringify([...list],null,2));
    else for(const row of list)console.log(JSON.stringify(row));
    return;
  }
  assert(!values.live&&!values.unique&&!values.after&&!values.build&&!values.app,'Select --views to filter the inventory');
  const result=coverage(data,values.from,values.to);
  if(values.json)console.log(JSON.stringify(result,null,2));
  else if(result.to){
    if(result.route===null)console.log('No recorded action path. Check the manual steps in the browser.');
    else if(!result.route.length)console.log('Already on this screen.');
    else console.table(result.route);
  }else{
    console.table(result.summaries);
    console.table(result.source);
    if(result.from){
      console.log(result.reachable.length,'visible from this start,',result.actions,'recorded actions,',
        result.restarts,'viewer restarts for the full tour. Add --json to print every step.');
    }
  }
}
