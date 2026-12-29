// Version-matched detail for the same initial Cloudburst scene as terrain-data.cjs.
// Decode each vector tile before accepting it into the private build.
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const folder=path.resolve(process.env.TRIAL_DIR||'dist/new','terrain/streets');
const summary=path.join(folder,'summary.json');
const planet='https://tiles.openfreemap.org/planet';
function streets({download=false}={}){
  if(!download&&!fs.existsSync(summary))return;
  assert.equal(process.env.APPPATH_PRIVATE_REFERENCE,'1');
  assert(!folder.startsWith(path.resolve('dist/pages')+path.sep));
  if(download)fs.mkdirSync(folder,{recursive:true,mode:0o700});
  const {VectorTile}=require('@mapbox/vector-tile');
  const Pbf=require('pbf').default;
  const audit={},tiles=new Map();
  function obtain(file,url,verify){
    const local=path.join(folder,file);
    const fresh=download&&!fs.existsSync(local);
    const data=fresh?execFileSync('curl',['-fsS','--compressed','--max-time','50','--retry','2',
      '--max-filesize','2097152',url],{maxBuffer:2097152}):fs.readFileSync(local);
    assert(data.length>0&&data.length<=2097152);
    verify(data);
    if(fresh)fs.writeFileSync(local,data,{mode:0o600});
    audit[url]=createHash('sha256').update(data).digest('hex');
    tiles.set(url,data);
  }
  let version;
  obtain('planet.json',planet,data=>{
    const {tiles}=JSON.parse(data);
    assert.equal(tiles.length,1);
    version=/^https:\/\/tiles\.openfreemap\.org\/planet\/([a-z0-9_-]+)\/\{z\}\/\{x\}\/\{y\}\.pbf$/i.exec(tiles[0])?.[1];
    assert(version);
  });
  for(let x=649;x<=652;x++)for(let y=1315;y<=1318;y++){
    const url=planet+'/'+version+'/12/'+x+'/'+y+'.pbf';
    obtain(x+'-'+y+'.pbf',url,data=>{
      const tile=new VectorTile(new Pbf(data));
      const layers=Object.values(tile.layers);
      assert(layers.length&&layers.every(layer=>layer.length&&layer.feature(0).type>0));
    });
  }
  if(download)fs.writeFileSync(summary,JSON.stringify(audit,null,2)+'\n',{mode:0o600});
  else assert.deepEqual(audit,JSON.parse(fs.readFileSync(summary)));
  return {tiles,version};
}
module.exports={streets};
if(require.main===module){
  const s=streets({download:process.argv.includes('--fetch')});
  assert.equal(s?.tiles.size,17,'Use --fetch to cache the initial Cloudburst detail');
  console.log('Verified',s.tiles.size-1,'OpenFreeMap vector tiles, version',s.version);
}
