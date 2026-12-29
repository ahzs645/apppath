// One self-contained gallery. preview.py can send just the small HTML index
// on loopback and serve individual verified PNGs from the very same file.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {randomUUID,createHash}=require('node:crypto');
const {collect}=require('./collect.cjs');
const {reviewType}=require('../private-files.cjs');
const draft=process.argv.includes('--draft');
const {stats,rows,assets,chapterLinks}=collect({draft,pack:true});
const destinations=require('./destinations.cjs').destinations(rows);
const routes=require('./routes.cjs').routeModel();
const inputs=require('./input-model.cjs').inputModel(rows);
const imageHashes=Object.fromEntries(assets.map(({id,digest})=>[id,digest]));
const taps=require('./tap-map.cjs').walkTaps({rows,assets,chapterLinks});
// Review history survives a reordered list. An input or target that has
// changed needs review again. Keep sample text out of browser storage.
const tapKeys=Object.fromEntries(Object.entries(taps).map(([from,items])=>[from,items.map(action=>
  createHash('sha256').update(JSON.stringify([from,action])).digest('hex').slice(0,24))]));
const keys=Object.values(tapKeys).flat();
assert.equal(new Set(keys).size,keys.length,'Ambiguous action in review history');
const target=path.resolve(process.env.WALK_FILE||'dist/AppPath-Views.html');
const dir=fs.realpathSync(path.dirname(target));
if(dir===path.resolve('dist/pages')||dir.startsWith(path.resolve('dist/pages')+path.sep))
  throw Error('Keep screen captures in the private workspace');
assert(process.env.APPPATH_PRIVATE_REFERENCE==='1','Use the private review build');
const temp=path.join(dir,'.walk-'+randomUUID());
const load=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const escape=data=>JSON.stringify(data).replaceAll('<','\\u003c');
const doc=reviewType(load('index.html')
  .replace('/*__LOOK__*/',()=>['screen.css','paths.css','tap-map.css'].map(load).join('\n'))
  .replace('/*__APP__*/',()=>['screen.js','tap-plan.cjs','tap-map.js','back-paths.js','input-browser.js','paths.js'].map(load).join('\n'))
  .replace('/*__DATA__*/',()=>escape({stats,rows,imageHashes,destinations,routes,inputs,taps,tapKeys})));
// preview.py skips the inline full-sized images. Keep both small indexes
// before the range so a large catalogue cannot exceed the suffix limit.
const room=8*1024*1024-Buffer.byteLength(doc)-4096;
const thumbs=require('./thumbnails.cjs').load(assets,room);
const parts=doc.replace('/*__THUMBS__*/',()=>escape(thumbs)).split('<!--__PICTURES__-->');
assert.equal(parts.length,2);
assert(Buffer.byteLength(parts[0])<8*1024*1024 && Buffer.byteLength(parts[1])<1048576,'Preview index is too large');
const index={};
let count=0;
const tag=id=>'<script type="application/octet-stream" id="capture-'+id+'">';
const end='</script>\n';
for(const {id,size} of assets){
  count+=tag(id).length;
  const length=4*Math.ceil(size/3);
  index[id]=[count,length];
  count+=length+end.length;
}
const header='<!-- AppPath views 1 '+JSON.stringify([Buffer.byteLength(parts[0]),count,index])+' -->\n';
assert(header.length<256*1024);
const fd=fs.openSync(temp,'wx',0o600);
try{
  const append=str=>fs.writeFileSync(fd,str);
  append(header);
  append(parts[0]);
  for(const {id,data} of assets){
    append(tag(id)+data.toString('base64')+end);
  }
  append(parts[1]);
}catch(error){
  fs.unlinkSync(temp);
  throw error;
}finally{fs.closeSync(fd)}
fs.renameSync(temp,target);
const out=process.env.WALK_OUT||'dist/new/walk';
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'index.json'),JSON.stringify({stats,rows,destinations,taps},null,2)+'\n',{mode:0o600});
console.log(target,stats,Object.keys(thumbs).length,'thumbnails,',Math.round(fs.statSync(target).size/1024/1024),'MiB');
