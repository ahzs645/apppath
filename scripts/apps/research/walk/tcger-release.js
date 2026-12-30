// Reproducible paths through the 320fdd0 iOS submission and its local samples.
const tabs=['Home','Collections','Sets','Wishlists','More'];
const dashboard=['Dashboard','Recent Binders','Favorites Binder','Trade Binder'];
const collections=['Binders','Search binders','Unsorted Library','Trade Binder'];
const binder=['Done','Select','Edit','Black Lotus','Search cards, sets, or codes'];
const sets=['Search sets...','Starter Deck: Kaiba','Limited Edition Alpha'];
const wishlist=['Search wishlists','Want List','Grails'];
const more=['Guides','Sealed','Settings','Scan'];

async function openMagicLotus({tap,textTap,ready,input},onFilter,onOpen){
    await tap(398,84,1100);
    await ready(['Search Cards','Search Your TCG Collection','Filters','Search for cards...','Search']);
    if(onOpen)await onOpen();
    await textTap('Magic');
    if(onFilter)await onFilter();
    await textTap('Search for cards...');
    await input('Lotus');
    await textTap('Search');
    await ready(['Search Cards','Black Lotus','#233'],['Search Your TCG Collection','Searching...']);
}

export const flows={
  async dashboard({capture,ready}){
    await ready([...tabs,...dashboard]);
    await capture('dashboard','Dashboard','Home',['Home'],[...tabs,...dashboard,/^(?:US)?\$25,155\.90$/]);
  },
  async guides({capture,tap,textTap,ready}){
    const group='Guides';
    const base=['More','Guides'];
    await tap(372,905);
    await capture('more','More tabs','More',['More'],more);
    await textTap('Guides');
    const list=['Collection Guides','The Clay Collection','Every Ditto','Crown Zenith Connected Art'];
    await capture('guides','Collection guides',group,base,list,[],
      'Guide cover images are unavailable in the offline collection.');
    for(const [id,name,count] of [['clay','The Clay Collection','224 cards'],['ditto','Every Ditto','30 cards']]){
      await textTap(name);
      await capture('guide-'+id,name,group,[...base,name],[name,count,'Install the Pokémon Catalog'],[],
        'The app requires its Pokémon catalog to search this guide. The catalog is not bundled in this build.');
      await tap(42,84);
      await ready(list);
    }
    const title='Crown Zenith Connected Art';
    const path=[...base,title];
    await textTap(title);
    await capture('guide-art',title,group,path,[title,'Curated by TCGer','Riolu','Turtwig','Add to Wishlist'],[],
      'The app uses card backs for artwork outside the sample collection.');
    await textTap('All sets');
    await capture('guide-art-sets','Filter by set',group,[...path,'All sets'],['swsh12.5gg','Riolu']);
    await tap(34,300);
    await ready(['Riolu'],['swsh12.5gg']);
    await textTap('Owned');
    await capture('guide-art-owned','Guide with no matching cards',group,[...path,'Owned'],['No Matching Cards',title],['Riolu']);
    await textTap('All');
    await ready(['Riolu']);
    await textTap('Add to Wishlist');
    await capture('guide-art-follow','Follow a guide',group,[...path,'Add to Wishlist'],
      ['Following','Added 9 curated cards to your wishlist.','Riolu']);
    await tap(42,84);
    await ready(list);
    await tap(42,84);
    await ready(more);
  },


  async sealed({capture,tap,textTap,ready,iconTap}){
    const group='Sealed products';
    const base=['More','Sealed'];
    const catalog=[...base,'Add (+)'];
    await tap(372,905);
    await ready(more);
    await textTap('Sealed');
    const inventory=['Sealed Products','Sealed Inventory','Surging Sparks Booster Box','Qty: 2'];
    await capture('sealed','Sealed inventory',group,base,inventory);
    await iconTap('plus');
    await capture('sealed-catalog','Product catalog',group,catalog,
      ['Product Catalog','Search products','Age of Overlord Booster Box',/^MSRP (?:US)?\$79\.99$/]);
    await tap(396,315);
    await capture('sealed-price','Purchase price',group,[...catalog,'Add Surging Sparks Booster Box'],
      ['Add to Inventory','Purchase Price','Cancel']);
    await textTap('Cancel');
    await ready(['Product Catalog'],['Add to Inventory']);
    await textTap('Magic');
    await capture('sealed-magic','Magic products',group,[...catalog,'Magic'],['Product Catalog',/^MSRP (?:US)?\$287\.64$/],['MSRP US$79.99','MSRP $79.99']);
    await textTap('Done');
    await ready(inventory,['Product Catalog']);
    await iconTap('barcode.viewfinder');
    await capture('sealed-scan','Barcode scanner availability',group,[...base,'Scan barcode'],
      ['Barcode Scanner Unavailable','Scan Sealed Product'],[],
      'This is the app’s own availability message. Live camera input requires compatible hardware.');
    await textTap('Cancel');
    await ready(inventory,['Scan Sealed Product']);
    await tap(42,84);
    await ready(more);
  },

};
export const gates=[
  {view:'Scanner debug captures',source:'CardScannerView.swift',reason:'Recent Debug Captures appears only with a configured server, an enabled scan mode and testing tools.'},
  {view:'Camera',source:'CardScannerView.swift',reason:'A physical camera and the on-device recognition pipeline are unavailable.'},
  {view:'Sealed barcode',source:'SealedBarcodeScannerView.swift',reason:'DataScannerViewController requires iOS hardware and permission.'},
  {view:'Guide catalog',source:'CollectionGuidesView.swift',reason:'Installed catalog required for The Clay Collection and Every Ditto.'},
  {view:'Account and server',source:'SettingsView.swift',reason:'The server setup button signs out of the local session. Sign-out, accounts, server administration and remote sync stay outside this walk.'},
  {view:'System services',source:'SettingsView.swift',reason:'No device credentials, external browsers, export destinations or file pickers used.'},
  {view:'Destructive actions',source:'SettingsView.swift',reason:'No preferences reset, cache purge or saved collection deletion was performed.'},
];

Object.assign(flows,{
  async sets({capture,tap,textTap,ready}){
    const group='Sets', base=['Sets'];
    await tap(220,904);
    await capture('sets','Sets',group,base,sets);
    await textTap('Magic');
    await capture('sets-magic','Magic sets',group,[...base,'Magic'],['Magic 2010','Double Masters'],['Starter Deck: Kaiba']);
    await textTap('All');
    await ready(sets);
    const path=[...base,'Starter Deck: Kaiba'];
    await tap(82,375);
    await capture('set-kaiba','Starter Deck: Kaiba',group,path,
      ['Search this set','Starter Deck: Kaiba','Blue-Eyes White Dragon','Select']);
    await textTap('Missing');
    await capture('set-kaiba-missing','Unowned cards',group,[...path,'Missing'],['Search this set','Missing'],['Blue-Eyes White Dragon']);
    await textTap('All');
    await ready(['Search this set','Blue-Eyes White Dragon']);
    await textTap('Select');
    await capture('set-kaiba-select','Select cards in a set',group,[...path,'Select'],['Blue-Eyes White Dragon','Done'],['Select']);
    await textTap('Done');
    await ready(['Select']);
    await tap(42,84);
    await ready(sets,['Search this set']);
  },
  async collections({capture,tap,textTap,ready,input}){
    const group='Collections',base=['Collections'];
    await tap(144,904);
    await capture('collections','Binders',group,base,[...collections,'Favorites Binder','Add']);
    await tap(110,188);
    await input('Trade','');
    await capture('collections-query','Find a binder',group,[...base,'Search binders','Type “Trade”'],['Cancel','Trade Binder',/^(?:US)?\$18\.50$/],['Favorites Binder']);
    await input('NoSuchBinder','',true);
    await capture('collections-empty','No matching binders',group,[...base,'Search binders','Type “NoSuchBinder”'],['Cancel'],['Trade Binder','Favorites Binder']);
    await tap(393,185);
    await ready(collections,['Cancel']);
    await tap(94,255);
    await capture('collections-sort','Sort binders',group,[...base,'Last Opened'],['Last Edited','Value','Card Count']);
    await tap(180,170);
    await ready(collections,['Card Count']);
    await tap(382,257);
    await capture('collections-add','Add to Collections',group,[...base,'Add'],['New Binder','New Smart Folder','Import CSV']);
    await textTap('New Smart Folder');
    await capture('smart-folder-new','New smart folder',group,[...base,'Add','New Smart Folder'],['New Smart Folder','Add Rule','Save']);
    await textTap('Add Rule');
    const path=[...base,'Add','New Smart Folder','Add Rule'];
    await capture('smart-folder-options','Smart folder rules',group,path,['Rarity','Foil Only','Save']);
    await textTap('Rarity');
    await capture('smart-folder-rules','Match rare cards',group,[...path,'Rarity'],['Rules (1)','Save']);
    await textTap('Cancel');
    await ready(collections,['Add Rule']);
  },
  async favorites({capture,tap,textTap,ready}){
    const group='Favorites Binder',base=['Collections','Favorites Binder'];
    await tap(144,904);
    await ready(collections);
    await textTap('Favorites Binder');
    await capture('binder','Favorites Binder',group,base,binder);
    await tap(276,104);
    await capture('binder-select','Select cards',group,[...base,'Select'],['Black Lotus','Cancel'],['Select','Edit']);
    await tap(30,536);
    await capture('binder-checked','Bulk actions',group,[...base,'Select','Black Lotus'],['Cancel','Move','Condition','Select All']);
    await tap(381,104);
    await ready(binder,['Select All','Cancel']);
    await tap(348,104);
    await capture('binder-edit','Edit a binder',group,[...base,'Edit'],['Save','Description','Color','Default Condition']);
    await tap(385,102);
    await ready(binder,['Save','Default Condition']);
    await tap(402,104);
    await capture('binder-add-card','Find cards to add',group,[...base,'Add (+)'],['Add Card to Binder','Cancel','Search for cards...']);
    await tap(65,104);
    await ready(binder,['Add Card to Binder']);
    await tap(211,104);
    await capture('binder-pages','Binder pages',group,[...base,'View pages'],['Page 1','Revision 1 · 9 cards','Rescan']);
    await tap(56,103);
    await ready(binder,['Favorites Binder Pages']);
    await tap(52,100);
    await ready(collections,['Done','Black Lotus']);
  },
});

Object.assign(flows,{
  async wishes({capture,tap,textTap,ready,stats,wait,closeSheet}){
    const group='Wishlists',base=['Wishlists'];
    await tap(301,904);
    await capture('wishlists','Wishlists',group,base,[...wishlist,'3/3 owned','1/1 owned']);
    await textTap('Grails');
    await capture('wishlist-grails','Grails',group,[...base,'Grails'],['Grails','1 of 1 owned','Edit']);
    await textTap('Done');
    await ready(wishlist,['Done']);
    await textTap('Want List');
    const path=[...base,'Want List'];
    const details=['Done','3 of 3 owned','Blue-Eyes White Dragon','Charizard ex'];
    await capture('wishlist-want','Want List',group,path,details);
    await textTap('Needed');
    await capture('wishlist-want-needed','All wanted cards owned',group,[...path,'Needed'],['No cards match your filter','3 of 3 owned']);
    await textTap('All');
    await ready(details);
    await textTap('Edit');
    await capture('wishlist-edit','Edit a wishlist',group,[...path,'Edit'],['Save','Description','Color']);
    await textTap('Save');
    await ready(details,['Save']);
    const actions=[...path,'Add (+)'];
    const menu=async(index,verify=false)=>{
      await wait(750);
      await tap(400,102,960);
      const s=await stats();
      const controls=['magnifyingglass','heart.badge.plus','square.stack.3d.up'];
      const items=controls.map(key=>s.icons.filter(([name])=>name==='symbol:'+key).at(-1));
      if(!items.every(Boolean))throw Error('Wishlist menu did not open.');
      if(verify){
        const labeled=s.labels.includes('Add one or more sets');
        await capture('wishlist-tools','Add cards to a wishlist',group,actions,
          labeled?['Search for cards','Add one or more sets','More bulk options']:['Edit','Needed'],
          [],labeled?'':'The toolbar menu displays three icons. From the top, they open search, set selection and bulk options.');
      }
      await tap(items[index][1],items[index][2]);
    };
    await menu(2,true);
    await capture('wishlist-bulk','Add in bulk',group,[...actions,'More bulk options'],['Cancel','Add in Bulk']);
    await textTap('Whole set');
    await capture('wishlist-whole-set','Track a whole set',group,[...actions,'More bulk options','Whole set'],['Choose a set','Add in Bulk']);
    await textTap('Cancel');
    await ready(details,['Add in Bulk']);
    await menu(1);
    await capture('wishlist-sets','Add one or more sets',group,[...actions,'Add one or more sets'],
      ['Cancel','Add Sets to Wishlist','Double Masters'],['Loading sets…']);
    await textTap('Cancel');
    await ready(details,['Add Sets to Wishlist']);
    await menu(0);
    await capture('wishlist-find','Find cards for a wishlist',group,[...actions,'Search for cards'],['Search Cards','Search Your TCG Collection']);
    await closeSheet();
    await ready(details,['Search Cards']);
    await textTap('Done');
    await ready(wishlist,['Done']);
    await tap(398,84);
    await capture('wishlist-new','New wishlist',group,[...base,'Add (+)'],['New Wishlist','Wishlist Name','Create']);
    await textTap('Cancel');
    await ready(wishlist,['New Wishlist']);
  },
});

import {settingsLinks,commonLinks} from './tcger-settings.js';

Object.assign(flows,{
  async settings(ctx){
    const {tap,textTap,ready,capture,reveal}=ctx;
    const group='Settings', path=['More','Settings'];
    const home=['Accent Color','Customize Tab Bar','Pricing Source','Transaction History'];
    await tap(372,905);
    await ready(more);
    await textTap('Settings');
    await capture('settings','Settings',group,path,home);
    const links=commonLinks(ctx);
    await settingsLinks(ctx,{'Customize Tab Bar':links['Customize Tab Bar']},{path,home});
    delete links['Customize Tab Bar'];
    await reveal('TCG Modules',{y:203,below:280});
    await capture('settings-games','Games and bundled catalogs',group,[...path,'Scroll to TCG Modules'],
      ['TCG Modules','Card Catalogs','Unavailable'],[],'The browser build includes sample cards. The full game catalogs are unavailable.');
    await reveal('Display Preferences',{y:202,below:280});
    await capture('settings-display','Display preferences',group,[...path,'Scroll to Display Preferences'],
      ['Show Pricing','Show Card Numbers','Default Game']);
    await settingsLinks(ctx,links,{path,home});
    await reveal('Storage',{y:400,below:555});
    await capture('settings-storage','Storage and export',group,[...path,'Scroll to Data & Sync'],
      ['Storage','Image Cache','Export as CSV']);
    await reveal('Version',{y:675,below:825});
    await capture('settings-about','Scanner tools and about',group,[...path,'Scroll to About'],
      ['Live Scanner Debug','About','Version']);
    await settingsLinks(ctx,{
      async 'Live Scanner Debug'(path){
        const view=['Scanner Debug','Device camera required','Scan Configuration'];
        await capture('scanner-debug','Live scanner diagnostics','Scanner',path,view,[],
          'Scanning is unavailable. This page reports the current state of the bundled scanner assets.');
        await textTap(/^View .* diagnostic checks$/);
        await capture('scanner-assets','Scanner asset checks','Scanner',[...path,'View diagnostic checks'],
          ['Bundled Assets','Done','Embedding model']);
        await textTap('Done');
        await ready(view,['Bundled Assets']);
        await reveal('Replay Extracted Recording',{y:410,below:595});
        await capture('scanner-replay','Recording and replay','Scanner',[...path,'Scroll to Recording & Replay'],
          ['Recording & Replay','Browse Reference Sets','Load Sample Recording']);
      },
      async 'Recorded Sessions'(path){
        await capture('scanner-sessions','No scanner recordings','Scanner',path,
          ['Select','Recorded Sessions',/^No recorded sessions/]);
      },
    },{path,home});
    await tap(42,84);
    await ready(more,['Accent Color']);
  },
});

Object.assign(flows,{
  async search({capture,tap,textTap,ready,closeSheet}){
    const group='Search',base=['Home','Search'];
    await tap(70,904);
    await ready(dashboard);
    await tap(398,84);
    const form=['Search Cards','Search Your TCG Collection','Filters'];
    await capture('search','Search cards',group,base,form);
    await textTap('Filters');
    const filters=[...base,'Filters'];
    const apply=['Apply','Reset','Card Number'];
    await capture('search-filters','Card filters',group,filters,[...apply,'Any Set']);
    await textTap('Any Set');
    await capture('search-sets','Filter by set',group,[...filters,'Any Set'],
      ['Search sets or codes','Limited Edition Alpha','Double Masters']);
    await textTap('Limited Edition Alpha');
    await capture('search-selected','Limited Edition Alpha',group,
      [...filters,'Any Set','Limited Edition Alpha'],[...apply,'Limited Edition Alpha'],['Search sets or codes']);
    await textTap('Apply');
    await capture('search-filtered','Active search filters',group,[...filters,'Any Set','Limited Edition Alpha','Apply'],
      ['Search Cards','Limited Edition Alpha'],['Apply']);
    await closeSheet();
    await ready(dashboard,['Search Cards']);
  },
  async searchCatalog({capture,tap,textTap,ready,input}){
    const base=['Home','Search','Magic'];
    const group='Search';
    // The Wishlist picker can draw the same labels and fields. Record
    // the Home presentation before changing the catalog filter.
    await openMagicLotus({tap,textTap,ready,input},()=>capture(
      'search-magic','Magic catalog selected',group,base,['Search Cards','Magic','Search for cards...','Filters']),
      ()=>capture('search-start','Open the catalog from Home',group,['Home','Search'],
        ['Search Cards','Search Your TCG Collection','Search for cards...','Filters','Magic']));
    const path=[...base,'Search for “Lotus”'];
    await capture('search-results','Search the release catalog',group,path,
      ['Search Cards','Black Lotus','Lotus'],['Search Your TCG Collection','Searching...']);
    await textTap('Black Lotus');
    await capture('search-add','Add Black Lotus',group,[...path,'Black Lotus'],
      ['Add Card','Cancel','Quantity: 1','Add to Wishlist']);
  },
  async cardDetails(ctx){
    const {capture,hold,textTap,ready,closeSheet}=ctx;
    const path=['Home','Search','Magic','Search for “Lotus”','Press and hold Black Lotus'];
    await openMagicLotus(ctx);
    await hold(120,491);
    await capture('search-context','Card preview actions','Search',path,
      ['Add Card','Card Details','Add to Wishlist','Close'],['Quantity: 1'],
      'The browser presents the context menu actions without the optional card preview above them.');
    await textTap('Card Details');
    await capture('search-details','Black Lotus details','Search',[...path,'Card Details'],
      ['Card Details','Done','Black Lotus','Magic: The Gathering'],['Close','Add Card'],
      'The local catalog uses a card back when the full artwork is unavailable.');
    await textTap('Done');
    await ready(['Search Cards','Black Lotus'],['Card Details']);
    await closeSheet();
    await ready(dashboard,['Search Cards']);
  },
  async binderCatalog({capture,tap,textTap,ready,input}){
    const base=['Collections','Favorites Binder','Add (+)','Magic','Search for “Lotus”'];
    await tap(144,904);
    await ready(collections);
    await textTap('Favorites Binder');
    await ready(binder);
    await tap(402,104,1050);
    await ready(['Add Card to Binder','Search for cards...','Search']);
    await textTap('Magic');
    await capture('binder-magic','Search Magic from Favorites','Favorites Binder',base.slice(0,-1),
      ['Add Card to Binder','Magic','Search for cards...','Search']);
    await textTap('Search for cards...');
    await input('Lotus');
    await textTap('Search');
    await capture('binder-match','Search the catalog from a binder','Favorites Binder',base,
      ['Add Card to Binder','Lotus','Black Lotus'],['Search for Cards','Searching...']);
    await textTap('Black Lotus');
    await capture('binder-matched-card','Add a matching card to Favorites','Favorites Binder',
      [...base,'Black Lotus'],['Add Card','Cancel','Quantity: 1','Add to Wishlist','Favorites Binder']);
  },
  async bulk({capture,tap,textTap,ready}){
    const base=['Collections','Favorites Binder','Select','Black Lotus'];
    const group='Favorites Binder';
    await tap(144,904);
    await ready(collections);
    await textTap('Favorites Binder');
    await ready(binder);
    await tap(276,104);
    await ready(['Cancel','Black Lotus'],['Edit']);
    await tap(30,536);
    const menu=['Move','Condition','Select All'];
    await capture('binder-bulk-selected','Actions for a selected card',group,base,[...menu,'Black Lotus']);
    await textTap('Move');
    await capture('binder-move','Move selected cards',group,[...base,'Move'],['Move Cards','Trade Binder','Cancel']);
    await textTap('Cancel');
    await ready(menu,['Move Cards']);
    await textTap('Condition');
    await capture('binder-condition','Change card condition',group,[...base,'Condition'],['Change Condition',/^Set condition for 1 card/]);
    await textTap('Cancel');
    await ready(menu,['Change Condition']);
    await tap(381,104);
    await ready(binder,['Select All','Cancel']);
    await tap(52,100);
    await ready(collections,['Done','Black Lotus']);
  },
});

Object.assign(flows,{
  async create({capture,tap,textTap,ready,field}){
    const group='Collections';
    const base=['Collections','Add'];
    const menu=['New Binder','Import CSV'];
    await tap(144,904);
    await ready(collections);
    await tap(382,257);
    await ready(menu);
    await textTap('Import CSV');
    await capture('import','Import a collection',group,[...base,'Import CSV'],
      ['Import Collection','Choose CSV file','Validate and preview'],[],
      'File selection and validation need a local CSV. This walkthrough leaves the file picker closed.');
    await textTap('Close');
    await ready(collections,['Import Collection']);
    await tap(382,257);
    await ready(menu);
    await textTap('New Binder');
    const path=[...base,'New Binder'];
    await capture('binder-new','New binder',group,path,['New Binder','Binder Name','Create']);
    await field(172,215,'River');
    await capture('binder-form','Enter a binder name',group,[...path,'Name it “River”'],['New Binder','River','Create']);
    await textTap('Create');
    const made=[...path,'Name it “River”','Create'];
    await capture('binder-created','New binder in Collections',group,made,[...collections,'River','0 cards'],['Create']);
    await textTap('River');
    const empty=['No cards in this binder yet','Add Your First Card'];
    await capture('binder-empty','Empty binder',group,[...made,'River'],empty);
    await textTap('Add Your First Card');
    await capture('binder-first-card','Find the first card',group,[...made,'River','Add Your First Card'],
      ['Add Card to Binder','Cancel','Search for cards...']);
    await textTap('Cancel');
    await ready(empty,['Add Card to Binder']);
    await tap(52,100);
    await ready(collections,['Add Your First Card']);
  },
});

Object.assign(flows,{
  async scanner({capture,tap,textTap,ready,iconTap}){
    const path=['More','Scan'],group='Scanner';
    await tap(372,905);
    await ready(more);
    await textTap('Scan');
    const idle=['Card',/^Card scanning requires a device/,'Center one card · Tap shutter'];
    const note='The browser displays the Swift scanner controls. Live camera capture and recognition require a device.';
    await capture('scanner','Card scanner',group,path,idle,[],note);
    await tap(66,94);
    await capture('scanner-games','Choose a game',group,[...path,'Game'],[...idle,'Yu-Gi-Oh!','MTG']);
    await textTap('MTG');
    await ready(['MTG',...idle],['Yu-Gi-Oh!']);
    await tap(64,824,1100);
    const picker=await ready([{label:'Binder',icon:'square.grid.3x3'}]);
    const labeled=picker.labels.includes('Binder');
    await capture('scanner-mode','Select a scanning mode',group,[...path,'Game','MTG','Card'],
      labeled?[...idle,'Binder']:[...idle,'MTG'],[],
      labeled?'':'In this browser, the picker displays icons. The grid opens the binder scanner.');
    if(labeled)await textTap('Binder');
    else await iconTap('square.grid.3x3');
    const binder=[...path,'Game','MTG','Card','Binder'];
    const mode=['Roughly fit the page · Tap to scan','Binder'];
    await capture('scanner-binder','Binder scanner',group,binder,mode,[],note);
    await tap(348,94,1080);
    // The stack icon belongs to bulk import. Only the CPU symbol or
    // Recognition Engine label identifies the engine picker.
    const menu=await ready([{label:'Recognition Engine',icon:'cpu'},
      {label:'Load Photos in Bulk',icon:'photo.stack'}]);
    const labels=menu.labels.filter(t=>['Load Photo','Demo Binder Page','Save Page Photos','Replace Photos on Retake'].includes(t));
    if(!labels.length&&!menu.icons.some(i=>i[0]==='symbol:photo.stack'))throw Error('Scanner options are unavailable');
    await capture('scanner-options','Scanner options',group,[...binder,'Options'],
      [...mode,...labels],[],'The preview shows the scanner menu. No photos are imported and the camera stays off.');
    if(menu.labels.includes('Recognition Engine'))await textTap('Recognition Engine');
    else await iconTap('cpu');
    await capture('scanner-engine','Recognition engine',group,[...binder,'Options','Recognition Engine'],
      ['Automatic','On-Device'],['Hash','Embedding'],
      'Only the choices available without a server are shown. The selected engine is unchanged.');
  },
});

Object.assign(flows,{
  async library({capture,tap,textTap,reveal,ready}){
    const group='Collections',path=['Collections'];
    await tap(144,904);
    await ready(collections);
    for(const [name,id,value] of [['Unsorted Library','library',/^(?:US)?\$13\.50$/],['Trade Binder','trade-binder',/^(?:US)?\$18\.50$/]]){
      await reveal(name,{above:208,below:764,y:485});
      await textTap(name);
      await capture(id,name,group,[...path,name],['Search cards, sets, or codes','Done','Select',value]);
      await textTap('Done');
      await ready(collections,['Done']);
    }
  },
  async copies({capture,tap,textTap,iconTap,scroll,ready}){
    const group='Favorites Binder',path=['Collections','Favorites Binder'];
    await tap(144,904);
    await ready(collections);
    await textTap('Favorites Binder');
    await ready(binder);
    await scroll(407);
    await capture('binder-middle','Card condition and tags',group,[...path,'Scroll to Charizard ex'],
      ['Charizard ex','Notes vary across copies','Tags']);
    await iconTap('chevron.down',0);
    await capture('binder-copies','Individual copies',group,[...path,'Scroll to Charizard ex','Expand copies'],
      ['Charizard ex','Copy #1','Copy #2']);
    await textTap('Done');
    await ready(collections,['Done','Black Lotus']);
  },
});

Object.assign(flows,{
  async card({capture,tap,textTap,drag,reveal,ready}){
    const group='Card details';
    const path=['Collections','Favorites Binder','Swipe right on Black Lotus'];
    await tap(144,904);
    await ready(collections);
    await reveal('Favorites Binder',{above:227,below:755});
    await textTap('Favorites Binder');
    await ready(binder);
    await drag(134,527,288,527);
    await capture('card-actions','Card actions',group,path,['Black Lotus','Edit','Move']);
    await tap(36,530,1100);
    const edit=[...path,'Edit'];
    const form=['Edit Card','Print Selection','Near Mint','English'];
    await capture('card-edit','Edit Black Lotus',group,edit,[...form,'Quantity: 1','Save']);
    await textTap('Near Mint');
    await capture('card-condition','Condition options',group,[...edit,'Condition'],[...form,'Mint','Poor','Excellent']);
    await textTap('Near Mint');
    await ready(form,['Poor']);
    await textTap('English');
    await capture('card-language','Language options',group,[...edit,'Language'],[...form,'Unspecified','Japanese']);
    await textTap('English');
    await ready(form,['Japanese']);
    await reveal('Company',{y:384,below:596});
    await capture('card-attributes','Attributes and grading',group,[...edit,'Scroll to Attributes'],
      ['Signed','Altered Art','Company','Storage Location','Notes']);
    await textTap('None');
    await capture('card-grading','Grading company',group,[...edit,'Scroll to Grading','Company'],
      ['PSA','BGS / Beckett','CGC','SGC']);
    await textTap('PSA');
    await capture('card-certificate','Certificate fields',group,[...edit,'Scroll to Grading','Company','PSA'],
      ['PSA','Grade (e.g., 10, 9.5)','Certificate Number'],['CGC']);
    await reveal('Create new tag',{below:845,y:770});
    await capture('card-tags','Notes and tags',group,[...edit,'Scroll to Grading','Company','PSA','Scroll to Tags'],
      ['Tags','Create new tag','Needs Grading']);
    await textTap('Cancel');
    await ready(binder,['Edit Card']);
    await textTap('Done');
    await ready(collections,['Done','Black Lotus']);
  },
  async cardPrint(ctx){
    // SelectPrintSheet dismisses itself for a single catalog edition.
    const edit=await editReleaseRow(ctx,{card:'Lightning Bolt',marker:'Condition: EX',
      offset:407,actionId:'card-print-actions',scrollId:'card-print-row'});
    await ctx.capture('card-edition','Edit Lightning Bolt','Card details',edit,
      ['Edit Card','Print Selection','Print','Magic 2010']);
    await ctx.tap(398,501,1450);
    const picker=['Select a Print','Use This Print','Magic 2010','Double Masters'];
    selectedPrinting(await ctx.ready(picker),'Magic 2010');
    await ctx.capture('card-print-start','Current printing of Lightning Bolt','Card details',
      [...edit,'Print'],picker,[],'The picker opened from Edit Card with Magic 2010 selected.');
    // Select the other printing, verify its checkmark and leave Save alone.
    await ctx.textTap('Double Masters');
    const state=await ctx.ready(picker);
    selectedPrinting(state,'Double Masters');
    await ctx.capture('card-print','Print selection','Card details',[...edit,'Print','Double Masters'],
      picker,[],'The second printing is selected in the editor. The change is not saved.');
  },
});

Object.assign(flows,{
  async selection({capture,tap,textTap,ready}){
    const group='Sets',base=['Sets','Starter Deck: Kaiba'];
    const detail=['Search this set','Blue-Eyes White Dragon'];
    await tap(220,904);
    await ready(sets);
    await tap(82,375);
    await ready([...detail,'Select']);
    await textTap('Select');
    await ready([...detail,'Done'],['Select']);
    await tap(98,466);
    const path=[...base,'Select','Blue-Eyes White Dragon'];
    const chosen=['Add 1 selected to binder','Add 1 selected to wishlist'];
    await capture('set-checked','Selected card actions',group,path,chosen);
    await textTap('Add 1 selected to binder');
    await capture('set-choose-binder','Choose a destination binder',group,[...path,'Add 1 selected to binder'],
      ['Choose Binder','Cancel','Trade Binder','Favorites Binder']);
    await textTap('Cancel');
    await ready(chosen,['Choose Binder']);
    await textTap('Add 1 selected to wishlist');
    await capture('set-choose-wishlist','Choose a destination wishlist',group,[...path,'Add 1 selected to wishlist'],
      ['Add Selected To','Cancel','Choose a wishlist','Grails','Want List']);
    await textTap('Cancel');
    await ready(chosen,['Add Selected To']);
    await textTap('Done');
    await ready([...detail,'Select'],['Done']);
    await tap(98,466,1000);
    await capture('set-card','Add a card from a set',group,[...base,'Blue-Eyes White Dragon'],
      ['Add Card','Quantity: 1','Binder','Add to Wishlist']);
    await textTap('Add to Wishlist');
    await capture('set-card-wishlist','Wishlist a single card',group,[...base,'Blue-Eyes White Dragon','Add to Wishlist'],
      ['Add to Wishlist','Grails','Want List','Cancel']);
    await textTap('Cancel');
    const s=await ready(detail,['Grails','Want List']);
    if(s.labels.includes('Add Card'))await textTap('Cancel');
    await ready(detail,['Add Card','Add to Wishlist']);
    await tap(42,84);
    await ready(sets,['Search this set']);
  },
});

// Capture the default data before changes to recents or local samples. Finish
// with the scanner, which the release places in the More navigation stack.
export const order=[
  'dashboard','search','searchCatalog','cardDetails','binderCatalog','collections','favorites','bulk','copies','card','cardPrint','library',
  'sets','moreSets','setFilters','selection','setTools','setScanner','printings','wishes','settings','sealed','guides','create','scanner',
];

Object.assign(flows,{
  async setFilters({capture,tap,textTap,ready}){
    const group='Sets';
    const menu=['Sets','Filter and sort'];
    await tap(220,904);
    await ready(sets);
    await tap(42,84);
    const filters=['Started','Complete','Newest','Standard set','Master set','Closest to completion'];
    await capture('sets-filters','Progress, goals and sort order',group,menu,filters);
    await textTap('New');
    await capture('sets-empty','No new sets',group,[...menu,'New'],['No Sets Found','Search sets...'],['Newest']);
    await tap(42,84);
    await ready(filters);
    await textTap('All');
    await ready(sets,['Newest']);
    await tap(398,84,1000);
    const path=['Sets','Add (+)'];
    const opened=['Add Sets to Wishlist','Grails','Want List','Double Masters'];
    await capture('sets-wishlist','Track sets in a wishlist',group,path,[...opened,'Add 0 Sets']);
    await textTap('Double Masters');
    await capture('sets-wishlist-selected','Double Masters selected',group,[...path,'Double Masters'],[...opened,'Add 1 Set','Clear']);
    await textTap('Cancel');
    await ready(sets,['Add Sets to Wishlist']);
  },
});

Object.assign(flows,{
  async setScanner({capture,tap,textTap,iconTap,ready}){
    const scope='Starter Deck: Kaiba',option='Scan cards from this set';
    await tap(220,904);
    await ready(sets);
    await tap(82,375);
    const detail=[scope,'Search this set','Blue-Eyes White Dragon'];
    await ready(detail);
    await iconTap('ellipsis.circle');
    // Some SwiftAnywhere builds paint these two menu rows as symbols.
    // Wait for both actions so a camera icon alone cannot match the menu.
    const menu=await ready([{label:option,icon:'viewfinder'},
      {label:'Track this set in a wishlist',icon:'heart.text.square'}]);
    if(menu.labels.includes(option))await textTap(option);
    else await iconTap('viewfinder');
    // The scope pill is 117 points wide on this phone. SwiftUI truncates
    // the title even though the underlying set was verified in full.
    await capture('set-scanner','Scan a specific set','Scanner',['Sets',scope,'More (…)',option],
      [/^Scanning (?:Starter Deck.*|S…)$/,'Yu-Gi-Oh!',/^Card scanning requires a device/,'Center one card · Tap shutter'],[],
      'The scanner is limited to Starter Deck: Kaiba. The browser shows the camera preview without reading a real card.');
    await iconTap('xmark');
    await ready(detail,['Center one card · Tap shutter']);
  },
  async setTools({capture,tap,textTap,iconTap,ready}){
    const group='Sets',base=['Sets','Starter Deck: Kaiba','More (…)'];
    await tap(220,904);
    await ready(sets);
    await tap(82,375);
    const detail=['Search this set','Blue-Eyes White Dragon'];
    await ready(detail);
    await iconTap('ellipsis.circle');
    const menu=['Standard set','Master set'];
    const s=await ready(menu);
    const label='Track this set in a wishlist';
    await capture('set-menu','Set actions and completion goal',group,base,
      s.labels.includes(label)?[...menu,label]:menu,[],
      s.labels.includes(label)?'':'The camera and heart icons open scoped scanning and wishlist tracking.');
    await iconTap('heart.text.square');
    await capture('set-track','Track a whole set',group,[...base,'Track this set in a wishlist'],
      ['Track Set In','Cancel','Choose a wishlist','Grails','Want List']);
    await textTap('Cancel');
    await ready(detail,['Track Set In']);
    await tap(42,84);
    await ready(sets,['Search this set']);
  },
});


import {commonBinders,releaseBinders,editReleaseRow} from './tcger-binders.js';
const additional={...commonBinders(true),...releaseBinders};
Object.assign(flows,additional);
order.push(...Object.keys(additional));

// These paths close their overlays and leave the sample data unchanged.
export const reusable=['dashboard','search','collections','favorites','bulk','copies','card',
  'library','binderQuery','sets','setFilters','selection','setTools','sealed','printings','referenceSets'];

// Unwind only read-only inspectors with an explicit cancel path. The
// runner reloads if a dialog is missing or the Dashboard differs at all.
const inspectors=['cardPrint','moveCard','editCopy'];
reusable.push(...inspectors,'saleForm','cardDetails');
export async function prepareHome({tap,stats,textTap,ready},previous){
  if(previous==='printings'){
    await ready(['Add Card','Cancel','Quantity: 1'],[],4500);
    await textTap('Cancel');
    await ready(['Search this set','Pikachu'],['Add Card'],4500);
    await tap(42,84,960);
    await ready(['Search sets...','Surging Sparks','Promo'],['Search this set'],4500);
    await textTap('All');
    await ready(sets,[],4500);
    return;
  }
  if(previous==='referenceSets'){
    for(const markers of [['Scanner Debug','Browse Reference Sets'],['Accent Color','Customize Tab Bar'],more]){
      await tap(42,84,960);
      await ready(markers,[],4500);
    }
    return;
  }
  if(!inspectors.includes(previous))return;
  const layers=previous==='cardPrint'?['Select a Print','Edit Card']:
    previous==='editCopy'?['Select Copy']:
    (await stats()).labels.includes('Choose Binder')?['Choose Binder','Move Card']:['Move Card'];
  for(const name of layers){
    await ready([name,'Cancel'],[],4500);
    await textTap('Cancel');
    await ready([],[name],4500);
  }
  const filtered=previous==='cardPrint'||previous==='editCopy';
  await ready(filtered?['Done',previous==='cardPrint'?'Lightning Bolt':'Charizard ex']:binder,[],4500);
  await textTap('Done');
  await ready(collections,['Done','Black Lotus','Lightning Bolt','Charizard ex'],4500);
}

flows.referenceSets=async ctx=>{
  const {tap,textTap,reveal,ready,capture}=ctx;
  const path=['More','Settings','Scroll to Live Scanner Debug','Live Scanner Debug',
    'Scroll to Recording & Replay','Browse Reference Sets'];
  await tap(372,905);
  await ready(more);
  await textTap('Settings');
  await ready(['Accent Color','Customize Tab Bar']);
  await reveal('Live Scanner Debug',{y:406,below:764});
  await textTap('Live Scanner Debug');
  await ready(['Scanner Debug','Device camera required']);
  await reveal('Browse Reference Sets',{y:466,below:710});
  await textTap('Browse Reference Sets');
  await capture('scanner-references','Scanner reference sets','Scanner',path,['Reference Sets','Choose Folder…'],[],
    'This view lists local scanner fixtures. No folders are opened and no files are imported.');
};
order.push('referenceSets');

// APIs in 320fdd0 supply one Yu-Gi-Oh! set and these six additional
// sets. Check their rows and distinct card contents in the live app.
const gameSets={
  Magic:[
    ['lea','Limited Edition Alpha','Black Lotus'],
    ['m10','Magic 2010','Lightning Bolt'],
    ['2xm','Double Masters','Lightning Bolt'],
  ],
  Pokémon:[
    ['paf','Paldean Fates','Charizard ex'],
    ['pr','Promo','Pikachu'],
    ['sv','Surging Sparks','Pikachu'],
  ],
};

flows.moreSets=async({capture,tap,textTap,ready})=>{
  await tap(220,904);
  await ready(sets);
  for(const [game,entries] of Object.entries(gameSets)){
    await textTap(game,0);
    const list=['Search sets...',...entries.map(([,title])=>title)];
    await ready(list,['Starter Deck: Kaiba']);
    if(game==='Pokémon')await capture('sets-pokemon','Pokémon sets','Sets',['Sets',game],list,['Starter Deck: Kaiba']);
    for(const [code,title,card] of entries){
      await textTap(title);
      const path=['Sets',game,title],detail=['Search this set',title,card,'Select'];
      await capture('set-'+code,title,'Sets',path,detail);
      if(code==='lea'){
        await tap(393,201,930);
        await capture('set-sort','Sort cards in a set','Sets',[...path,'Sort cards'],
          ['Collector number','Name','Rarity']);
        await tap(38,330,870);
        await ready(detail,['Collector number']);
      }
      await tap(42,84,920);
      await ready(list,['Search this set']);
    }
  }
  await textTap('All');
  await ready(sets);
};
reusable.push('moreSets');

// The picker title and all text rows are identical before and after
// selecting a print. The checkmark must be on the foreground row.
export function selectedPrinting(state,title){
  const row=state.texts.findLast(([s,,,,i])=>i>=state.front&&s===title);
  const marks=state.icons.filter(([name,x,,i])=>
    i>=state.front&&name==='symbol:checkmark.circle.fill'&&x>320);
  if(!row||marks.length!==1||Math.abs(marks[0][2]-row[2])>=25)
    throw Error(title+' printing has no unique active checkmark');
  return row;
}

// The sample groups Lightning Bolt and Pikachu by printing, giving a
// second route distinct from opening a single-print Kaiba card.
flows.printings=async({capture,tap,textTap,ready})=>{
  await tap(220,904);
  await ready(sets);
  for(const [game,initial,other,card,id] of [
    ['Magic','Double Masters','Magic 2010','Lightning Bolt','bolt'],
    ['Pokémon','Surging Sparks','Promo','Pikachu','pikachu'],
  ]){
    await textTap(game,0);
    const list=['Search sets...',initial,other];
    await ready(list,['Starter Deck: Kaiba']);
    await textTap(initial);
    const detail=['Search this set',initial,card,'Select'];
    await ready(detail);
    await tap(98,466,1120);
    const path=['Sets',game,initial,card];
    await capture('set-printings-'+id,card+' printings','Sets',path,
      ['Select a Print','Use This Print',initial,other,'Cancel']);
    if(game==='Pokémon'){
      const printLabels=['Select a Print','Use This Print',initial,other,'Cancel'];
      selectedPrinting(await ready(printLabels),other);
      await textTap(initial);
      selectedPrinting(await ready(printLabels),initial);
      await capture('set-print-selected','Surging Sparks selected','Sets',[...path,initial],
        printLabels,[],'The checkmark moved from Promo to Surging Sparks. No card has been added.');
      await textTap('Use This Print');
      await capture('set-print-add','Add a selected printing','Sets',[...path,initial,'Use This Print'],
        ['Add Card','Quantity: 1','Add to Wishlist','Binder'],['Select a Print']);
      return;
    }
    await textTap('Cancel');
    await ready(detail,['Select a Print']);
    await tap(42,84,960);
    await ready(list,['Search this set']);
  }
};

// Check long-press independently so a missing preview cannot invalidate
// the normal selection path. No remote artwork is fetched for the test.
flows.printPreview=async({capture,tap,hold,textTap,ready})=>{
  await tap(220,904);
  await ready(sets);
  await textTap('Pokémon',0);
  await ready(['Search sets...','Surging Sparks','Promo'],['Starter Deck: Kaiba']);
  await textTap('Surging Sparks');
  await ready(['Search this set','Surging Sparks','Pikachu','Select']);
  await tap(98,466,1120);
  const picker=['Select a Print','Use This Print','Surging Sparks','Promo','Cancel'];
  const state=await ready(picker);
  selectedPrinting(state,'Promo');
  const row=state.texts.findLast(([s,,,,i])=>i>=state.front&&s==='Surging Sparks');
  if(!row||row[2]<=130||row[2]>=820)throw Error('Missing visible Surging Sparks row');
  await hold(Math.round(row[1]+row[3]/2),Math.round(row[2]));
  await capture('set-print-menu','Printing actions','Sets',
    ['Sets','Pokémon','Surging Sparks','Pikachu','Press and hold Surging Sparks'],
    ['Select this print','Close'],[],'This checks the available menu actions. The offline collection has limited card artwork.');
  await textTap('Close');
  selectedPrinting(await ready(picker,['Select this print']),'Promo');
  await textTap('Cancel');
  await ready(['Search this set','Pikachu'],['Select a Print']);
};
order.push('printPreview');

// A search with no results and a search whose results are hidden by a
// secondary filter render different views. Verify the recovery as well.
flows.emptyFilter=async ctx=>{
  const {textTap,ready,capture,input,closeSheet}=ctx;
  await openMagicLotus(ctx);
  const steps=['Home','Search','Magic','Search for “Lotus”','Filters'];
  await textTap('Filters');
  await ready(['Apply','Card Number']);
  await textTap('Card Number');
  await input('999999');
  await ready(['999999','Apply']);
  await textTap('Apply');
  await capture('search-empty-filters','No results with this card number','Search',
    [...steps,'Enter 999999 in Card Number','Apply'],
    ['Search Cards','No Cards Match These Filters','Clear Filters'],
    ['Searching...','Black Lotus','No Cards Found']);
  await textTap('Clear Filters');
  await ready(['Search Cards','Black Lotus','#233','Lotus'],['Clear Filters','Searching...','999999']);
  await closeSheet();
  await ready(dashboard,['Search Cards']);
};
flows.emptySearch=async({tap,ready,textTap,input,capture,closeSheet})=>{
  await tap(398,84,1100);
  await ready(['Search Cards','Search for cards...','Search']);
  await textTap('Magic');
  await textTap('Search for cards...');
  await input('Zzyyxx');
  await textTap('Search');
  await capture('search-no-match','No catalog matches','Search',
    ['Home','Search','Magic','Search for “Zzyyxx”'],
    ['Search Cards','Zzyyxx','No Cards Found'],['Searching...','No Cards Match These Filters','Search Your TCG Collection']);
  await closeSheet();
  await ready(dashboard,['Search Cards']);
};
flows.emptyBinder=async({tap,ready,textTap,field,capture})=>{
  await tap(144,904);
  await ready(collections);
  await textTap('Favorites Binder');
  await ready(binder);
  await field(115,159,'Zzyyxx');
  await capture('binder-no-match','No matching cards','Favorites Binder',
    ['Collections','Favorites Binder','Search for “Zzyyxx”'],
    ['Favorites Binder','Zzyyxx','No cards match your filters','Clear Filters'],['Black Lotus']);
  await textTap('Clear Filters');
  await ready(binder,['Zzyyxx','No cards match your filters']);
  await textTap('Done');
  await ready(collections,['Done']);
};
order.push('emptyFilter','emptySearch','emptyBinder');

flows.catalogMenu=async ctx=>{
  const {capture,hold,textTap,ready,closeSheet}=ctx;
  const path=['Home','Search','Magic','Search for “Lotus”','Press and hold Black Lotus','Add to Wishlist'];
  await openMagicLotus(ctx);
  await hold(120,491);
  await ready(['Add Card','Card Details','Add to Wishlist','Close'],['Quantity: 1']);
  await textTap('Add to Wishlist');
  await capture('search-wishlist','Add a search result to a wishlist','Search',path,
    ['Add to Wishlist','Grails','Want List','Cancel'],['Quantity: 1']);
  await textTap('Cancel');
  await ready(['Search Cards','Black Lotus','#233'],['Grails','Want List','Card Details']);
  await closeSheet();
  await ready(dashboard,['Search Cards']);
};
order.push('catalogMenu');
reusable.push('emptyFilter','emptySearch','emptyBinder');
