const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chapterMap}=require('./chapter-map.cjs');
const {tapMap}=require('./tap-map.cjs');
const id='project-test';
function cycle(){
  const a='chapter-1',b='chapter-2',m='contents-2';
  const edge=(from,to,control,label)=>({from,to,control,label,box:[108,90,155,135],x:132,y:112,tap:[126.5,110]});
  const images={[a]:'a'.repeat(64),[b]:'b'.repeat(64),[m]:'c'.repeat(64)};
  return {id,layout:'pages',count:2,returned:true,trace:{images,links:[
    edge(a,b,'next','Next chapter'),edge(b,m,'chapters','Chapters and sharing'),edge(m,a,'row-1','Chapter 1')]}};
}
test('a saved contents page is a separate return step',()=>{
  const {menus,links}=chapterMap(cycle());
  assert.deepEqual(menus,[{chapter:2,key:'contents-2'}]);
  assert.deepEqual(links.map(e=>e.to),[id+'--chapter-2',id+'--contents-2',id+'--chapter-1']);
});
test('a hidden tab, scrolled row, or unrelated command cannot become a link',()=>{
  for(const value of [{tap:[88,108]},{x:88},{x:NaN},{box:[1,1,1,1]},{control:'prev'},
     {to:'chapter-1'},{label:'Share'},{tap:undefined}]){
    const record=cycle();
    Object.assign(record.trace.links[0],value);
    assert.equal(chapterMap(record).links.length,2);
  }
  const tabs=cycle();
  tabs.layout='tabs';
  assert.equal(chapterMap(tabs).links.length,2);
  Object.assign(tabs.trace.links[0],{control:'tab-2',label:'Chapter 2'});
  assert.equal(chapterMap(tabs).links.length,3);
});
test('the actual book, return, and both image hashes are required',()=>{
  const story=cycle(),{links}=chapterMap(story);
  const assets=Object.entries(story.trace.images).map(([key,digest])=>({id:id+'--'+key,digest}));
  const rows=assets.map(a=>({id:a.id,asset:a.id,parent:id,app:'PGMaps',build:'current',width:402,height:874}));
  const points=()=>tapMap(rows,assets,{},{},{},{},links);
  assert.equal(Object.keys(points()).length,3);
  rows[0].parent='project-unrelated';
  assert.equal(Object.keys(points()).length,1);
  rows[0].parent=id;assets[0].digest='f'.repeat(64);
  assert.equal(Object.keys(points()).length,1);
  story.returned=false;
  assert.throws(()=>chapterMap(story));
});
test('an article requires a menu for every jump and duplicate sources are ambiguous',()=>{
  const story=cycle();
  story.layout='article';
  assert.throws(()=>chapterMap(story));
  story.trace.images['contents-1']='d'.repeat(64);
  const result=chapterMap(story);
  assert.equal(result.menus.length,2);
  assert.equal(result.links.length,2);
  story.trace.links.push(story.trace.links[1]);
  assert.throws(()=>chapterMap(story),/Ambiguous/);
});
