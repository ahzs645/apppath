// The project's on-device QA session starts with five selected tabs
// (TCGer 33e53f5, Services/EnvironmentStore.swift). Restore *only* the
// sample frame's tab bar order to expose its remaining local destinations.
// The volatile store is private to this one frame and gone on reload.
import assert from 'node:assert/strict';
import {settingsLinks} from './tcger-settings.js';

const stock=['Home','Collections','Wishlists','Scan','Settings'];
const setup=['Settings','Customize Tab Bar','Reset to Default','Reset'];
const more=[...setup,'More'];
const layout=['Home','Collections','Scan','Sets','More'];
const preferences=['Customize Tab Bar','Accent Color'];
const sample='This uses the default tab order in the temporary sample session. Reloading restores the original five tabs.';

async function allTabs(ctx,{showPricing=false,record=false}={}){
  const {capture,tap,textTap,ready,reveal,scroll}=ctx;
  await tap(341,820);
  await ready([...stock,...preferences]);
  if(showPricing){
    const [, ,y]=await reveal('Show Pricing',{below:680});
    await tap(336,y-5,920);
    await ready(preferences);
    await scroll(-4000);
  }
  await textTap('Customize Tab Bar');
  await ready(['Tab Bar','Showing all 5 tabs.','Reset to Default']);
  await textTap('Reset to Default');
  // Only the tab customization dialog is valid here. The general Settings
  // screen has other reset options, none of which this route should touch.
  const alert=['Reset Tab Bar?','Cancel','Reset'];
  await ready(alert,['Reset All Settings']);
  if(record)await capture('tabs-order','Default tab order','Settings',setup.slice(0,-1),alert,[],sample);
  await textTap('Reset');
  await ready(layout,['Reset Tab Bar?']);
  if(record)await capture('tabs-all','Full set of tabs','Settings',setup,layout,['Reset Tab Bar?'],sample);
}

async function overflow(ctx,opts){
  await allTabs(ctx,opts);
  await ctx.tap(344,819,980);
  return await ctx.ready([...layout,'Wishlists','Settings']);
}

export async function openAnalytics(ctx){
  const s=await overflow(ctx);
  assert(s.labels.includes('Prices')&&s.labels.includes('Analytics'),'Additional price tabs are unavailable');
  await ctx.textTap('Analytics');
  return await ctx.ready(['Collection Value','Value by Game','Latest'],['Loading analytics…']);
}

const inventory=['Search inventory','Sealed Inventory','Surging Sparks Booster Box','Qty: 2'];
const products=[...more,'Sealed'];
async function openInventory(ctx){
  await overflow(ctx);
  await ctx.textTap('Sealed');
  await ctx.ready(inventory);
}

export const extended={
  async allTabs(ctx){
    const {capture,tap,textTap,ready}=ctx;
    const s=await overflow(ctx,{record:true});
    const advertised=['Guides','Sealed','Code Vault','Prices','Analytics'].filter(t=>s.labels.includes(t));
    assert(advertised.length,'No additional local destinations appeared');
    await capture('more','More tabs','More',more,['More','Wishlists','Settings',...advertised],[],sample);
    for(const [name,id,title,marker] of [
      ['Guides','guides','Collection guides','No Guides Found'],
      ['Sealed','sealed','Sealed products','Sealed Inventory'],
      ['Code Vault','codes','Code Vault','All games'],
    ]){
      if(!advertised.includes(name))continue;
      await textTap(name);
      await capture(id,title,name,[...more,name],[marker],['Loading code vault…'],
        name==='Guides'?'No guides match the installed libraries in this build. The release sample includes three guides.':'');
      await tap(42,84,950);
      await ready([...layout,...advertised]);
    }
    await tap(270,820);
    const browser=['Sets','No Sets Found'];
    await capture('sets','Sets','Sets',[...setup,'Sets'],browser,['Loading sets...'],
      'The project sample has no installed game libraries. The release build includes populated sets.');
    await tap(40,84);
    await capture('sets-filters','Progress, goals and sort order','Sets',[...setup,'Sets','Filter and sort'],
      ['Started','Complete','Newest','Standard set','Master set']);
    await tap(364,575,960);
    await ready(browser,['Newest']);
    await tap(364,84,1050);
    await capture('sets-wishlist','Track sets in a wishlist','Sets',[...setup,'Sets','Add (+)'],
      ['Add Sets to Wishlist','Cancel','No sets match your search.'],['Loading sets…']);
  },
  async developer(ctx){
    const {capture,tap,textTap,reveal,ready}=ctx;
    const path=['Settings','Scroll to About','Tap Version seven times'];
    const group='Scanner';
    await tap(341,820);
    await ready(preferences);
    await reveal('Version',{y:644,below:772});
    for(let i=0;i<7;i++)await textTap('Version');
    const tools=['Developer Tools','Live Scanner Debug','Scanner Performance','Recorded Sessions'];
    await ready(tools);
    await reveal('Live Scanner Debug',{y:235,below:364});
    await capture('developer','Developer tools','Settings',path,tools,[],
      'Seven taps on Version reveal scanner diagnostics in the temporary sample session.');
    await settingsLinks(ctx,{
      async 'Live Scanner Debug'(path){
        const home=['Scanner Debug','Device camera required','Scan Configuration'];
        await capture('scanner-debug','Live scanner diagnostics',group,path,home,[],
          'The camera and on-device model are unavailable in this browser preview.');
        await textTap(/^View .* diagnostic checks$/);
        await capture('scanner-assets','Scanner asset checks',group,[...path,'View diagnostic checks'],
          ['Scanner Assets','Done',/^\d+ diagnostic checks$/]);
        await textTap('Done');
        await ready(home,['Done']);
        await reveal('Browse Reference Sets',{y:567,below:665});
        await capture('scanner-replay','Recording and replay',group,[...path,'Scroll to Recording & Replay'],
          ['Recording & Replay','Browse Reference Sets','Replay Extracted Recording']);
        await textTap('Browse Reference Sets');
        await capture('scanner-references','Scanner reference sets',group,
          [...path,'Scroll to Recording & Replay','Browse Reference Sets'],['Reference Sets','Choose Folder…'],[],
          'The local fixture browser is empty. No files are selected.');
        await tap(42,84,960);
        await ready(['Scanner Debug','Browse Reference Sets']);
      },
      async 'Recorded Sessions'(path){
        await capture('scanner-sessions','Recorded sessions',group,path,
          ['Recorded Sessions',/^No recorded sessions/]);
      },
      async 'Scanner Performance'(path){
        await capture('scanner-performance','Scanner performance',group,path,
          ['Scanner Performance','Recognition Model','Fast Index Search']);
      },
    },{path,home:tools});
  },
};

Object.assign(extended,{
  async sealedCatalog(ctx){
    const {capture,textTap,iconTap,ready,scroll}=ctx;
    const group='Sealed products',catalog=[...products,'Add (+)'];
    await openInventory(ctx);
    await iconTap('plus');
    const header=['Product Catalog','Done','Search products'];
    const examples=['Prismatic Evolutions Booster Pack','Surging Sparks Booster Box',
      'Modern Horizons 3 Draft Booster Box','Paldean Fates Elite Trainer Box','Age of Overlord Booster Box'];
    const menu=await ready([...header,...examples],['Loading products...']);
    // Inventory rows stay in the display list below the new sheet. Restrict
    // the chosen product and its price to the foreground catalog.
    const active=menu.texts.filter(([,x,y,,i])=>i>=menu.front&&x>=0&&y>150&&y<735);
    assert(examples.every(title=>active.some(([t])=>t===title)),'Incomplete foreground product catalog');
    const title=examples[0];
    await capture('sealed-catalog','Product catalog',group,catalog,
      [...header,...examples],['Loading products...']);
    await textTap(title);
    await capture('sealed-product','Product details',group,[...catalog,title],
      ['Product Details','Quantity: 1','Add to inventory','Cancel','Add'],['Loading known contents…'],
      'This is the sample inventory form. The product is not added.');
    await scroll(294,205,709);
    const content=await ready(['Contents','Purchase price (optional)']);
    assert(content.texts.some(([t,,y,,i])=>i>=content.front&&t==='Contents'&&y>490&&y<840),
      'The product contents section is still below the sheet');
    await capture('sealed-contents','Price and box contents',group,[...catalog,title,'Scroll to Contents'],
      ['Product Details','Contents','Purchase price (optional)'],['Loading known contents…']);
  },
  async packTools(ctx){
    const {capture,iconTap,textTap,ready}=ctx;
    await openInventory(ctx);
    await iconTap('shippingbox.and.arrow.backward.fill');
    const path=[...products,'Open packs'];
    const offline=['No Packs Available','View Packs'];
    await capture('sealed-packs','Pack availability','Sealed',path,offline,[],
      'No pack sets are downloaded in the local preview. The pack selection screen is still available.');
    await textTap('View Packs');
    await capture('sealed-pack-sets','Choose a pack set','Sealed',[...path,'View Packs'],
      ['Choose a Set','Close','Search sets or packs','No Sets Found','Show All Sets'],[],
      'This is the offline list. The sample does not download or open any packs.');
    await textTap('Close');
    await ready(offline,['Choose a Set']);
    await iconTap('xmark');
    await ready(inventory,['No Packs Available']);
  },
  async sealedDetails(ctx){
    const {capture,textTap,iconTap,drag,ready}=ctx;
    const group='Sealed products';
    await openInventory(ctx);
    await textTap('Cards',0);
    await capture('sealed-cards','Set card checklist',group,[...products,'Surging Sparks Booster Box','Cards'],
      ['Close','Surging Sparks Cards','Pikachu ex','Showing 1 of 1 cards'],['Loading set cards…'],
      'This offline example lists a single card from the linked set. It uses a card back for the artwork.');
    await textTap('Close');
    await ready(inventory,['Surging Sparks Cards','Showing 1 of 1 cards']);
    await iconTap('barcode.viewfinder');
    await capture('sealed-scan','Barcode scanner availability',group,[...products,'Scan barcode'],
      ['Scan Sealed Product','Barcode Scanner Unavailable','Cancel'],[],
      'The barcode reader needs supported device hardware.');
    await textTap('Cancel');
    await ready(inventory,['Scan Sealed Product']);
    await drag(108,255,254,255);
    const path=[...products,'Swipe right on Surging Sparks Booster Box'];
    await capture('sealed-actions','Inventory actions',group,path,[...inventory,'Edit']);
    await textTap('Edit');
    await capture('sealed-edit','Edit a product',group,[...path,'Edit'],
      ['Edit Sealed Product','Quantity: 2','Notes','Cancel','Save']);
  },
  async value(ctx){
    const {capture,tap,textTap,ready,reveal}=ctx;
    const base=more;
    const analytic=[...base,'Analytics'];
    await openAnalytics(ctx);
    await capture('analytics','Collection analytics','Analytics',analytic,
      ['Collection Value','Value by Game'],['Loading analytics…']);
    await tap(364,84,1000);
    await capture('analytics-period','Choose a reporting period','Analytics',[...analytic,'Period'],
      ['7D','30D','90D','1Y']);
    await tap(35,545,950);
    await ready(['Collection Value'],['90D']);
    await reveal('Rarity Distribution',{y:240,below:460});
    await capture('analytics-rarity','Rarity distribution','Analytics',[...analytic,'Scroll to Rarity Distribution'],
      ['Rarity Distribution']);
    await reveal('Top Cards',{y:250,below:685});
    await capture('analytics-top','Highest value cards','Analytics',[...analytic,'Scroll to Top Cards'],
      ['Top Cards','Highest collection value','Black Lotus']);
    await tap(42,84,1050);
    await ready(['Prices','Analytics','More']);
    const prices=[...base,'Prices'];
    await textTap('Prices');
    await capture('prices','Prices','Prices',prices,
      ['Cost & Returns'],['Loading prices…'],
      'Values come from the local sample. Live market providers are unavailable.');
    await tap(304,84,1000);
    await capture('prices-sort','Sort tracked cards','Prices',[...prices,'Sort'],
      ['Value','Price','Owned','30d']);
    await tap(28,542,950);
    await ready(['Cost & Returns'],['30d']);
    await textTap('Cost & Returns');
    await capture('cost','Cost and returns','Prices',[...prices,'Cost & Returns'],
      ['Cost & Returns','Copies costed','Card rows missing costs']);
  },
  async codes(ctx){
    const {capture,textTap,iconTap,ready}=ctx;
    await overflow(ctx);
    const group='Code Vault';
    const path=[...more,group,'Add (+)'];
    await textTap(group);
    await ready(['All games'],['Loading code vault…']);
    await iconTap('plus');
    const menu=await ready(['Scan Printed or QR Codes','Add Codes Manually']);
    const controls=menu.icons.map(t=>t[0]);
    assert(controls.includes('symbol:keyboard'),'Manual code entry control unavailable');
    await capture('codes-options','Code entry options',group,path,['Scan Printed or QR Codes','Add Codes Manually']);
    assert(controls.includes('symbol:viewfinder'),'Code scanner option unavailable');
    await iconTap('viewfinder');
    await capture('codes-camera','Code scanner availability',group,[...path,'Scan Printed or QR Codes'],
      ['Code Scanner Unavailable'],[],
      'The browser preview cannot read printed or QR codes from a camera.');
    await iconTap('xmark');
    await ready(['All games'],['Code Scanner Unavailable']);
    await iconTap('plus');
    await iconTap('keyboard');
    await capture('codes-add','Manual code entry',group,[...path,'Add Codes Manually'],
      ['Add Codes','Cancel','Save','0 unique valid codes'],[],
      'This is the empty entry form. No redemption code is entered, copied or shared.');
  },
  async codeTools(ctx){
    const {capture,tap,textTap,iconTap,ready}=ctx;
    const group='Code Vault';
    const path=[...more,group];
    await overflow(ctx);
    await textTap(group);
    const home=[group,'All games','Unused','Used','Invalid','Shared'];
    await ready(home,['Loading code vault…']);
    await tap(304,84,1050);
    await capture('codes-filter','Filter by game or status',group,[...path,'Filter'],
      ['All Games','All','Unused','Used','Other']);
    await tap(28,672,930);
    await ready(home,['Other']);
    // Only open this sample's editor. Copy, Share, Mark As and Save have no
    // place in a read-only review.
    await tap(352,445,1000);
    const menu=await ready(['Edit','Mark As']);
    assert(menu.icons.some(i=>i[0]==='symbol:pencil'),'The sample code editor is unavailable');
    const actions=[...path,'First sample code','Actions'];
    await capture('codes-menu','Code actions',group,actions,['Edit','Mark As'],[],
      'The sample menu offers sharing, copying and status changes. This walkthrough only opens the editor.');
    await iconTap('pencil');
    await capture('codes-edit','Edit an example code',group,[...actions,'Edit'],
      ['Edit Online Code','Cancel','Save','Status'],[],
      'The editor shows a demo code. No changes are saved.');
    await textTap('Cancel');
    await ready(home,['Edit Online Code']);
  },
  async wishTools(ctx){
    const {tap,textTap,ready,iconTap,capture}=ctx;
    const group='Wishlists',base=[group,'Want List'];
    const detail=['Want List','3 of 3 owned','Black Lotus'];
    await tap(201,824);
    await ready(['Want List','Grails']);
    await textTap('Want List');
    await ready(detail);
    await textTap('Needed');
    await capture('wishlist-want-needed','All wanted cards owned',group,[...base,'Needed'],
      ['No cards match your filter','3 of 3 owned']);
    await textTap('All');
    await ready(detail);
    await textTap('Edit');
    await capture('wishlist-edit','Edit a wishlist',group,[...base,'Edit'],
      ['Save','Description','Color','Any printing counts as owned']);
    await textTap('Save');
    await ready(detail,['Save']);
    const actions=[...base,'Add (+)'];
    await tap(365,84,1000);
    const labels=['Search for cards','Add one or more sets','More bulk options'];
    const menu=await ready(labels);
    assert(menu.icons.some(i=>i[0]==='symbol:square.stack.3d.up'),'Wishlist actions unavailable');
    await capture('wishlist-tools','Add cards to a wishlist',group,actions,labels);
    await iconTap('square.stack.3d.up');
    await capture('wishlist-add-bulk','Bulk wishlist options',group,[...actions,'More bulk options'],['Cancel','Add in Bulk','Every printing']);
    await textTap('Whole set');
    await capture('wishlist-whole-set','Track a whole set',group,[...actions,'More bulk options','Whole set'],
      ['Add in Bulk',/^(Choose a set|No sets available for this game\.)$/],['Loading sets…']);
    await textTap('Cancel');
    await ready(detail,['Add in Bulk']);
    await tap(365,84,1000);
    await iconTap('heart.badge.plus');
    await capture('wishlist-sets','Add one or more sets',group,[...actions,'Add one or more sets'],
      ['Add Sets to Wishlist','Cancel'],['Loading sets…']);
  },
  async scanOptions(ctx){
    const {capture,tap,textTap,ready}=ctx;
    const path=['Scan','Options'],group='Scanner';
    await tap(270,823);
    await ready(['Card','No games']);
    await tap(310,93,1250);
    const options=['Defaults','Shared Web Session','Quick Scan','Main Camera'];
    await capture('scanner-options','Scanner options',group,path,options,[],
      'No camera or photo library is accessed.');
    await textTap('Defaults');
    await capture('scanner-defaults','Recognition defaults',group,[...path,'Defaults'],
      ['Card Recognition','Language','Printing']);
    await textTap('Language');
    await capture('scanner-languages','Recognition languages',group,[...path,'Defaults','Language'],
      ['Japanese','English']);
    await tap(72,173,980);
    await ready(['Card Recognition','Printing'],['Japanese']);
    await textTap('Printing');
    await capture('scanner-printing','Choose a printing mode',group,[...path,'Defaults','Printing'],
      ['Quick Scan','Exact Printing'],['Card Recognition']);
    await tap(72,173,980);
    await ready(['Card Recognition','Recognition Engine'],['Exact Printing']);
    await textTap('Recognition Engine');
    await capture('scanner-engine','Recognition engine',group,[...path,'Defaults','Recognition Engine'],
      ['Automatic','On-Device'],['Card Recognition','Hash','Embedding'],
      'Only the choices available without a server are shown. The selected engine is unchanged.');
  },
  async sharedSession(ctx){
    const {capture,tap,textTap,ready}=ctx;
    const path=['Scan','Options','Shared Web Session'];
    await tap(270,823);
    await ready(['Card','No games']);
    await tap(310,93,1250);
    await ready(['Defaults','Shared Web Session']);
    await textTap('Shared Web Session');
    await capture('scanner-share','Shared web session','Scanner',path,
      ['Session code','Connect Session'],[],
      'The local preview has no paired web session. No code is entered and no connection is started.');
  },
  async scanModes(ctx){
    const {capture,tap,textTap,ready,reveal}=ctx;
    const group='Scanner';
    await tap(270,823);
    await ready(['Card','No games']);
    await tap(332,745,1080);
    await capture('scanner-trigger','Choose a shutter mode',group,['Scan','Tap Shutter'],
      ['Tap Shutter','Continuous']);
    await tap(180,421,930);
    await ready(['Card','Tap Shutter'],['Continuous']);
    await tap(73,746,1100);
    await capture('scanner-mode','Select a scanning mode',group,['Scan','Card'],['Card','Binder']);
    await textTap('Binder');
    await capture('scanner-binder','Binder scanner',group,['Scan','Card','Binder'],
      ['Binder',/^(Roughly fit|Fit|Center).*page/i],[],
      'The sample can display binder scanning controls. Camera input is unavailable.');
    await tap(310,93,1100);
    const path=['Scan','Card','Binder','Options'];
    await capture('scanner-binder-options','Binder scanner options',group,path,
      ['Defaults','Shared Web Session','Main Camera','Load Photos in Bulk'],['Single-card scan']);
    await reveal('Binder scans',{y:370,above:175,below:519});
    await capture('scanner-binder-photos','Binder photo settings',group,[...path,'Scroll to Binder scans'],
      ['Binder scans','Save Page Photos'],['Single-card scan'],
      'The sample displays the storage controls without opening the library or saving any photos.');
  },
});
