// Optional build step for fast scrolling. The 31 × 65 pt thumbnails never
// replace the original image in Capture, Taps, the evidence or the export.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {randomUUID,createHash}=require('node:crypto');
const dir=path.resolve(process.env.WALK_OUT||'dist/new/walk','thumbs-v1');

function load(assets,room){
 const thumbs={};
 if(!fs.existsSync(dir))return thumbs;
 for(const {id,digest} of assets){
   const file=path.join(dir,digest+'.webp');
   if(!fs.existsSync(file))continue;
   const data=fs.readFileSync(file);
   if(data.length>24576||data.toString('ascii',0,4)!=='RIFF'||data.toString('ascii',8,12)!=='WEBP')continue;
   const encoded=data.toString('base64');
   const size=id.length+encoded.length+8;
   if(room<size)continue;
   room-=size;
   thumbs[id]=encoded;
 }
 return thumbs;
}

async function prepare(){
 assert(process.env.APPPATH_PRIVATE_REFERENCE==='1','Use only the private workspace');
 const sharp=require('sharp');
 const {assets}=require('./collect.cjs').collect();
 fs.mkdirSync(dir,{recursive:true,mode:0o700});
 const real=fs.realpathSync(dir);
 assert(!real.startsWith(path.resolve('dist/pages')+path.sep));
 sharp.concurrency(1);
 sharp.cache(false);
 let added=0;
 for(const {image,digest} of assets){
   const file=path.join(dir,digest+'.webp');
   if(fs.existsSync(file))continue;
   const png=fs.readFileSync(image);
   assert.equal(createHash('sha256').update(png).digest('hex'),digest);
   const data=await sharp(png).resize(62,130,{fit:'cover'}).webp({quality:76,effort:2}).toBuffer();
   const tmp=file+'.'+randomUUID();
   fs.writeFileSync(tmp,data,{flag:'wx',mode:0o600});
   fs.renameSync(tmp,file);
   if(++added%150===0)console.log('Prepared',added);
 }
 console.log(added,'new thumbnails from',assets.length,'captures');
}
if(require.main===module)prepare().catch(e=>{console.error(e);process.exitCode=1});
module.exports={load};
