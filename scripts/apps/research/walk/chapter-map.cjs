// Only a confirmed, visible, single tap can link two gallery images. A
// contents sheet is its own destination, including the current chapter.
const assert=require('node:assert/strict');

function chapterMap(story) {
 const {id,count,trace,layout}=story;
 if(!trace)return {menus:[],links:[]};
 assert(story.returned&&Number.isSafeInteger(count)&&count>0);
 assert(['panel','tabs','pages','article'].includes(layout));
 const menus=[],links=[],possible=new Map();
 const add=(a,b,control,label)=>possible.set(a,{to:b,control,label});
 for(let i=1;i<=count;i++){
   const here='chapter-'+i,next='chapter-'+(i+1);
   if(i===count||layout==='article'){
     const key='contents-'+i,go=i===count?1:i+1;
     menus.push({key,chapter:i});
     add(here,key,'chapters','Chapters and sharing');
     add(key,'chapter-'+go,'row-'+go,'Chapter '+go);
   }else if(layout==='tabs')add(here,next,'tab-'+(i+1),'Chapter '+(i+1));
   else add(here,next,'next','Next chapter');
 }
 assert.deepEqual(Object.keys(trace.images).sort(),[...possible.keys()].sort());
 for(const digest of Object.values(trace.images))assert.match(digest,/^[a-f0-9]{64}$/);
 const seen=new Set();
 for(const {from,to,control,label,box,tap,x,y} of trace.links){
   if(seen.has(from))throw Error('Ambiguous chapter link in '+id);
   seen.add(from);
   const target=possible.get(from);
   if(!target||target.to!==to||target.control!==control||target.label!==label)continue;
   if(!Array.isArray(box)||box.length!==4||!Array.isArray(tap)||tap.length!==2||
      ![...box,...tap,x,y].every(Number.isFinite))continue;
   const [left,top,right,bottom]=box;
   const inside=(x,y)=>x>=0&&y>=0&&x<402&&y<874&&x>=left&&x<=right&&y>=top&&y<=bottom;
   if(right-left<7||bottom-top<7||!inside(x,y)||!inside(...tap))continue;
   links.push({from:id+'--'+from,to:id+'--'+to,label,x,y,
     before:trace.images[from],after:trace.images[to]});
 }
 return {menus,links};
}
module.exports={chapterMap};
