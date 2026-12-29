// Walk TCGer's local SwiftUI session through UIKitWeb's accessible hit
// regions and real pointer input. Only the phone's own origin is reachable.
// Run with the project pages on loopback. For example, use
// PAGES_URL=http://127.0.0.1:4683/ nice -n 10 node scripts/apps/research/walk/uikit.js
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { chromePath } from '../../../../src/runtimes/web.js';
import { tapSwift } from '../../test-binder.js';

const out=resolve(process.env.UIKIT_OUT || 'dist/new/walk/uikit');
const start=new URL('lab/tcger-ios/',process.env.PAGES_URL || 'http://127.0.0.1:4683/');
assert(['127.0.0.1','localhost','[::1]'].includes(start.hostname),'Serve the test build on loopback.');
const font=process.env.UIKIT_FONT || 'sf-pro';
const viewport={width:402,height:874};
const url='?tcger=uikit&focus=1';
const screens=[];
const checks={app:'TCGer',build:'uikit',viewport,font,visits:[],targets:[],gates:[],issues:[],failures:[],blocked:[],errors:[]};
mkdirSync(out,{recursive:true,mode:0o700});
function save(name,value) {
  const file=resolve(out,name+'.json');
  writeFileSync(file+'.next',JSON.stringify(value,null,2)+'\n',{mode:0o600});
  renameSync(file+'.next',file);
}
const browser=await chromium.launch({
  executablePath:chromePath(),args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader'],
});
const page=await browser.newPage({viewport,deviceScaleFactor:2,hasTouch:true,locale:'en-CA',colorScheme:'light'});
page.setDefaultTimeout(65000);
page.on('pageerror',e=>checks.errors.push(e.message.slice(0,160)));
page.on('response',r=>{if(r.status()>=400)checks.errors.push(r.status()+' '+new URL(r.url()).pathname)});
await page.route('**/*',r=>{
  const target=new URL(r.request().url());
  if(target.origin===start.origin || target.protocol==='data:')return r.continue();
  checks.blocked.push(target.origin);
  return r.abort();
});

let current='startup';
const label=name=>page.locator('[aria-label="'+name+'"]').first();
const visible=async(...names)=>{
  for(const name of names)await label(name).waitFor({state:'attached'});
};
// Swift's semantic buttons are transparent DOM siblings of the canvas. An
// attached accessibility label may be behind the glass tabs or keyboard.
// Verify the real pointer destination before each Swift action.
const checkTarget=async item=>{
  await item.waitFor({state:'attached'});
  const target=await item.evaluate(node=>{
    const rect=node.getBoundingClientRect();
    const x=rect.left+rect.width/2, y=rect.top+rect.height/2;
    const hit=document.elementFromPoint(x,y);
    const app=node.closest('#app');
    const throughCanvas=app?.contains(hit) && hit?.tagName==='CANVAS';
    return {
      name:node.ariaLabel,x,y,hit:hit?.tagName,
      disabled:node.matches(':disabled,[aria-disabled=true]'),
      reachable:rect.width>0 && rect.height>0 && !!(node.contains(hit)||throughCanvas)
    };
  });
  checks.targets.push(target);
  assert(target.reachable,'Obscured or offscreen control '+JSON.stringify(target));
};
const tap=async name=>{
  current='Tap '+name;
  await checkTarget(label(name));
  await tapSwift(page,page,name);
};
const tab=async name=>{
  current='Switch to '+name;
  const item=page.getByRole('tab',{name,exact:true});
  await checkTarget(item);
  await item.tap();
  await page.locator('.ap-tabs [aria-label="'+name+'"][aria-selected=true]').waitFor();
};
const labels=()=>page.locator('#app [aria-label]').evaluateAll(items=>items.map(e=>e.ariaLabel));
const gate=name=>{checks.gates.push(name);console.log('PASS',name)};
const settle=async()=>{
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  await page.waitForTimeout(520);
};

async function capture(key,title,group,steps,{required=[],selected,typing=false,note}={}){
  const id='uikit-'+key;
  current=id;
  assert.match(id,/^uikit-[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert(screens.every(entry=>entry.id!==id));
  await visible(...required);
  await settle();
  const tree=await page.locator('#app').ariaSnapshot();
  assert(/- (button|switch|checkbox) /.test(tree),'No accessible controls on '+id);
  const evidence=await page.evaluate(()=>{
    const app=document.getElementById('app');
    const surface=app.querySelector('canvas');
    const bar=document.querySelector('.ap-tabs');
    const font=document.documentElement.dataset.appFont;
    const keyboard=document.querySelector('.ap-keyboard');
    const visible=(el)=>el && !el.hidden && el.getBoundingClientRect().height>0;
    const held=bar?.dataset.iosAperture==='true';
    return {
      font,sf:Array.from(document.fonts).some(f=>f.family.includes('AppPath SF Pro')&&f.status==='loaded'),
      canvas:[surface?.width,surface?.height],width:document.documentElement.scrollWidth,
      renderer:window.__swiftuiwebGL?.using,paintErrors:window.__swiftuiwebGL?.errors||[],
      labels:Array.from(app.querySelectorAll('[aria-label]'),el=>el.ariaLabel).filter(Boolean),
      actions:Array.from(app.querySelectorAll('button[aria-label],input[aria-label],textarea[aria-label]'),el=>el.ariaLabel),
      query:app.querySelector('input[aria-label="Search cards or binders"]')?.value,
      fields:Object.fromEntries(Array.from(app.querySelectorAll('input[aria-label],textarea[aria-label]'))
        .filter(el=>['Binder Name','Description (optional)'].includes(el.ariaLabel))
        .map(el=>[el.ariaLabel,el.value])),
      keyboard:visible(keyboard)?keyboard.dataset.mode:null,
      selected:visible(bar)?bar.querySelector('[aria-selected=true]')?.ariaLabel:null,
      held,material:visible(bar)&&bar.dataset.iosSampled==='true'&&
        getComputedStyle(bar,held?'::before':null).backdropFilter.includes('url(')
    };
  });
  for(const expected of required)assert(evidence.labels.includes(expected),id+' missing '+expected);
  assert.equal(evidence.font,font);
  if(font==='sf-pro')assert(evidence.sf,'Reference face did not load');
  assert.equal(evidence.width,viewport.width);
  assert.deepEqual(evidence.canvas,[viewport.width*2,viewport.height*2]);
  assert.deepEqual(evidence.paintErrors,[]);
  assert.equal(evidence.selected,selected??null);
  if(selected)assert(evidence.material,'Missing live glass bar on '+id);
  assert.equal(evidence.keyboard,typing||null);
  assert.deepEqual(checks.blocked,[]);
  assert.deepEqual(checks.errors,[]);
  const image=id+'.png';
  const bytes=await page.screenshot({scale:'css'});
  assert.equal(bytes.readUInt32BE(16),viewport.width);
  assert.equal(bytes.readUInt32BE(20),viewport.height);
  const digest=createHash('sha256').update(bytes).digest('hex');
  assert(!checks.visits.find(v=>v.digest===digest),'Duplicate image '+id);
  writeFileSync(resolve(out,image),bytes,{mode:0o600});
  checks.visits.push({id,digest,tree,...evidence});
  screens.push({id,title,group,app:'TCGer',build:'uikit',steps,image,url,...(note?{note}:{})});
  save('checks',checks);
  console.log('OK',id);
}

const homeStats=[
  'Folder BINDERS 2',
  'Rectangle Stack Fill UNIQUE CARDS 8',
  'Square On Square TOTAL COPIES 12',
  'Dollarsign Circle Fill EST. VALUE $129.00',
];
const search='Search cards or binders';
const searchSteps=['Home','Search Cards'];
const first='First editions';
const trade='Trade binder';
const binderSteps=['Collections','New Binder'];
const demo='Weekend trades';
const note='Ready for Saturday';
const created=[...binderSteps,'Enter “'+demo+'”','Add “'+note+'”','Teal','Create'];
const twilight='Moon Twilight Magic Add';
const pick=['Add a sample card','Twilight'];
const noResults='No matching cards or binders';
const counts=async expected=>{
  await page.waitForFunction(want=>{
    const rows=Array.from(document.querySelectorAll('#app [aria-label]'),el=>el.ariaLabel);
    const seen=rows.flatMap((v,i)=>v==='−'&&rows[i+2]==='+'?[Number(rows[i+1])]:[]);
    return JSON.stringify(seen)===JSON.stringify(want);
  },expected,{timeout:8500});
};
async function wheel(y,delta) {
  await page.mouse.move(179,y);
  await page.mouse.wheel(0,delta);
  await settle();
}
async function dismiss(name) {
  await label(name).blur();
  await page.locator('.ap-keyboard').waitFor({state:'hidden'});
}
async function exerciseStats(expected){
  // Discover the live statistics rather than selecting by coordinates.
  const buttons=await page.locator('#app').getByRole('button').evaluateAll(nodes=>nodes.map(b=>b.ariaLabel));
  const stats=buttons.filter(name=>/ (BINDERS|UNIQUE CARDS|TOTAL COPIES|EST\. VALUE) /.test(name));
  assert.deepEqual(stats,expected);
  for(const entry of stats){
    await tap(entry);
    await visible('New Binder');
    if(entry===expected[0] && (await labels()).some(v=>v.includes(' 1 cards ')))
      checks.issues.push({id:'uikit-recalculated',detail:'The source preview strip says “1 cards” for a single card.'});
    assert.equal(await page.locator('.ap-tabs [aria-selected=true]').getAttribute('aria-label'),'Collections');
    await tab('Home');
    await visible('Overview');
  }
}
async function dashboard(){
  await visible('Overview',...homeStats,first,trade);
  await capture('home','Dashboard','Home',['Home'],{
    required:['Overview','Search Cards','Recent Binders',...homeStats],selected:'Home',
    note:'Two local binders hold eight different cards and twelve copies. Edits last until the app reloads.'});
  await exerciseStats(homeStats);
  gate('All four dashboard statistics open Collections');
  const before=await label(trade).boundingBox();
  await wheel(484,208);
  assert((await label(trade).boundingBox()).y<before.y-18,'Dashboard did not scroll');
  await capture('recent','Recent binders','Home',['Home','Scroll down'],{
    required:['Recent Binders',trade],selected:'Home'});
  await tap(trade);
  await counts([1,2,1]);
  await capture('trade','Trade binder','Binders',['Home','Scroll down',trade],{
    required:['Twilight','North Star','Tempest','$8.50'],selected:'Home'});
  await tap('−');
  await counts([1,2,1]);
  await page.mouse.move(6,418);
  await page.mouse.down();
  await page.mouse.move(152,421,{steps:7});
  await page.mouse.up();
  await visible('Overview');
  gate('Minimum copy count and left-edge return');
}

async function searchCards(){
  await tap('Search Cards');
  const all=['Folder First editions 8 copies Forward','Folder Trade binder 4 copies Forward'];
  await capture('search','Search cards and binders','Search',searchSteps,{
    required:[search,'My Collection',...all]});
  await tap(search);
  const input=label(search);
  const keyboard=page.locator('.ap-keyboard');
  const key=name=>keyboard.locator('button[data-key="'+name+'"]');
  await capture('search-typing','Start a search','Search',[...searchSteps,'Tap the search field'],{
    required:[search,...all],typing:'abc'});
  for(const k of ['t','w','i'])await key(k).tap();
  assert.equal(await input.inputValue(),'twi');
  await capture('search-card','Card match','Search',[...searchSteps,'Type “twi”'],{
    required:['Folder Trade binder Twilight Forward'],typing:'abc'});
  await tap('Clear search');
  assert.equal(await input.inputValue(),'');
  await visible(...all);
  await keyboard.waitFor();
  assert(await input.evaluate(e=>document.activeElement===e));
  assert.equal(await key('Insert suggestion').getAttribute('data-word'),'');
  for(const k of ['p','o','k'])await key(k).tap();
  assert.equal(await input.inputValue(),'pok');
  const e=await key('e').boundingBox();
  await page.mouse.move(e.x+e.width/2,e.y+e.height/2);
  await page.mouse.down();
  const glyph=keyboard.locator('.ap-key-preview[data-alternates=true]').getByText('é',{exact:true});
  await glyph.waitFor({timeout:6000});
  const target=await glyph.boundingBox();
  await page.mouse.move(target.x+target.width/2,target.y+target.height/2,{steps:4});
  await capture('keyboard-accents','Accented letters','Keyboard',[...searchSteps,'Type “pok”','Hold E and slide to é'],{
    required:[search],typing:'abc',note:'The desktop keyboard shows alternate letters on a long press. Phones use their own keyboard.'});
  await page.mouse.up();
  assert.equal(await input.inputValue(),'poké');
  await page.locator('#app [aria-label*="Sunburst"][aria-label*="Flame"]').waitFor({state:'attached'});
  const game=(await labels()).find(v=>v.startsWith('Folder First editions ') && v.includes('Sunburst') && v.includes('Flame'));
  assert(game,'The accented game name did not return the five matching cards');
  await capture('search-game','Search by game','Search',[...searchSteps,'Type “poké”'],{
    required:[game],typing:'abc'});
  gate('Accent selection reached Swift and matched the Pokémon cards');
  await input.fill('trade');
  await capture('search-binder','Binder name match','Search',[...searchSteps,'Type “trade”'],{
    required:[all[1]],typing:'abc'});
  assert(!(await labels()).includes(all[0]));
  await input.fill('comet');
  await capture('search-empty','No matching cards','Search',[...searchSteps,'Type “comet”'],{
    required:[noResults],typing:'abc'});
  await key('Numbers or letters').tap();
  await key('2').tap();
  assert.equal(await input.inputValue(),'comet2');
  await capture('keyboard-numbers','Numbers and punctuation','Keyboard',[...searchSteps,'Type “comet”','123','2'],{
    required:[noResults],typing:'num'});
  await key('Change layout').tap();
  await key('#').tap();
  assert.equal(await input.inputValue(),'comet2#');
  await capture('keyboard-symbols','Symbols','Keyboard',[...searchSteps,'Type “comet”','123','2','#+=','#'],{
    required:[noResults],typing:'signs'});
  await key('Emoji').tap();
  await key('😀').tap();
  assert.equal(await input.inputValue(),'comet2#😀');
  await capture('keyboard-emoji','Emoji','Keyboard',[...searchSteps,'Type “comet2#”','Emoji','😀'],{
    required:[noResults],typing:'emoji'});
  if(await keyboard.getByText('ABC',{exact:true}).count()>1)
    checks.issues.push({id:current,detail:'The simulated emoji keyboard has two keys labeled ABC.'});
  await key('Delete').tap();
  assert.equal(await input.inputValue(),'comet2#');
  gate('Numbers, symbols and single-step emoji deletion');
  await page.touchscreen.tap(205,417);
  await keyboard.waitFor({state:'hidden'});
  await tap(search);
  await keyboard.waitFor();
  await input.fill('Thunder');
  const result='Folder First editions Thunder Forward';
  await visible(result);
  await tap(result);
  await keyboard.waitFor({state:'hidden'});
  gate('Clear keeps keyboard focus. Background and result taps dismiss it.');
  await counts([2,1,3,1,1]);
  await capture('first','First editions','Binders',['Home',first],{
    required:[first,'Add card','Sunburst','Thunder','Forest','Tide','Flame'],selected:'Home'});
  for(const name of ['‹ Back','Add card','+','−']){
    const box=await label(name).boundingBox();
    assert(box.width>=43 && box.height>=43,'Undersized '+name);
  }
  await tap('+');
  await counts([3,1,3,1,1]);
  await capture('quantity','Change the number of copies','Binders',['Home',first,'Tap + beside Sunburst'],{
    required:['Sunburst','$14.00'],selected:'Home'});
  await tap('−');
  await counts([2,1,3,1,1]);
  await tap('‹ Back');
  await visible(...homeStats);
  await tap('Search Cards');
  await tap(search);
  await keyboard.waitFor();
  await tap('Cancel');
  await keyboard.waitFor({state:'hidden'});
  await visible(...homeStats);
  gate('Search result selection, stepper hit areas, copy counts and cancel');

  // Replay every distinct result exposed in the search snapshots. A
  // result can change its subtitle when a game or card matches the query.
  const results=new Map();
  for(const {query,actions} of checks.visits){
    if(query===undefined)continue;
    for(const name of actions)if(name.startsWith('Folder ') && name.endsWith(' Forward'))results.set(name,query);
  }
  for(const [name,query] of results){
    const binder=[first,trade].find(b=>name.startsWith('Folder '+b+' '));
    assert(binder,'Unrecognized local result '+name);
    await tap('Search Cards');
    await visible(search);
    if(query)await input.fill(query);
    await tap(name);
    await visible('Add card',binder);
    await tap('‹ Back');
    await visible(...homeStats);
  }
  assert.equal(results.size,4);
  gate('Every distinct captured search result reopens its binder');
}

async function settings(){
  const center=async name=>{
    const box=await page.getByRole('tab',{name,exact:true}).boundingBox();
    return [box.x+box.width/2,box.y+box.height/2];
  };
  const [x,y]=await center('Home');
  const [to]=await center('Settings');
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+(to-x)*.68,y,{steps:7});
  await page.locator('.ap-tabs[data-ios-aperture=true] .ap-tab-lens[data-held=true]').waitFor();
  await capture('tab-drag','Sliding the glass selector','Home',['Home','Press Home and drag toward Settings'],{
    required:homeStats,selected:'Home',note:'The lens lifts and follows your finger. Release it over Settings to switch tabs.'});
  assert(checks.visits.at(-1).held);
  await page.mouse.move(to,y,{steps:5});
  await page.mouse.up();
  await page.locator('.ap-tabs [aria-label=Settings][aria-selected=true]').waitFor();
  gate('The glass selector follows the pointer and commits on release');
  const toggle='Show pricing';
  await capture('settings','Settings','Settings',['Settings'],{required:[toggle],selected:'Settings'});
  assert.equal(await label(toggle).getAttribute('aria-checked'),'true');
  await tap(toggle);
  await capture('pricing-off','Hide prices','Settings',['Settings','Turn off Show pricing'],{
    required:[toggle],selected:'Settings'});
  assert.equal(await label(toggle).getAttribute('aria-checked'),'false');
  const steps=['Settings','Turn off Show pricing','Home'];
  await tab('Home');
  await capture('home-pricing-off','Dashboard without values','Settings',steps,{
    required:homeStats.slice(0,3),selected:'Home'});
  assert(!(await labels()).some(v=>v.includes('EST. VALUE')));
  await tap(first);
  await capture('details-pricing-off','Cards without prices','Settings',[...steps,first],{
    required:['Sunburst','Flame'],selected:'Home'});
  assert(!(await labels()).some(v=>v.includes('$')));
  await tab('Collections');
  await visible('New Binder');
  assert(!(await labels()).some(v=>v.includes('$')));
  await capture('collections-pricing-off','Collections without prices','Settings',[...steps.slice(0,-1),'Collections'],{
    required:['New Binder'],selected:'Collections'});
  await openCollectionCards();
  await tab('Settings');
  await tap(toggle);
  await tab('Home');
  await visible(...homeStats);
  gate('Show pricing updates the dashboard, collection list and binder details');
}

async function openCollectionCards(){
  const cards=checks.visits.at(-1).actions.filter(name=>name.includes(' Forward '));
  assert.equal(cards.length,2);
  for(const name of cards){
    const binder=[first,trade].find(b=>name.startsWith(b+' Forward '));
    assert(binder,'Unrecognized local card '+name);
    await tap(name);
    await visible('Add card',binder,binder===first?'Sunburst':'Twilight');
    await tap('‹ Back');
    await visible(...cards);
  }
}
async function collectionEditor(){
  await tab('Collections');
  const cards=['First editions Forward Sun Bolt Fill Leaf Fill Drop Fill Flame Fill Pokémon 5 cards $90.00',
    'Trade binder Forward Moon Star Cloud Magic 3 cards $39.00'];
  await capture('collections','Collections','Collections',['Collections'],{
    required:['New Binder',...cards],selected:'Collections'});
  await openCollectionCards();
  gate('Both collection cards open the corresponding binder and return to Collections');
  await tap('New Binder');
  await visible('Binder Name');
  await tap('Cancel');
  await visible(...cards);
  await tap('New Binder');
  const name='Binder Name';
  const description='Description (optional)';
  const form=[name,description,'Color','Create','Cancel'];
  await capture('create','New binder','New binder',binderSteps,{required:form});
  const palette=await page.locator('#app button[aria-label]').evaluateAll(buttons=>
    buttons.map(b=>b.ariaLabel).filter(n=>!['Create','Cancel'].includes(n)));
  assert.equal(palette.length,18);
  assert.equal(new Set(palette).size,18);
  await tap('Create');
  await visible(...form);
  await tap(name);
  await capture('create-name','Name a binder','New binder',[...binderSteps,'Tap Binder Name'],{
    required:form,typing:'abc'});
  await label(name).fill(' FIRST    editions ');
  await dismiss(name);
  const duplicate='A binder already has this name.';
  await capture('create-duplicate','Duplicate name warning','New binder',[...binderSteps,'Enter “FIRST editions”','Dismiss the keyboard'],{
    required:[...form,duplicate]});
  await tap('Create');
  await visible(...form,duplicate);
  gate('Draft cancellation, empty name and normalized duplicate rejection');
  await label(name).fill(demo);
  await tap(description);
  await page.locator('.ap-keyboard').waitFor();
  await label(description).fill(note);
  await capture('create-note','Add a description','New binder',created.slice(0,4),{
    required:form,typing:'abc'});
  await dismiss(description);
  assert.equal(await label(name).inputValue(),demo);
  assert.equal(await label(description).inputValue(),note);
  for(const color of [...palette.filter(c=>c!=='Teal'),'Teal'])await tap(color);
  await capture('create-color','Choose a binder color','New binder',created.slice(0,-1),{
    required:[...form,...palette],note:'All 18 color buttons have separate touch targets.'});
  assert(!(await labels()).includes(duplicate));
  gate('18 named color choices are reachable');
  await tap('Create');
  await capture('empty','New binder with no cards','New binder',created,{
    required:[demo,note,'No cards yet','Add a sample card'],selected:'Collections'});
  await tap('‹ Back');
  await visible(...cards);
  const empty=(await labels()).find(v=>v.startsWith(demo+' Forward') && v.includes('0 cards'));
  assert(empty,'The new binder was not added to Collections');
  await capture('collections-empty','Empty binder preview','New binder',[...created,'Back'],{
    required:[empty],selected:'Collections'});
  await tap(empty);
  await visible('No cards yet');
  gate('The new binder retained its name, description and empty state');
}

async function sampleCards(){
  await tap('Add a sample card');
  const names=['Twilight','North Star','Tempest','Sunburst','Thunder','Forest','Tide','Flame'];
  await visible(twilight);
  const choices=(await labels()).filter(name=>name.endsWith(' Add'));
  assert.equal(choices.length,names.length);
  names.forEach((name,i)=>assert(choices[i].includes(name)));
  await capture('samples','Choose a sample card','Sample cards',[...created,pick[0]],{
    required:['Cancel',...choices]});
  const finalChoice=label(choices.at(-1));
  const atRest=await finalChoice.boundingBox();
  await wheel(420,180);
  const scrolled=await finalChoice.boundingBox();
  assert(scrolled.y<atRest.y && scrolled.y+scrolled.height<viewport.height-28,'Sample picker needs bottom clearance');
  await capture('samples-scroll','End of the sample picker','Sample cards',[...created,pick[0],'Scroll down'],{
    required:['Cancel',...choices]});
  await tap('Cancel');
  await visible('No cards yet');
  await tap('Add a sample card');
  await tap(twilight);
  await counts([1]);
  const picked=[...created,...pick];
  await capture('added','Twilight in the new binder','Sample cards',picked,{
    required:[demo,note,'Twilight','$10.00'],selected:'Collections'});
  await tab('Home');
  const updated=['Folder BINDERS 3','Rectangle Stack Fill UNIQUE CARDS 9',
    'Square On Square TOTAL COPIES 13','Dollarsign Circle Fill EST. VALUE $139.00'];
  await capture('recalculated','Updated totals','Home',[...picked,'Home'],{
    required:[demo,...updated],selected:'Home'});
  await exerciseStats(updated);
  await tap(demo);
  await tap('Add card');
  await tap(twilight);
  await counts([2]);
  await capture('duplicate','A second copy','Sample cards',[...picked,'Home',demo,'Add card','Twilight'],{
    required:[demo,'Twilight','$10.00'],selected:'Home',
    note:'Choosing the same card again increases its copy count in the existing row.'});
  await tap('−');
  await counts([1]);
  gate('Picker cancellation, adding from either button, recalculation and duplicate handling');

  // Exercise the final row after scrolling and the 5+ preview in the
  // collection list. All eight choices are from the local sample set.
  for(const [index,choice] of choices.entries()){
    if(!index)continue;
    await tap('Add card');
    await visible(choice);
    const bounds=await label(choice).boundingBox();
    if(bounds.y+bounds.height>viewport.height-28)await wheel(478,210);
    await tap(choice);
    await counts(Array(index+1).fill(1));
  }
  const full=[...picked,'Home',demo,'Use Add card for each of the other seven cards'];
  await capture('all-samples','All eight sample cards','Sample cards',full,{
    required:[demo,note,'Twilight','Tempest','Thunder'],selected:'Home'});
  const bar=(await page.locator('.ap-tabs').boundingBox()).y;
  let last=await label('Flame').boundingBox();
  for(let n=0;n<5 && last.y+last.height>=bar;n++){
    await wheel(451,290);
    last=await label('Flame').boundingBox();
  }
  assert(last.y+last.height<bar && last.y>112,'The last card did not clear the tab bar at '+last.y);
  await capture('samples-end','End of the card list','Sample cards',[...full,'Scroll down'],{
    required:['Tide','Flame'],selected:'Home'});
  await tab('Collections');
  await visible('New Binder');
  const total=(await labels()).find(v=>v.startsWith(demo+' Forward')&&v.includes('8 cards')&&v.includes('$96.50'));
  assert(total?.includes('+3'),'Missing preview count or combined binder value');
  await capture('expanded-preview','More than five cards','Collections',[...full,'Collections'],{
    required:[total],selected:'Collections',note:'Five cards fit at once. Swipe the preview strip left to see the remaining count.'});
  const clip={x:32,y:206,width:338,height:80};
  const strip=()=>page.screenshot({scale:'css',clip});
  const before=await strip();
  await page.mouse.move(184,241);
  await page.mouse.wheel(168,0);
  await settle();
  if(!before.equals(await strip())){
    await capture('preview-counter','Three more cards','Collections',[...full,'Collections','Swipe the preview strip left'],{
      required:[total],selected:'Collections'});
  } else {
    checks.issues.push({id:'uikit-expanded-preview',detail:'The extra card counter did not scroll into view.'});
  }
  await tap(total);
  await visible(demo,'Add card','Flame');
  await counts(Array(8).fill(1));
  await tab('Home');
  await visible('Folder BINDERS 3','Rectangle Stack Fill UNIQUE CARDS 16',
    'Square On Square TOTAL COPIES 20','Dollarsign Circle Fill EST. VALUE $225.50');
  gate('Every sample card, end of list, preview overflow and combined binder valuation');
}

// A title or a frame hash cannot distinguish every view. Classify the seven
// Swift branches using semantic landmarks and track their state variants.
// A repeated label (for example, + on eight rows) counts only once here.
function auditCapturedActions(){
  const landmarks={Dashboard:'Overview',Collections:'Collections',Settings:'Show pricing',
    Search:search,Editor:'Binder Name',Binder:'Add card',Samples:twilight};
  const branches=Object.fromEntries(Object.keys(landmarks).map(key=>[key,[]]));
  const discovered=new Set();
  for(const {id,labels,actions} of checks.visits){
    const matched=Object.keys(landmarks).filter(k=>labels.includes(landmarks[k]));
    assert.equal(matched.length,1,'Unclassified or ambiguous state '+id);
    branches[matched[0]].push(id);
    for(const name of actions)discovered.add(name);
  }
  const tested=new Set(checks.targets.map(t=>t.name));
  const missing=[...discovered].filter(name=>!tested.has(name));
  checks.coverage={branches,distinctActionLabels:discovered.size,missing};
  for(const [name,views] of Object.entries(branches))assert(views.length,'Unvisited Swift branch '+name);
  assert.deepEqual(missing,[],'Unexercised app controls '+JSON.stringify(missing));
  gate('All seven Swift branches and '+discovered.size+' distinct captured app action labels');
}

try{
  await page.goto(start.href,{waitUntil:'domcontentloaded'});
  await dashboard();
  await searchCards();
  await settings();
  await collectionEditor();
  await sampleCards();
  // A fresh browser session must start from the fixture, never the edited
  // collection or a persisted search. No backend is part of this walk.
  current='reload';
  await page.reload({waitUntil:'domcontentloaded'});
  await visible(...homeStats);
  assert(!(await labels()).includes(demo));
  assert.deepEqual(checks.blocked,[]);
  assert.deepEqual(checks.errors,[]);
  gate('Local edits reset on reload without external requests');
  checks.uniqueAppTrees=new Set(checks.visits.map(v=>v.tree)).size;
  auditCapturedActions();
  gate(checks.targets.length+' canvas or DOM taps checked for obstruction');
  save('screens',screens);
  console.log('PASS',screens.length,'TCGer UIKitWeb screens,',checks.gates.length,'additional checks');
} catch(error){
  const visibleLabels=await labels().catch(()=>[]);
  checks.failures.push({at:current,message:error.message.slice(0,350),labels:visibleLabels});
  console.error('Failed',current,visibleLabels.slice(0,30));
  await page.screenshot({path:resolve(out,'failure.png'),scale:'css'}).catch(()=>{});
  throw error;
} finally{
  save('checks',checks);
  await browser.close();
}
