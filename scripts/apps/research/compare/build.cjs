// Owner's local review page. Only known fonts and the two demo WebPs are
// embedded from the traces. No cookies, URLs or remote scripts are retained.
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const target=process.argv[2]||'dist/AppPath-Glass.html';
const {pack,put,includeNotices}=require('../phone-bundle.cjs')(target,{demos:true});
const {map,uikit,known}=require('../walk/launches.cjs').launches();
put('launch-uikit',read('../walk/launch-uikit.js').replace('/*__NAVIGATION__*/{}',()=>JSON.stringify(uikit)));
put('launch-map',require('esbuild').buildSync({
  entryPoints:[path.join(__dirname,'../walk/launch-map.js')],
  write:false,bundle:true,format:'iife',minify:true
}).outputFiles[0].contents);
put('map-routes',JSON.stringify(map));
const destinations=Object.fromEntries(known.filter(row=>row.active).map(row=>[row.id,
  {build:row.build,page:new URLSearchParams(row.url).get('page')}]));
includeNotices();
const companion=require('../companion-bundle.cjs')('TCGer-SF.html','dist/TCGer-SF.html',true);
const releases=JSON.parse(read('store.json'));
for(const release of releases) {
  for(const view of release.views) {
    const src=new URL(view.src);
    if(src.protocol!=='https:'||!src.hostname.endsWith('.mzstatic.com'))throw Error('Expected App Store media');
  }
}
const {small,ids,wrap}=require('../resource-archive.cjs')(pack,'kit');
const template=read('index.html')
  .replace(/<nav class="related"[\s\S]*?<\/nav>/,links=>process.env.COMPACT_PREVIEW==='1'?'':links)
  .replace('/*__CSS__*/',()=>read('site.css'))
  .replace('/*__DATA__*/',()=>JSON.stringify(small))
  .replace('/*__KEYS__*/',()=>JSON.stringify(ids))
  .replace('/*__PLAYER__*/',()=>JSON.stringify(read('../player.js')).replaceAll('<','\\u003c'))
  .replace('/*__RELEASES__*/',()=>JSON.stringify(releases).replaceAll('<','\\u003c'))
  .replace('/*__SCRIPT__*/',()=>companion+'const destinations='+JSON.stringify(destinations)+';\n'+read('site.js'));
require('../private-files.cjs').write(target,wrap(template));
console.log('Built',target,'with',Object.keys(pack).length,'resources and',Math.round(fs.statSync(target).size/1048576*10)/10,'MiB');
