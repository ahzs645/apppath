// Optional snapshot of the initial Cloudburst elevation grid. The source
// may request other tiles when the user pans. Those are always read live.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {decode}=require('fast-png');
const folder=path.resolve(process.env.TRIAL_DIR||'dist/new','terrain');
const prefix='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/';
const file=path.join(folder,'summary.json');
const coordinates=[];
for(let x=324;x<=326;x++)for(let y=657;y<=659;y++)coordinates.push([x,y]);
const sha=data=>createHash('sha256').update(data).digest('hex');

function grid({download=false}={}){
  if(!download&&!fs.existsSync(file))return;
  assert.equal(process.env.APPPATH_PRIVATE_REFERENCE,'1');
  assert(!folder.startsWith(path.resolve('dist/pages')+path.sep));
  if(download)fs.mkdirSync(folder,{recursive:true,mode:0o700});
  const summary={},tiles=new Map();
  for(const [x,y] of coordinates){
    const url=prefix+'11/'+x+'/'+y+'.png',local=path.join(folder,x+'-'+y+'.png');
    const data=download&&!fs.existsSync(local)?execFileSync('curl',[
      '-fsS','--max-time','35','--retry','2','--max-filesize','524288',url
    ],{maxBuffer:524288}):fs.readFileSync(local);
    assert(data.length>100&&data.length<=524288);
    assert.equal(data.readUInt32BE(16),256);
    assert.equal(data.readUInt32BE(20),256);
    const {width,height,channels,depth}=decode(data,{checkCrc:true});
    assert(width===256&&height===256&&channels>=3&&depth===8);
    if(download&&!fs.existsSync(local))fs.writeFileSync(local,data,{flag:'wx',mode:0o600});
    summary[url]={bytes:data.length,sha256:sha(data)};
    tiles.set('terrain:'+url.slice(prefix.length),data);
  }
  if(download)fs.writeFileSync(file,JSON.stringify(summary,null,2)+'\n',{mode:0o600});
  else assert.deepEqual(summary,JSON.parse(fs.readFileSync(file)),'Check the initial Cloudburst grid');
  return tiles;
}
if(require.main===module){
  const tiles=grid({download:process.argv.includes('--fetch')});
  assert.equal(tiles?.size,9,'Use --fetch once to cache the starting area');
  console.log('Verified',tiles.size,'AWS terrain tiles at zoom 11');
}
module.exports={grid};
