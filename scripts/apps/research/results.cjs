// An offline short report with no simulator runtimes or remote image URLs.
const fs=require('node:fs');
const path=require('node:path');
const trial=path.resolve(process.env.TRIAL_DIR||'dist/new');
const report=require('./review.cjs')(trial);
const privateBuild=process.env.APPPATH_PRIVATE_REFERENCE==='1';
const target=process.argv[2]||'dist/AppPath-results.html';
if(privateBuild && path.resolve(target).startsWith(path.resolve('dist/pages')+path.sep))throw Error('Keep the owner’s references outside the public site');
const examples=[
  ['TCGer dashboard','The same Swift entry point','The browser build and Linux simulator both opened the iOS project with two binders and 12 copies. Look at the title, toolbar, safe areas and tab bar. Each renderer supplies its own fonts, symbols and spacing.','iosbuilds','home'],
  ['Open binder','Favorites Binder','The app loads seven cards from its local sample repository. The two builds use different implementations of navigation bars and segmented controls. Both support the List and Grid views.','iosbuilds','favorites'],
  ['Edit binder','Editing a collection','The form uses TCGer’s own Swift code. The ports recognize bundled covers as local assets so an existing image name no longer blocks Save. New image URLs still go through the original validator.','iosbuilds','editor'],
  ['My Collection','Search for Lotus','Both searches ran against the device’s sample collection. Selecting the result led to the binder containing Black Lotus. The browser port adapts the search field.','iosbuilds','query'],
  ['Want List','Wishlists','Both ports can open the sample wishlist. These screens exercise list rows, badges, progress indicators and navigation. No live account was involved.','iosbuilds','want'],
  ['Camera','What happens on Scan','Both builds reached the scanner screen. Reading a real card requires camera hardware and the recognition models. The previews have no live camera.','iosbuilds','scan'],
  ['PGMaps reader','A stretched toolbar','The original embedded widget stretched its buttons across the story. An isolated document now keeps the widget’s styles separate from PGMaps. The reader can resize, scroll and move between chapters.','story',['Earlier preview','settled/project-example-prague'],['AppPath reader','reader/intro']],
  ['Map sheet','Native height rules in a browser','These are two positions of the same sheet. Swift resolves the detent heights. The browser handles dragging, scrolling and the map underneath.','maps',['Compact','controls/compact'],['Expanded','controls/expanded']],
  ['Rust tabs','When symbols disappear','The Rust host resolved bookmark and map in both states. The other four names were missing. Supplying eight template images filled all the positions. The host dispatches selection using the hit position.','rust',['Built-in names','android/proof/original-explore'],['Template images','android/proof/custom-explore']],
  ['Card and stop','The same controls, two runtimes','The same sequence raised the card count from one to two and marked stop 180053 as saved. This is a small interaction test separate from both applications.','tests',['isim · SwiftUI','isim/saved'],['ios-runtime · Rust','android/proof/saved']],
];
report.pictures={};
if(privateBuild){
  const store=path.resolve(process.env.STORE_EVIDENCE || path.join(trial,'store/verified'));
  const engines={Chromium:'chromium',WebKit:'webkit'};
  report.store={summary:{},typeSummary:{},views:[]};
  const screens={},labels={};
  for(const [browser,folder] of Object.entries(engines)){
    const results=JSON.parse(fs.readFileSync(path.join(store,folder,'measurements.json'),'utf8'));
    if(results.summary.screens!==10 || results.summary.regions!==45)throw Error('Incomplete store results for '+browser);
    report.store.summary[browser]=results.summary;
    screens[browser]=results.screens;
    const type=JSON.parse(fs.readFileSync(path.join(store,folder,'retina','labels.json'),'utf8'));
    if(type.summary.samples!==120 || Object.keys(type.screens).length!==10)
      throw Error('Incomplete text measurements for '+browser);
    report.store.typeSummary[browser]=type.summary;
    labels[browser]=type.screens;
  }
  for(const app of require('./compare/store.json')){
    for(const {key,title} of app.views){
      const view={key,title,name:app.name,source:app.url,engines:{}};
      for(const [browser,folder] of Object.entries(engines)){
        const metrics=screens[browser][key];
        if(!metrics)throw Error('Missing view '+key);
        const frame=JSON.parse(fs.readFileSync(path.join(store,folder,key+'.json'),'utf8'));
        if(frame.key!==key || frame.font!=='sf-pro')throw Error('Expected private SF Pro capture for '+key);
        const detail=JSON.parse(fs.readFileSync(path.join(store,folder,'retina',key+'.json'),'utf8'));
        const text=labels[browser][key];
        if(detail.key!==key||detail.font!=='sf-pro'||detail.scale!==3||
           (app.id==='tcger'&&detail.backing!==3)||!text||Object.values(text).some(r=>r.scale!==3||
             !Number.isFinite(r.relativeLumaInk)||!Number.isFinite(r.relativeInk)))
          throw Error('Expected 3× SF Pro capture for '+key);
        const enlarged=picture([title,path.relative(trial,path.join(store,folder,'retina',key+'-live'))])[1];
        view.engines[browser]={...metrics,credit:frame.credit,text,enlarged,src:picture([title,
          path.relative(trial,path.join(store,folder,key+'-live'))])[1]};
      }
      report.store.views.push(view);
    }
  }
  const measured=JSON.parse(fs.readFileSync(path.join(trial,'reference/compare/measurements.json'),'utf8'));
  const webkit=JSON.parse(fs.readFileSync(path.join(trial,'reference/webkit-compare/measurements.json'),'utf8'));
  report.metrics={Chromium:measured,WebKit:webkit};
  report.fonts=[];
  for(const [label,key] of [['SF Pro Graded','.'],['SF Pro Variant','variant'],['SF Pro','boot'],['Inter','fallback']]){
    const row=[label];
    for(const folder of ['typefaces','webkit-typefaces']){
      const samples=JSON.parse(fs.readFileSync(path.join(trial,'reference',folder,key,'measurements.json'),'utf8'));
      const differences=Object.values(samples).flatMap(scene=>Object.values(scene.labels_xywh))
        .map(label=>Math.max(...label.delta_px.map(Math.abs)));
      row.push(differences.filter(n=>n<=1).length+' / '+differences.length,Math.max(...differences)+' px');
    }
    report.fonts.push(row);
  }
  for(const name of ['groceries','chats']){
    const metric=measured[name];
    const count=Object.keys(metric.labels_xywh).length;
    const title=name==='groceries'?'Groceries':'Chats';
    const focus=name==='groceries'?'Check the same title at two optical sizes and compare the keyboard.':'Scroll the rows under the glass and drag between the tabs.';
    const error=Math.max(metric.max_component_difference_px,webkit[name].max_component_difference_px);
    const copy='The '+count+' measured labels differed by at most '+error+' reference pixel'+(error===1?'':'s')+
      ' in position or size in Chromium and WebKit. '+focus+' The recording contains a still image, so the interactions are independent implementations.';
    examples.push([title+' · reference',title+' with SF Pro',copy,'glass-'+name,
      ['Reference · supplied image','reference/'+name+'.webp'],
      ['UIKitWeb · browser capture','reference/compare/'+name+'-live']]);
    picture(['UIKitWeb · WebKit','reference/webkit-compare/'+name+'-live']);
  }
  examples.push(
    ['PGMaps · Symbols','From circles to distinct symbols','The old web adapter used the same circle for 15 of the 30 map symbols. The current adapter supplies original drawings for all 30. The navigation and tab bars use the mobile project’s iOS layout.','map-maps',
      ['Earlier preview','reference/original/pgmaps-uikit-maps'],['UIKitWeb with SF Pro','reference/verified/maps']],
    ['PGMaps · Controls','Settings and navigation','The status area is separate from the toolbar. Back has a 44-point target. Dragging the selected segment moves the highlight, and a cancelled drag leaves the previous choice in place.','map-settings',
      ['Earlier preview','reference/original/pgmaps-uikit-settings'],['Interactive controls','reference/verified/settings']],
    ['TCGer · Typography','The same staged iOS views','These two builds open the same three-tab dashboard. The new one measures and draws text with the supplied variable font and samples the app canvas behind the floating tab bar.','pair',
      ['Earlier preview','reference/original/tcger-ios-dashboard'],['UIKitWeb with SF Pro','reference/tcger-ios-sf-light-402-874-1-start']],
    ['TCGer · Add a card','From empty binder to one card','In the five-tab SwiftAnywhere build, we created Card Show and searched for Lotus. Adding Black Lotus raised the dashboard count from 12 to 13. Closing and reopening the binder kept the new card.','project',
      ['Before adding a card','card-actions/empty'],['Reopened binder','card-actions/binder-reopened']],
    ['TCGer · Add to wishlist','Checking ownership','The new wishlist found the same card in the local collection. Reopening the wishlist showed one of one owned. The total in the collection stayed at 13 copies.','project',
      ['New wishlist','card-actions/wishlist-empty'],['Reopened wishlist','card-actions/wishlist-reopened']],
    ['TCGer · Compare totals','The same card on two platforms','Both tests started with 12 copies in two binders. Each created Card Show and added one Black Lotus. The Linux run also checked the saved inventory.','inventory',
      ['isim · Linux','isim/actions/add-home'],['SwiftAnywhere · Browser','card-extended/more-copies']],
    ['TCGer · Wishlist on both platforms','After closing and reopening Card Expo','The wishlist resolves against the local inventory. Linux used a fresh session. The browser added a binder card first. Neither wishlist operation changed the number of physical cards.','wishlist',
      ['isim · Linux','isim/actions/wish-one-reopened'],['SwiftAnywhere · Browser','card-actions/wishlist-reopened']]
  );
}
function picture([label,key]){
  const webp=key.endsWith('.webp');
  const file=path.resolve(trial,webp?key:key+'.png');
  const bytes=webp ? require('./private-files.cjs').reference(path.dirname(file),path.basename(file)) : fs.readFileSync(file);
  if(webp ? bytes.subarray(8,12).toString()!=='WEBP' : bytes.subarray(1,4).toString()!=='PNG')throw new Error('Unexpected image '+key);
  report.pictures[key]=bytes.toString('base64');
  return [label,key];
}
report.examples=examples.map(([option,title,copy,action,left,right])=>{
  if(typeof left==='string'){
    right=['SwiftAnywhere · Browser','full-final/'+left];
    const device=process.env.DEVICE_EVIDENCE||(privateBuild?'isim/app-font':'isim/app');
    left=['isim · Linux',device+'/'+left];
  }
  return {option,title,copy,action,images:[picture(left),picture(right)]};
});
const {entries}=require('../pgmaps/inventory.cjs');
const stories=require('../views/story-titles.json');
const chapters=stories.reduce((sum,[,,list])=>sum+list.length,0);
const template=fs.readFileSync(path.join(__dirname,'results.html'),'utf8')
   .replace('__PG_ENTRIES__',String(entries))
   .replace('__PG_CHAPTERS__',String(chapters))
   .replace('__PG_MAPS__',String(stories.filter(([,,list])=>list.length).length))
   .replace('__PG_TOTAL__',String(entries+chapters+stories.length+1))
   .replaceAll('TCGer-local.html',privateBuild?'TCGer-SF.html':'TCGer-local.html');
const content=require('./private-files.cjs').reviewType(template).replace('/*__DATA__*/',()=>JSON.stringify(report).replaceAll('<','\\u003c'));
require('./private-files.cjs').write(target,content);
console.log(target,report.research.length,'comparison rows',report.examples.length,'image pairs',
 Math.round(fs.statSync(target).size/1024)+' KiB');
