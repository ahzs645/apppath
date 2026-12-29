// Shared static build inputs for the private lab and the visual checks.
const fs = require('node:fs');
const path = require('node:path');
const {buildSync} = require('esbuild');
const {gzipSync} = require('node:zlib');
const read = p => fs.readFileSync(p, 'utf8');
module.exports=function phones(target,options={}) {
  const reference=process.env.APPPATH_PRIVATE_REFERENCE==='1';
  if(path.resolve(target).startsWith(path.resolve('dist/pages')+path.sep)) throw Error('Keep local comparisons outside the public site');
const lab = 'dist/pages/lab/';
const trial = path.resolve(process.env.TRIAL_DIR || 'dist/new')+path.sep;
const mobile = lab+'mobile/';
const kit = mobile+'uikit/';
const ios = lab+'tcger-ios/';
const pack = {};
const put = (key,data)=>{ pack[key] = gzipSync(data,{level:6}).toString('base64'); };
const copy = (key,file)=>put(key,fs.readFileSync(file));
const useModule = (id, folder, module)=>{
  const js = buildSync({entryPoints:[folder+'index.js'],bundle:true,minify:true,
    write:false,format:'iife',globalName:'PreviewSwift',define:{'import.meta.url':'"https://apppath.invalid/"'}});
  put(id+'.js', js.outputFiles[0].contents);
  pack[id+'.wasm'] = fs.readFileSync(folder+module+'.wasm.gz').toString('base64');
};
const replaceOnce=(s,from,to)=>{
  if(s.split(from).length!==2)throw Error('Unexpected module format at '+from);
  return s.replace(from,to);
};
useModule('tcger',ios,'TCGerIOS');
useModule('pgmaps',kit,'AppPathUIKit');
copy('symbols',ios+'assets/symbol-metrics.txt');
put('css', [lab+'material.css',mobile+'glass.css',mobile+'maplibre-gl.css'].map(read).join('\n'));
for (const file of ['sql-wasm.js','sql-wasm.wasm','maplibre-gl.js']) copy(file,mobile+file);
// srcdoc has no file path or query parameters. Adapt these three URL
// reads only in the embedded copy. The ordinary site keeps its own URLs.
let host = read(mobile+'uikit.js');
host=replaceOnce(host,'location.pathname.includes("pgmaps-")','true');
host=replaceOnce(host,'new URL("../mobile/sql-wasm.wasm",location.href)','new URL("../mobile/sql-wasm.wasm",window.mobileBase)');
host=replaceOnce(host,'new URLSearchParams(location.search).get("controls")','window.previewControls');
put('host',host);
put('app',replaceOnce(read(lab+'pgmaps-web/bundle.js'),'new URLSearchParams(location.search).get("page")','window.previewRoute'));
copy('shortcuts',__dirname+'/shortcuts.js');
const geodata = lab+'pgmaps-web/assets';
for(const local of fs.readdirSync(geodata,{recursive:true})) {
  if(/\.(bin|zip|geojson|json)$/.test(local))copy('assets/'+local,geodata+'/'+local);
}
const notices=[mobile+'NOTICES.txt',kit+'LICENSE',kit+'NOTICE',kit+'JavaScriptKit-LICENSE.txt',geodata+'/hills/LICENSE',geodata+'/hills/NOTICE.md'];
const credits=[];

  copy('device.css',mobile+'device.css');
  copy('device.js',mobile+'device.js');
  copy('inter',mobile+'Inter.woff2');
  if(reference) {
    const snapshot=require('../pgmaps/field-data.cjs').snapshot();
    if(snapshot)put('iea-hubs',JSON.stringify(snapshot));
    const grid=process.env.PGMAPS_LIVE_TERRAIN!=='1'&&require('../pgmaps/terrain-data.cjs').grid();
    if(grid){
      // Unpack one contiguous resource before the scene starts measuring
      // load time. Keep the renderer, decoder and coverage calculations.
      const index=[],blobs=[];
      const add=(url,mime,data)=>{index.push([url,mime,data.length]);blobs.push(data)};
      for(const [key,data] of grid)add('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+key.slice(8),'image/png',data);
      const streets=require('../pgmaps/street-data.cjs').streets();
      if(streets){
        for(const [url,data] of streets.tiles)add(url,url.endsWith('.pbf')?'application/x-protobuf':'application/json',data);
        credits.push('Cloudburst streets and water · OpenFreeMap '+streets.version+' https://openfreemap.org · © OpenMapTiles https://openmaptiles.org · © OpenStreetMap contributors, ODbL https://www.openstreetmap.org/copyright');
      }
      put('terrain:grid',Buffer.concat([Buffer.from(JSON.stringify(index)+'\n'),...blobs]));
      credits.push('Cloudburst starting area · AWS Terrain Tiles by Mapzen, zoom 11. Sources and attribution https://registry.opendata.aws/terrain-tiles/');
    }
    const guides=path.join(trial,'reference/guides');
    if(fs.existsSync(path.join(guides,'summary.json'))&&process.env.PGMAPS_LIVE_GUIDES!=='1'){
      const published=fs.readFileSync(path.join(guides,'../current-index.json'));
      const {projects}=JSON.parse(published);
      const pins=Object.values(require('../pgmaps/projects.json')).flat();
      const known=new Map(pins.map(([id,title])=>[id.slice(8),title]));
      if(projects.length!==known.size)throw Error('Check the PGMaps catalogue');
      for(const {catalog,file,revision} of projects){
        if(!known.delete(catalog.slug)||!/^[a-f0-9]{12}$/.test(revision)||
           !/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\.json$/i.test(file))throw Error('Check the PGMaps index');
        const contents=fs.readFileSync(path.join(guides,revision+'.json'));
        const checksum=require('node:crypto').createHash('sha256').update(contents).digest('hex');
        const book=JSON.parse(contents);
        if(!checksum.startsWith(revision)||book.slug!==catalog.slug||
           book.kind!==catalog.kind||!Array.isArray(book.scenes))throw Error('Wrong PGMaps definition '+file);
        put('guide:'+file+'?v='+revision,contents);
      }
      put('guide:index.json',published);
      credits.push('PGMaps · '+projects.length+' versioned project guides and catalogue. Source https://pgmaps.ahmadjalil.com/data/projects/index.json. Author credits are included in the original guides. Map tiles and online layers may change.');
    }
    const stationFile=trial+'air/stations.json';
    if(fs.existsSync(stationFile)){
      const archive=JSON.parse(read(stationFile));
      if(!archive.lastPST||!archive.credit||!Object.keys(archive.files).length)throw Error('Invalid station data');
      copy('air-history',path.join(__dirname,'air-history.js'));
      put('air-data',JSON.stringify(archive));
      credits.push(archive.credit+'\nArchive from '+archive.firstPST+' to '+archive.lastPST+' PST.');
    }
    for(const file of ['boot','graded'])put(file,require('./private-files.cjs').reference(trial+'reference',file+'.woff2'));
  }
  if(options.demos){
    if(!reference)throw Error('Use the two local visual samples with APPPATH_PRIVATE_REFERENCE=1');
    copy('pgmaps-1.0',trial+'store/pgmaps-store/bundle.js');
    for(const file of ['groceries','chats'])pack[file]=require('./private-files.cjs').reference(trial+'reference',file+'.webp').toString('base64');
    const demos=buildSync({entryPoints:[__dirname+'/compare/views.jsx'],bundle:true,minify:true,
      format:'iife',write:false,jsx:'automatic',legalComments:'inline',define:{'process.env.NODE_ENV':'"production"'}});
    put('views.js',demos.outputFiles[0].contents);
    copy('views.css',__dirname+'/compare/views.css');
  }
  const data=(key,value)=>{pack[key]=Buffer.from(JSON.stringify(value)).toString('base64');};
  const catalog=JSON.parse(read('scripts/apps/pgmaps/catalogue.json'));
  const projects=JSON.parse(read('scripts/apps/pgmaps/projects.json'));
  const screens=JSON.parse(read('scripts/apps/pgmaps/pages.json'));
  data('routes',{...screens,'Map catalogue':catalog,...projects});
  function includeNotices(){
    put('notices',[...credits,...notices.map(file=>path.basename(path.dirname(file))+' / '+path.basename(file)+'\n'+read(file))].join('\n\n'));
  }
  return {pack,put,copy,data,useModule,trial,notices,includeNotices};
};
