// Bundle already-built client code for a local, single-file HTML comparison.
// Nothing from an Apple SDK or an external simulator server is copied.
const fs = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');
const { gzipSync, crc32, inflateSync, deflateSync } = require('node:zlib');
const read = (p) => fs.readFileSync(p, 'utf8');
const target=process.argv[2]||'dist/AppPath-lab.html';
const {pack,put,copy,data,useModule,trial,notices,includeNotices}=require('./phone-bundle.cjs')(target);
if (fs.existsSync(trial+'openui/sample/AppPath.wasm.gz')) {
  useModule('openui',trial+'openui/sample/','AppPath');
  const work='.runtimes/exploration/';
  notices.push(work+'SwiftOpenUI/LICENSE',work+'SwiftOpenUI/LICENSES/Material-Symbols-Apache-2.0.txt',work+'work/openui/.build/wasm/checkouts/JavaScriptKit/LICENSE');
}
const glyphs='.runtimes/exploration/work/phosphor/package/LICENSE';
notices.push(glyphs);
pack['cacao.wasm']=fs.readFileSync(trial+'cacao.wasm.gz').toString('base64');
const cacao=buildSync({entryPoints:[__dirname+'/cacao.js'],bundle:true,minify:true,
    write:false,format:'iife',target:'es2022',legalComments:'inline'});
put('cacao.js',cacao.outputFiles[0].contents);
pack['rune.wasm']=fs.readFileSync(trial+'rune.wasm.gz').toString('base64');
const rune=buildSync({entryPoints:[__dirname+'/rune.jsx'],bundle:true,minify:true,loader:{'.css':'text'},
    write:false,format:'iife',target:'es2022',legalComments:'inline'});
put('rune.js',rune.outputFiles[0].contents);
notices.push('.runtimes/exploration/swiftui-rune-preview/LICENSE',
  'node_modules/react/LICENSE','node_modules/react-dom/LICENSE','node_modules/lucide-react/LICENSE');
notices.push('.runtimes/exploration/Cacao/LICENSE','.runtimes/exploration/Cacao/ThirdPartyLicenses.md',
    'node_modules/@bjorn3/browser_wasi_shim/LICENSE-MIT');
const su=trial+'stateui/';
pack['stateui.wasm']=fs.readFileSync(su+'sample/app.wasm.gz').toString('base64');
const state=buildSync({entryPoints:[su+'sample/stateui-web.js'],bundle:true,format:'iife',globalName:'StateUIWeb',legalComments:'inline',write:false});
put('stateui.js',state.outputFiles[0].contents);
copy('stateui.css',su+'sample/stateui-web.css');
copy('stateui.json',su+'sample/stateui.json');
notices.push(su+'LICENSE',su+'NOTICE',su+'THIRD-PARTY-NOTICES');
includeNotices();
const reader=path.resolve(require('./guide-inputs.cjs').reader);
const shots={
  'story-before':'settled/project-example-prague','story-fixed':path.join(reader,'intro'),
  'story-map':path.join(reader,'full-map'),'story-then':path.join(reader,'chapter-4'),
  'swift-home':'fromswift/TCGer','swift-cards':'fromswift3/TCGer','swift-trade':'fromswift4/TCGer',
  'swift-change':'fromswift5/TCGer','swift-colors':'swift-views/BinderColors',
  'swift-no':'swift-views/NoBinders','swift-setup':'swift-views/InitialSetup',
  'swift-probe':'fromswift2/Probe','swift-table':'tableswitch1','swift-contacts':'tableswitch2',
  'swift-bar':'tabtest/TabTest','swift-tab':'tab-icons/TabIcons',
  'swift-last':'tab-icons-final/TabIcons','swift-last-before':'tabtest-final/TabTest',
  'open-bar':'bar/explore','open-tab':'bar-icons/explore',
  'open-maps':'bar-icons/selected-maps','open-saved':'bar-icons/selected-saved',
  'open-field':'bar-icons/selected-field','open-again':'bar-icons/selected-explore',
  'open-field-before':'bar/selected-field',
  'rn-home':'my-icons/home','rn-dashboard':'my-icons/dashboard',
  'rn-binders':'my-icons/binders','rn-cards':'my-icons/cards',
  'rn-before':'my-dashboard',
  'full-library':'iosapp/library','full-list-old':'iosapp/mycollection',
  'full-before':'parity/home','full-tab-before':'parity/tabbar',
  'guest':'simuweb'
};
const devices=JSON.parse(read(trial+'isim/runtime.json'));
if(devices.states.length!==20)throw Error('Run the isim demo checks first');
for(const {id} of devices.states)shots['isim-'+id]='isim/'+id;
for(const prefix of ['original','custom']){
  for(const tab of ['explore','maps','saved','field']){
    const id=prefix+'-'+tab;
    shots['rust-'+id]='android/proof/'+id;
  }
}
for(const id of ['plus','saved','minus','reset'])shots['rust-'+id]='android/proof/'+id;
const deviceFolder=process.env.APPPATH_PRIVATE_REFERENCE==='1'?'isim/app-font/':'isim/app/';
const project=JSON.parse(read(trial+deviceFolder+'tests.json'));
const projectFrames=[...project.states,...(project.customBinder?.states??[])];
// The creation suite sometimes runs first on a fresh device. Always open
// the dashboard when the user picks the iOS project in the comparison.
projectFrames.sort((a,b)=>Number(b.id==='home')-Number(a.id==='home'));
const linuxViews=projectFrames.map(({id,title})=>['linux-'+id,title]);
for(const {id} of projectFrames)shots['linux-'+id]=deviceFolder+id;
const full = JSON.parse(read(trial+'full-final/tests.json'));
for(const {id} of full.states)shots['full-'+id]='full-final/'+id;
if (process.env.APPPATH_PRIVATE_REFERENCE === '1') {
  for(const [suite,label] of [['binder-card','Add a card'],['wishlist-card','Add to wishlist'],['wishlist-all','Add all']]){
    const session=JSON.parse(read(trial+'isim/actions/'+suite+'.json'));
    if(session.missingSymbols.length || session.saved.totalCopies!==(suite==='binder-card'?13:12))throw Error('Check saved card data for '+suite);
    for(const {id,title} of session.states){
      linuxViews.push(['linux-'+id,label+' · '+title]);
      shots['linux-'+id]='isim/actions/'+id;
    }
  }
  const appTitles={
    home:'Starting totals','new-binder':'Create Card Show',created:'Created Card Show',empty:'Empty binder',
    picker:'Add a card',result:'Find Black Lotus','choose-binder':'Choose binder',added:'Add a copy',
    inside:'Black Lotus in Card Show','more-copies':'Updated dashboard','new-wishlist':'Create Card Expo',
    'wishlist-created':'Created Card Expo','wishlist-empty':'Empty wishlist','wishlist-picker':'Find cards',
    'wishlist-query':'Search for Lotus','wishlist-success':'Black Lotus on wishlist','bulk-query':'Find Charizard',
    'bulk-result':'Add all matches','wishlist-added':'Both cards on wishlist',wishlists:'Updated wishlists',
    'wishlist-reopened':'Reopened wishlist · 2 of 2','unchanged-copies':'Physical inventory unchanged',
    'binder-reopened':'Reopened binder',repeat:'Search again',missing:'Empty results',canceled:'Cancel search',
  };
  const {states}=JSON.parse(read(trial+'card-extended/tests.json'));
  if(states.length!==Object.keys(appTitles).length)throw Error('Run test-card-actions --all-matches --empty-search');
  const routes=states.map(({id},index)=>{
    if(!appTitles[id])throw Error('No capture title for '+id);
    shots['edit-'+id]='card-extended/'+id;
    return ['edit-'+id,'Card actions · '+(index+1)+' · '+appTitles[id]];
  });
  shots['edit-one']='card-actions/wishlist-reopened';
  routes.push(['edit-one','Single card · Reopened wishlist']);
  data('app-actions',routes);
}
if(new Set(linuxViews.map(row=>row[0])).size!==linuxViews.length)throw Error('Duplicate Linux view');
data('iosproject',linuxViews);
// OpenUIKit writes uncompressed DEFLATE blocks. Recompress the pixel stream
// losslessly, preserving the original size, color type and all scanlines.
function compressPng(png){
  let begin, end;
  const chunks=[];
  for(let pos=8;pos<png.length;){
    const size=png.readUInt32BE(pos);
    const next=pos+size+12;
    if(next>png.length)throw Error('Truncated PNG');
    if(png.toString('ascii',pos+4,pos+8)==='IDAT'){
      if(end!==undefined && end!==pos)throw Error('Non-consecutive IDAT');
      begin??=pos;
      chunks.push(png.subarray(pos+8,pos+8+size));
      end=next;
    }
    pos=next;
  }
  const bytes=inflateSync(Buffer.concat(chunks));
  const compressed=deflateSync(bytes);
  const idat=Buffer.alloc(compressed.length+12);
  idat.writeUInt32BE(compressed.length);idat.write('IDAT',4);
  compressed.copy(idat,8);
  idat.writeUInt32BE(crc32(idat.subarray(4,-4)),idat.length-4);
  return Buffer.concat([png.subarray(0,begin),idat,png.subarray(end)]);
}
for(const [key,file] of Object.entries(shots)) {
  const png=fs.readFileSync(path.resolve(trial,file+'.png'));
  pack[key]=(key.startsWith('open-')?compressPng(png):png).toString('base64');
}
const frames=(name)=>Array.from(read(trial+name).matchAll(/^== (.+?) ==\n([\s\S]*?)(?=^== |(?![\s\S]))/gm),m=>[m[1],m[2].trim()]);
data('isomer',[...frames('isotc.txt'),...frames('isoactions.txt')]);
const report=require('./review.cjs')(trial);
for(const key of ['probes','behavior','research'])data(key,report[key]);
const localReference=process.env.APPPATH_PRIVATE_REFERENCE==='1';
const name=localReference?'TCGer-SF.html':'TCGer-local.html';
const sibling=path.join(path.dirname(target),name);
const companion=require('./companion-bundle.cjs')(name,fs.existsSync(sibling)?sibling:'dist/'+name);
const logic=companion+'\n'+read(__dirname+'/native.js')+'\n'+read(__dirname+'/lab.js');
const boot = read(__dirname+'/player.js');
const inventory=require('../pgmaps/inventory.cjs');
let template=read(__dirname+'/comparison.html')
  .replace('__PG_APP__',String(inventory.app))
  .replace('__PG_MAPS__',String(inventory.maps))
  .replace('__PG_PROJECTS__',String(inventory.project))
  .replaceAll('TCGer-local.html',name);
template=require('./private-files.cjs').reviewType(template);
if(localReference)template=template.replace('<!-- glass -->',
  '<p class="note"><a target="_blank" rel="noopener" href="AppPath-Glass.html">Compare with the two Reference samples</a> or read the <a href="AppPath-results.html">renderer checks</a>.</p>');
const html=template.replace('/*__LAB__*/',()=>logic).replace('/*__PLAYER__*/',()=>JSON.stringify(boot).replaceAll('<','\\u003c')).replace('/*__RESOURCES__*/',()=>JSON.stringify(pack));
require('./private-files.cjs').write(target,html);
console.log('Wrote',target,'('+Math.round(fs.statSync(target).size/1024/1024*10)/10+' MB)');
