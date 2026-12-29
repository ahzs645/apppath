// Build an offline gallery from the public guide template. The links open
// the same local lab next to the file or the published app in a new tab.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const source=path.join(__dirname,'../pgmaps');
const {dir,stories,reader,chapterFolder}=require('./guide-inputs.cjs');
const read=file=>fs.readFileSync(path.join(source,file),'utf8');
const inventory=require('../pgmaps/inventory.cjs');
const groups=require('../pgmaps/pages.json');
const catalogue=require('../pgmaps/catalogue.json');
const projects=require('../pgmaps/projects.json');
const mapStories=projects['Map stories'];
const images={},extra={};
function picture(root,id,expected) {
  assert(/^[\w-]+$/.test(id));
  const png=fs.readFileSync(path.join(root,id+'.png'));
  if(expected)assert.equal(createHash('sha256').update(png).digest('hex'),expected,path.join(root,id));
  assert.equal(png.toString('ascii',1,4),'PNG',id);
  assert.equal(png.readUInt32BE(16),402,id);
  assert.equal(png.readUInt32BE(20),874,id);
  return 'data:image/png;base64,'+png.toString('base64');
}
const draft=!!process.env.DRAFT_GUIDE;
let mapCount=0,chapterCount=0,readerCount=0;
for (const [id] of mapStories){
  const audit=path.join(stories,id+'.json');
  if(draft && !fs.existsSync(audit))continue;
  const record=JSON.parse(fs.readFileSync(audit,'utf8'));
  assert(record.id===id && record.returned && !record.loading,id);
  const globe=record.controls==='projection';
  const scenes=extra[id]=[{key:globe?'flat':'map',label:record.label||'Full map',src:picture(stories,id)}];
  if(globe){
    assert.equal(id,'project-flight-paths');
    assert(record.zoom[0]!==record.zoom[1]);
    continue;
  }
  mapCount++;
  const folder=chapterFolder(id);
  const index=path.join(folder,'summary.json');
  if(draft && !fs.existsSync(index))continue;
  const story=JSON.parse(fs.readFileSync(index,'utf8'));
  assert(story.id===id && story.returned && story.count>=1,id);
  assert.equal(story.count,story.chapters.length,id);
  if(record.chapters)assert.equal(record.chapters,story.count,id);
  for(const [i,item] of story.chapters.entries()){
    assert(item.visible && !item.loading && item.key==='chapter-'+(i+1),id+' '+item.key);
    assert(!item.review && !item.fallback?.length && item.maps.every(map=>map.ready),id+' '+item.key);
    const expected=story.trace?.images[item.key];
    if(story.trace)assert(expected,id+' missing trace for '+item.key);
    scenes.push({key:item.key,label:item.label,heading:item.heading,src:picture(folder,item.key,expected)});
  }
  chapterCount+=story.count;
  readerCount++;
}
const tour=JSON.parse(fs.readFileSync(path.join(reader,'audit.json'),'utf8'));
const tourChapters=tour.records.filter(s=>/^chapter-\d+$/.test(s.id));
assert(tourChapters.some(s=>s.id==='chapter-4'),tour.book+' has no comparison chapter');
const book=extra[tour.book]??=[];
if(draft && !book.some(row=>row.key==='chapter-1')){
  for(const item of tourChapters){
    book.push({key:item.id,label:item.selection,src:picture(reader,item.id)});
    chapterCount++;
  }
}
assert.deepEqual(book.filter(row=>row.key.startsWith('chapter-')).map(row=>row.key),tourChapters.map(s=>s.id));
book.push({key:'comparison',label:'Chapter 4 · Historical comparison',src:picture(reader,'divider')});
if(!draft){
  // Flight paths has a flat projection instead of a chapter reader.
  assert.equal(mapCount,mapStories.length-1);
  assert.equal(readerCount,mapCount);
  assert.equal(Object.keys(extra).length,mapStories.length);
}
for(const [id] of inventory.all){
  assert(/^[\w-]+$/.test(id) && !Object.hasOwn(images,id),id);
  images[id]=picture(dir,id);
}
assert.equal(Object.keys(images).length,inventory.entries);
let html=read('index.html');
const replace=(from,to)=>{
  const match=html.match(from)?.[0];
  if(!match || html.split(match).length!==2)throw Error('Check the gallery template for '+from);
  html=html.replace(match,()=>to);
};
replace(/@font-face \{[^}]+\}/,'');
replace(/<title>.*?<\/title>/,'<title>PGMaps · '+inventory.entries+' views and '+chapterCount+' chapters</title>');
replace(/<nav>[\s\S]*?<\/nav>/,'<nav><a href="AppPath-lab.html">AppPath</a><a href="AppPath-lab.html">Local lab ↗</a><a href="https://projects.ahmadjalil.com/apppath/#pgmaps" target="_blank" rel="noopener">Live site ↗</a></nav>');
replace(/<h1>PGMaps pages<\/h1>\s*<p>[\s\S]*?<\/p>/,
  '<h1>PGMaps pages</h1><p>Browse '+inventory.app+' app screens and interactions, '+inventory.maps+' catalogue maps and '+inventory.project+' projects. Search '+chapterCount+' chapters or open a story’s full map. Every picture works offline. For interactive maps, keep AppPath-lab.html beside this file and connect to the internet.</p>');
replace(/<a class="launch" href="\.\.\/\.\.\/#pgmaps">Launch PGMaps ↗<\/a>/,
  '<a class="launch" href="AppPath-lab.html">Open local lab ↗</a>');
replace(/Captured at 402 × 874 from PGMaps’ iOS layout in Chromium\./,
  'Local UIKitWeb build at 402 × 874 in Chromium. The published site may differ. Map data © OpenStreetMap contributors and OpenMapTiles. Map services include OpenFreeMap.');
replace(/const screenshot = .*?;/,'const screenshot = (item) => images[item.key];');
// The public URL splits a shortcut into page and ap-view. The lab resolves
// the original screen key itself, including the campus and ride subviews.
replace(/const params = new URLSearchParams\(\{ page: item\.route \}\);[\s\S]*?a\.textContent = 'Open live ↗';/,
  "a.href = 'AppPath-lab.html?view=' + encodeURIComponent(item.key);\n        a.textContent = 'Open in lab';");
replace(/history.replaceState\(null, '', url\);/,"if (/^https?:$/.test(url.protocol)) history.replaceState(null, '', url);");
replace(/\$\('input'\).oninput = filter;/,
  "for(const a of document.querySelectorAll('.jump a')) a.onclick=e=>{e.preventDefault(); $('input').value=''; $('select').value=new URLSearchParams(a.getAttribute('href')).get('section');filter()};\n      $('input').oninput = filter;");
replace(/<style>/,'<style>@media(max-width:400px){nav a{font-size:13px}nav a:first-child{margin-right:auto}nav{flex-wrap:wrap}}select{max-width:100%;min-width:0}article h2{overflow-wrap:anywhere}');
replace(/<a href="\?section=projects" id="projects">Projects<\/a>/,
  '<a href="?section=projects" id="projects">Projects</a><a href="?section=Map+stories" id="stories">'+Object.keys(extra).length+' map stories</a>');
replace(/<img alt="" \/>\s*<p><\/p>/,'<select id="picture" aria-label="Picture" hidden></select><div id="passage" hidden><button id="earlier" aria-label="Previous chapter">‹ Back</button><span id="stepStatus" aria-live="polite"></span><button id="later" aria-label="Next chapter">Next ›</button></div><img alt="" /><p></p>');
replace(/function preview\(i\) \{/,
  fs.readFileSync(path.join(__dirname,'gallery-controls.js'),'utf8')+'\nfunction preview(i, preferred=lastView) {');
replace(/\$\('dialog img'\)\.src = screenshot\(item\);[\s\S]*?link\(\$\('dialog a'\), item\);/,
  'choosePicture(item,preferred);');
replace(/const img = node\.querySelector\('img'\);[\s\S]*?link\(node\.querySelector\('a'\), item\);/,
  "node.querySelector('h2').textContent = item.title; showResult(node,item,i,term);");
replace(/\[item\.title, item\.help, item\.section\].*?\.includes\(term\)/,'matchFor(item,term)');
replace(/placeholder="Find a page, map or project"/,'placeholder="Find a page, project or chapter"');
replace(/dialog.onkeydown = \(e\) => \{/,
  "dialog.onkeydown = (e) => {if(e.target===document.querySelector('#picture'))return;");
replace(/<\/style>/,
  '.extras{display:flex;gap:6px;flex-wrap:wrap;margin:-7px 14px 14px}.extras .map-preview{padding:6px 11px;color:#075946;border:1px solid #bfded0;border-radius:18px;font-size:13px;font-weight:620;background:#edf8f1}#passage:not([hidden]){display:flex;justify-content:space-between;align-items:center;margin-top:6px;color:#32524a;font-size:13px}#passage button{background:#eff5f3;color:#125749;font-weight:600}#passage button:disabled{opacity:.48;cursor:default}#picture{width:100%;margin-top:10px;padding:7px;font:inherit}dialog:has(#picture:not([hidden])) img{height:min(57svh,calc(186vw - 106px));margin:10px auto}dialog h2{flex:1;min-width:0;overflow-wrap:anywhere}dialog .dialog-bar{flex-wrap:nowrap}dialog .dialog-bar div{display:flex;gap:5px}@media(max-width:400px){dialog{padding:13px}dialog a.launch{font-size:13px;padding:9px}dialog .dialog-bar button{padding:6px 10px}}<\/style>');
html=html.replaceAll(' ↗','');
if(process.env.APPPATH_PRIVATE_REFERENCE==='1'){
  replace(/<a class="launch">Open live<\/a>/,
    '<div class="destinations"><a class="launch">Open in lab</a><a class="launch" id="open-app" target="_blank" rel="noopener">Open UIKitWeb</a></div>');
  replace(/<\/style>/,
    'dialog .destinations{flex-wrap:wrap;justify-content:flex-end}dialog .destinations .launch:first-child{color:#075946;background:#edf8f1}'+
    'dialog .destinations .launch{white-space:nowrap}dialog #open-app{background:#075946;color:white}'+
    'dialog:has(#open-app) img{height:min(64svh,calc(183vw - 110px))}'+
    '@media(max-width:440px){dialog .destinations{flex-direction:column}dialog .destinations a{text-align:center}dialog:has(#open-app) img{height:min(55svh,calc(183vw - 110px))}}'+
    '</style>');
  html=require('./private-files.cjs').reviewType(html);
}
replace(/const groups = await fetch[\s\S]*?const projects = await fetch.*?;/,
  'const {groups,catalogue,projects,images,extra}='+JSON.stringify({groups,catalogue,projects,images,extra}).replaceAll('<','\\u003c')+';');
const output=process.argv[2]||'dist/PGMaps-guide.html';
if(path.resolve(output).startsWith(path.resolve('dist/pages')+path.sep))throw Error('Keep local comparisons outside the public site');
require('./private-files.cjs').write(output,html);
console.log('Packaged',Object.keys(images).length,'guide entries,',mapCount,'full maps, one flat map,',chapterCount,'chapters and the comparison slider into',output);
