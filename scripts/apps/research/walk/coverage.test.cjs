const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,writeFileSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {coverage,readIndex}=require('./coverage.cjs');

function sample(){
  const row=id=>({app:'TCGer',build:'project',asset:id,id,width:402,height:874,direct:true});
  const point=(to,hold=false)=>({to,x:100,y:50,hold});
  return {rows:[row('home'),row('binder'),{...row('copy'),asset:'binder'},row('sort'),row('menu'),
    {...row('study'),captureOnly:true,direct:false},{...row('release'),build:'release'}],
    taps:{home:[point('binder'),point('copy',true)],binder:[point('copy'),point('home')],
      sort:[point('menu')]},destinations:[
      {build:'project',id:'detail',captures:['binder']},
      {build:'project',id:'import',captures:[],study:'study'},
      {build:'project',id:'account',captures:[]}]};
}
test('shortest path excludes disconnected menus, inferred Back actions and isolated examples',()=>{
  const graph=sample();
  const result=coverage(graph,'home');
  assert.equal(result.actions,5);
  assert.equal(result.summaries[0].images,5);
  assert.equal(result.summaries[0].holds,1);
  assert.equal(result.summaries[0].taps,4);
  assert.deepEqual(result.outsideTour,['study']);
  assert.deepEqual(result.reachable,['home','binder','copy']);
  assert.equal(result.tour.filter(s=>s.action==='viewer restart').length,result.restarts);
  assert(result.restarts>0);
  const shortest=coverage(graph,'home','copy').route;
  assert.equal(shortest.length,1);
  assert.equal(shortest[0].action,'hold');
  for(const id of ['study','menu','sort','release'])assert.equal(coverage(graph,'home',id).route,null);
  assert.equal(coverage(graph,'copy','binder').route,null);
  assert.deepEqual(coverage(graph,'home','home').route,[]);
  assert.deepEqual(result.source,[{build:'project',candidates:3,observed:1,isolatedOnly:1,unmatched:1}]);
});
test('the gallery index validates edge endpoints and screen identity',()=>{
  for(const to of ['unknown','release','study']){
    const graph=sample();
    graph.taps.home[0].to=to;
    assert.throws(()=>coverage(graph));
  }
  const graph=sample();
  graph.taps.home[0].x=402;
  assert.throws(()=>coverage(graph),/outside phone/);
  graph.rows.push(graph.rows[0]);
  assert.throws(()=>coverage(graph),/Duplicate/);
});
test('text is a separate action and preserves an intentional space',()=>{
  const graph=sample();
  graph.taps.copy=[{to:'sort',input:' ',x:216,y:145}];
  const result=coverage(graph,'home','menu');
  assert.deepEqual(result.route.map(s=>s.action),['hold','type','tap']);
  assert.equal(result.route[1].value,' ');
  assert.equal(result.summaries[0].textEntries,1);
  assert.equal(result.summaries[0].taps,4);
});
test('a keyboard-only item can never look like a tap on the phone',()=>{
  const graph=sample();
  const step={kind:'input',value:'River'};
  const move={to:'sort',steps:[step],listOnly:true};
  graph.taps.copy=[move];
  const result=coverage(graph,'home','sort');
  assert.deepEqual(result.route.at(-1),{from:'copy',to:'sort',action:'input',steps:[step],number:1});
  assert.equal(result.summaries[0].textEntries,1);
  move.x=0;
  assert.throws(()=>coverage(graph),/keyboard/);
});
test('extracts JSON with Unicode without trusting or executing the rest of the page',t=>{
  const folder=mkdtempSync(join(tmpdir(),'local-gallery-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const file=join(folder,'screens.html');
  const graph=sample();
  const doc='🗺<script id="manifest" type="application/json">'+JSON.stringify(graph)+'</script>';
  const header='<!-- AppPath views 1 ['+Buffer.byteLength(doc)+',9,{}] -->\n';
  writeFileSync(file,header+doc+'not-an-image<script>throw Error()</script>');
  assert.deepEqual(readIndex(file),graph);
  writeFileSync(file,header+doc.slice(0,20));
  assert.throws(()=>readIndex(file),/Incomplete/);
  writeFileSync(file,'<!-- AppPath views 1 [1000000000,1,{}] -->\n');
  assert.throws(()=>readIndex(file),/Invalid index/);
});

test('view iterator includes disconnected screens, keeps aliases and resumes after a checkpoint',()=>{
  const {views}=require('./coverage.cjs');
  const data=sample();
  const all=[...views(data)];
  assert.deepEqual(all.map(r=>r.id),data.rows.map(r=>r.id));
  assert.equal(all[3].live,'AppPath-Views.html#live=sort');
  assert.equal(all[5].capture,'AppPath-Views.html#study');
  assert(!('live' in all[5]));
  const filtered={build:'project',unique:true,live:true};
  const once=[...views(data,filtered)];
  assert.deepEqual(once.map(r=>r.id),['home','binder','sort','menu']);
  assert.deepEqual(once[1].aliases,['copy']);
  assert.deepEqual([...views(data,{...filtered,after:'copy'})],once.slice(2));
  assert.deepEqual([...views(data,{after:'release'})],[]);
  assert.throws(()=>[...views(data,{...filtered,after:'release'})],/resume point/);
  assert.throws(()=>[...views(data,{build:'unknown'})],/Unknown build/);
  data.rows.push({app:'PGMaps',build:'release',id:'pg',asset:'pg'});
  assert.deepEqual([...views(data,{app:'tcger',build:'release'})].map(x=>x.id),['release']);
  assert.equal([...views(data,{app:'pgmaps'})].length,1);
  assert.throws(()=>[...views(data,{app:'PGMaps',build:'project'})],/Unknown build/);
});
test('gallery check verifies ranges, image dimensions, hashes and aliases',t=>{
  const {createHash}=require('node:crypto');
  const folder=mkdtempSync(join(tmpdir(),'verify-images-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const file=join(folder,'gallery.html');
  const pixels=[1,1],asset='first';
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
  const digest=createHash('sha256').update(png).digest('hex');
  const first={id:asset,asset,pixels};
  const data={rows:[first,{...first,id:'again'}],imageHashes:{first:digest}};
  const save=(offset=0)=>{
    const doc='<script id="manifest" type="application/json">'+JSON.stringify(data)+'</script>';
    const tag='<script type="application/octet-stream" id="capture-first">';
    const picture=png.toString('base64');
    const body=tag+picture+'</script>\n';
    const index=[Buffer.byteLength(doc),body.length,{first:[tag.length+offset,picture.length]}];
    writeFileSync(file,'<!-- AppPath views 1 '+JSON.stringify(index)+' -->\n'+doc+body+'</body>');
  };
  const verify=()=>readIndex(file,{verify:true});
  save();
  assert.deepEqual(verify(),data);
  save(1);
  assert.throws(verify,/Invalid range/);
  const byte=png[29];
  png[29]^=1;
  save();
  assert.throws(verify,/Changed image/);
  png[29]=byte;
  data.rows[1].pixels=[2,1];
  save();
  assert.throws(verify,/Alias/);
  data.rows[1].asset='unknown';
  save();
  assert.throws(verify,/Missing image/);
});
