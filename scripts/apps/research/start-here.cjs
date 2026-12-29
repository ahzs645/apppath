// Small, offline first look from an assembled AppPath-Views archive.
// Retain the measured PNG bytes. Never put a live-app link on a screenshot.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {reviewType,write}=require('./private-files.cjs');
const choices=[
 {name:'PGMaps',engine:'UIKitWeb',hint:'Campus, ski controls and stories',views:[
   ['explore','Explore'],['maps','Maps'],['saved','Saved'],['field','Field'],
   ['unbc-floor-picker','Choose a floor'],['unbc-library-desk','Library desk'],
   ['ski-last-spike','The Last Spike'],['ski-last-spike-options','Ride options'],
   ['ski-last-spike-expanded','Ride options · expanded'],['open-cloudburst','Cloudburst'],
   ['project-air-quality-bylaws-bc--chapter-1','Chapter 1'],
   ['project-air-quality-bylaws-bc--chapter-2','Chapter 2'],
   ['project-air-quality-bylaws-bc--chapter-3','Chapter 3'],
   ['project-air-quality-bylaws-bc--contents-3','Chapters']]},
 {name:'TCGer',engine:'UIKitWeb',hint:'Three tabs from the UIKitWeb port',views:[
   ['uikit-home','Home'],['uikit-collections','Collections'],['uikit-settings','Settings'],
   ['uikit-first','Binder'],['uikit-search-case-a','Search'],['uikit-create','New binder']]},
 {name:'TCGer',engine:'Swift project',hint:'Five tabs with Scan and Settings',views:[
   ['project-dashboard','Home'],['project-collections','Collections'],['project-wishlists','Wishlists'],
   ['project-scanner','Scan'],['project-settings','Settings'],['project-analytics','Analytics']]},
 {name:'TCGer',engine:'iOS 1.0',hint:'Release with Sets and More',views:[
   ['release-dashboard','Home'],['release-collections','Collections'],['release-sets','Sets'],
   ['release-wishlists','Wishlists'],['release-binder','Binder'],['release-settings','Settings']]}
];

function snapshot(source){
 const fd=fs.openSync(source,'r');
 function read(at,size){
   const bytes=Buffer.alloc(size);
   assert.equal(fs.readSync(fd,bytes,0,size,at),size);
   return bytes;
 }
 try{
   const marker='<!-- AppPath views 1 ';
   const chunk=read(0,256*1024),line=chunk.subarray(0,chunk.indexOf(10)).toString('utf8');
   assert(line.startsWith(marker)&&line.endsWith(' -->'));
   const [prefix,size,offsets]=JSON.parse(line.slice(marker.length,-4));
   assert(prefix<8*1024*1024&&prefix>0&&size>0);
   const start=Buffer.byteLength(line)+1,begin=start+prefix;
   const end=fs.fstatSync(fd).size-begin-size;
   assert(end>0&&end<1048576);
   const body=read(start,prefix).toString()+'\n'+read(begin+size,end).toString();
   const {stats,rows,taps}=JSON.parse(body.match(/<script id="manifest" type="application\/json">(.+?)<\/script>/s)[1]);
   const all=body.includes('id="tap-all"');
   const data=choices.map(group=>({...group,views:group.views.map(([id,caption])=>{
     const row=rows.find(r=>r.id===id);
     assert(row?.app===group.name,'Missing screen '+id);
     const [offset,n]=offsets[row.asset];
     assert(offset>=0&&n>0&&offset+n<=size&&n<12582912);
     const png=read(begin+offset,n).toString('ascii');
     assert(png.startsWith('iVBORw0KGgo')&&/^[\w+/]+=*$/.test(png));
     assert(/^\?[A-Za-z0-9_=&-]+$/.test(row.url));
     const link='AppPath-Views.html#'+(taps[id]?.length?'taps=':'')+id;
     return {id,caption,title:row.title,link,png,url:'AppPath-Glass.html'+row.url,
       direct:row.direct,tour:all&&taps[id]?.length?'AppPath-Views.html#tour='+id:null};
   })}));
   return {stats,data};
 }finally{fs.closeSync(fd)}
}
function build(folder,output,linked){
 assert.equal(process.env.APPPATH_PRIVATE_REFERENCE,'1');
 const sample=snapshot(path.join(folder,'AppPath-Views.html'));
 const source=fs.readFileSync(path.join(__dirname,'start-here.html'),'utf8');
 const doc=source.replace('/*__REVIEW__*/',()=>JSON.stringify({...sample,linked}).replaceAll('<','\\u003c'));
 write(output,reviewType(doc));
 console.log(output,sample.data.reduce((s,g)=>s+g.views.length,0),'samples,',sample.stats.screens,'in index');
}
if(require.main===module){
 const args=process.argv.slice(2).filter(arg=>arg!=='--offline');
 const folder=path.resolve(args[0]||'dist');
 const output=path.resolve(args[1]||path.join(folder,'Start here.html'));
 build(folder,output,!process.argv.includes('--offline'));
}
module.exports={snapshot,build,choices};
