// The project build has its own screen size, toolbar layout and sample
// data. Keep selectors and expected destinations specific to this build.
import {setSwitch,visibleSwitch} from './tcger-switch.js';
import {signature} from './tcger-graph.js';
const tabs=['Home','Collections','Wishlists','Scan','Settings'];
const dashboard=['Dashboard','Overview','Favorites Binder','Trade Binder'];
const collections=['Binders','Search binders','Favorites Binder','Trade Binder'];
const wishlist=['Want List','Grails','3/3 owned'];
const binder=['Favorites Binder','Collector','Grid','List','Black Lotus'];

export const gates=[
  {view:'Scanner debug captures',source:'ScannerSessionControls.swift',reason:'The scanner options hide Recent Debug Captures while the preview uses on-device storage without a paired server.'},
  {view:'Camera and Photos',source:'CardScannerView.swift',reason:'The browser frame cannot use physical camera capture or Photos.'},
  {view:'Account and sync',source:'SettingsView.swift',reason:'Local samples do not provide a remote account, user management, server sync or credentials.'},
  {view:'Server-only tabs',source:'Models/AppTab.swift',reason:'Decks, Trades and Activity require a TCGer server. The on-device sample has no connected server.'},
  {view:'Library Operations',source:'SettingsView.swift',reason:'Physical storage, storage audits, rapid set entry, PSA intake, cost allocation, printed identity and price provenance require an authenticated server.'},
  {view:'Record a sealed opening',source:'SealedInventoryView.swift',reason:'Recording a box opening is available on a server. The separate pack simulator can display its offline set list.'},
  {view:'Pack contents',source:'PackOpeningView.swift',reason:'Opening packs and reviewing pulls requires a downloaded set or an available remote catalog.'},
  {view:'Game features',source:'ContentView.swift',reason:'The Pokédex needs a game package that supplies the matching feature. No game package is installed here.'},
  {view:'System operations',source:'SettingsView.swift',reason:'The frame uses only sample data. External links, exports, file selection, account operations and erasing user data stay outside this walk.'},
];

export const flows={
  async dashboard({capture}){
    await capture('dashboard','Dashboard','Home',['Home'],[...tabs,...dashboard,'9','12']);
  },
  async favorites({capture,tap,textTap,ready}){
    const group='Favorites Binder',path=['Home','Favorites Binder'];
    await tap(55,822);
    await ready(dashboard);
    await tap(122,481,950);
    await capture('binder','Favorites Binder',group,path,binder);
    await tap(111,559);
    await capture('binder-list','Binder list',group,[...path,'List'],['Condition: NM','Page 1 · Pocket 5','Black Lotus']);
    await tap(304,83);
    await capture('binder-edit','Edit a binder',group,[...path,'Edit'],['Name','Description','Color','Save','Delete Binder']);
    await tap(350,84,1050);
    await ready(binder,['Save']);
    await tap(36,84);
    await ready(dashboard);
  },
  async collections({capture,tap,textTap,ready}){
    const group='Collections',path=['Collections'];
    await tap(130,824);
    await capture('collections','Binders',group,path,collections);
    await tap(38,84);
    await capture('collections-add','Add to Collections',group,[...path,'Add'],['New Binder','New Smart Folder']);
    await tap(93,96,1900);
    await capture('binder-new','New binder',group,[...path,'Add','New Binder'],['New Binder','Binder Name','Create']);
    await textTap('Cancel');
    await ready(collections,['Create']);
  },
  async create({capture,tap,textTap,ready,field,input}){
    const group='Collections';
    const path=['Collections','Add','New Binder'];
    await tap(130,824);
    await ready(collections);
    await tap(38,84);
    await ready(['New Binder']);
    await tap(93,96,1900);
    await ready(['New Binder','Binder Name','Create']);
    await field(104,198,'Card Show');
    await field(110,314,'Deck box');
    const entered=[...path,'Name it “Card Show”','Enter “Deck box” in Description'];
    await capture('binder-form','Name and describe a binder',group,entered,['Card Show','Deck box','Create']);
    await tap(343,100,1800);
    const made=[...entered,'Create'];
    await capture('binder-created','New binder in Collections',group,made,['Search binders','Card Show','0 cards'],['Create']);
    await tap(55,822);
    await ready(['Dashboard','Card Show']);
    await textTap('Card Show');
    const inside=[...made,'Home','Card Show'];
    await capture('binder-empty','Empty binder',group,inside,['Card Show','Deck box','Add Your First Card','No cards in this binder yet']);
    await textTap('Add Your First Card');
    const picker=[...inside,'Add Your First Card'];
    await capture('binder-first-card','Find the first card',group,picker,['Add Card to Binder','Search for cards...','Search']);
    await textTap('Search for cards...');
    await input('Lotus');
    await textTap('Search');
    const found=[...picker,'Search for “Lotus”'];
    await capture('binder-match','Matching card',group,found,['Add Card to Binder','Lotus','Black Lotus','#233'],['Add a Card']);
    await textTap('Black Lotus');
    await capture('binder-matched-card','Add Black Lotus',group,[...found,'Black Lotus'],['Add Card','Quantity: 1','Card Show']);
    await tap(352,98,1400);
    await ready(['Add Card to Binder','Black Lotus'],['Add Card']);
    await tap(55,97,1100);
    const added=[...found,'Black Lotus','Add','Cancel'];
    await capture('binder-added','First card added',group,added,['Card Show','Black Lotus'],['Add Card to Binder','Add Your First Card']);
    await tap(357,84,1050);
    await capture('binder-add-again','Add another card to Card Show',group,[...added,'Add (+)'],
      ['Add Card to Binder','Search for cards...','Search']);
    await textTap('Search for cards...');
    await input('NoSuchCard');
    await textTap('Search');
    await capture('binder-no-matches','No matching cards',group,[...added,'Add (+)','Search for “NoSuchCard”'],
      ['NoSuchCard','No Cards Found'],['Add a Card']);
    await tap(53,99,1100);
    await ready(['Card Show','Black Lotus'],['Add Card to Binder','No Cards Found']);
    await tap(37,84,1250);
    await capture('dashboard-updated','Updated collection totals','Home',
      [...added,'Add (+)','Search for “NoSuchCard”','Cancel','Back'],['Dashboard','Card Show','3','13']);
  },
};

Object.assign(flows,{
  async cardSwipe({capture,tap,textTap,ready,drag}){
    const base=['Home','Favorites Binder','List','Swipe right on Black Lotus'];
    await tap(122,481,980);
    await ready(binder);
    await tap(111,559,860);
    await ready(['Condition: NM','Page 1 · Pocket 5','Black Lotus']);
    await drag(174,656,318,656);
    await capture('card-actions','Edit or move a card','Favorites Binder',base,['Black Lotus','Edit','Move'],['Close']);
    await textTap('Edit');
    const edit=[...base,'Edit'];
    await capture('card-edit','Edit Black Lotus','Card details',edit,['Edit Card','Save','Cancel','Acquisition']);
    const purchase=await ready([/^(Purchased|Add purchase details)$/],['Loading…']);
    const row=purchase.labels.includes('Purchased')?'Purchased':'Add purchase details';
    await textTap(row);
    await capture('card-purchase','Purchase details','Card details',[...edit,row],
      ['Purchase Details','Purchase','Optional Reference','Cancel','Save']);
  },
  async wishes({capture,tap,textTap,ready}){
    const group='Wishlists',base=['Wishlists'];
    await tap(201,824);
    await capture('wishlists','Wishlists',group,base,wishlist);
    await tap(81,206);
    const detail=["Cards I'm looking for",'3 of 3 owned','Black Lotus','Blue-Eyes White Dragon','Charizard ex'];
    await capture('wishlist-want','Want List',group,[...base,'Want List'],detail);
    await tap(37,84,1200);
    await ready(wishlist,['3 of 3 owned']);
    await textTap('Grails');
    await capture('wishlist-grails','Grails',group,[...base,'Grails'],['Grails','1 of 1 owned']);
    await tap(37,84,1200);
    await ready(wishlist,['1 of 1 owned']);
  },
  async newWishlist({capture,tap,textTap,ready,field,input}){
    const group='Wishlists',base=['Wishlists','Add (+)'];
    await tap(201,824);
    await ready(wishlist);
    await tap(363,84,1200);
    await capture('wishlist-new','New wishlist',group,base,['New Wishlist','Wishlist Name']);
    await textTap('Wishlist Name');
    await input('Card Expo');
    await ready(['Card Expo','Create']);
    await textTap('Create');
    const made=[...base,'Name it “Card Expo”','Create'];
    await capture('wishlist-created','New wishlist saved',group,made,['Want List','Card Expo','0 cards'],['New Wishlist']);
    await textTap('Card Expo');
    const empty=[...made,'Card Expo'];
    await capture('wishlist-empty','Empty wishlist',group,empty,['Card Expo','Add Cards','No cards in this wishlist']);
    await textTap('Add Cards');
    const picker=[...empty,'Add Cards'];
    await capture('wishlist-find','Search the game catalog',group,picker,['Search Cards','Search All Cards','Search']);
    await field(95,149,'Lotus');
    await textTap('Search');
    const found=[...picker,'Search for “Lotus”'];
    await capture('wishlist-match','Matching wishlist card',group,found,['Search Cards','Black Lotus','Add All Matches']);
    await textTap('Black Lotus');
    await capture('wishlist-success','Card added to wishlist',group,[...found,'Black Lotus'],
      ['Success','Added Black Lotus to wishlist','OK'],['Add Card']);
    await textTap('OK');
    await ready(['Search Cards','Lotus'],['Success']);
    await field(90,151,'Charizard','Escape',true);
    await textTap('Search');
    const bulk=[...found,'Black Lotus','OK','Search for “Charizard”'];
    await capture('wishlist-bulk','Add all matches',group,bulk,['Charizard','Charizard ex','Add All'],['Success']);
    const toggle=await ready(['Keep Wishlist Updated']);
    const title=toggle.texts.find(([t,,,,i])=>i>=toggle.front&&t==='Keep Wishlist Updated');
    if(!title||title[2]<160||title[2]>360)throw Error('Wishlist toggle is outside the visible controls');
    await tap(354,title[2]-3);
    await textTap('Add All');
    const added=[...bulk,'Turn off Keep Wishlist Updated','Add All'];
    await capture('wishlist-bulk-added','All matches added',group,added,['Added 1 card for "Charizard".'],['Success']);
    await textTap('Done');
    await capture('wishlist-complete','Two cards tracked',group,[...added,'Done'],
      ['Card Expo','Black Lotus','2 of 2 owned','Charizard ex'],['Search Cards','Success']);
    await tap(37,84,1200);
    await ready(['Card Expo','2/2 owned','Want List'],['Search Cards']);
  },
  async search({capture,tap,ready,field}){
    const group='Search',base=['Home','Search'];
    await tap(56,822);
    await ready(dashboard);
    await tap(363,84,1900);
    await capture('search','Search cards',group,base,['Search Cards','All Cards','My Collection']);
    await tap(286,194);
    await field(76,150,'Lotus');
    await tap(363,154);
    const query=[...base,'My Collection','Search for “Lotus”'];
    await capture('search-collection','Search my collection',group,query,['Black Lotus','Lotus','Rare','#233'],
      ['Blue-Eyes White Dragon','Charizard ex']);
    await tap(97,359,1750);
    await capture('search-card','Open the matching binder',group,[...query,'Black Lotus'],['Black Lotus','Collector','List','Grid','Pages']);
    await tap(118,732,1500);
    await capture('search-details','Card details',group,[...query,'Black Lotus','Open the card in the grid'],
      ['Card Details','Black Lotus','Magic: The Gathering','Card Number','Rarity'],[],
      'The offline game catalog supplies the card back as a placeholder for unavailable front artwork.');
    await tap(349,100,1400);
    await ready(['Collector','Black Lotus'],['Card Details']);
    await tap(54,100,1500);
    const after=await ready(['Dashboard'],['Collector']);
    if(after.labels.includes('Search Cards'))await tap(54,100,1300);
    await ready(dashboard,['Search Cards','Collector']);
  },
});

export const order=['dashboard','search','filters','catalog','catalogExtras','collections','collectionTools','favorites','cardSwipe','wishes','create','newWishlist','settings','gradeScenario','currencyChoice','priceBadges','pricing','transactions','saved','scanner'];

import {commonLinks,settingsLinks} from './tcger-settings.js';

const preferences=['Customize Tab Bar','Accent Color'];
const settings=['Settings'];
const group='Settings';
Object.assign(flows,{
  // mobile-parity/maestro/ios/settings-currency.yaml restores the initial
  // USD setting. Only the sample's built-in fallback currencies are used.
  async currencyChoice(ctx){
    const {capture,textTap,ready,field,record}=ctx;
    await openSettings(ctx);
    await settingsLinks(ctx,{
      async 'Display Currency'(path){
        const home=['Display Currency','Current Display','Choose Currency'];
        const initial=[...home,'USD',/^Market values are stored in USD/];
        await ready([...initial,'Canadian Dollar']);
        // While focused the native input owns the text. End editing so the
        // Swift display list and the saved frame both contain the query.
        await field(105,138,'canadian','Escape');
        const search=[...path,'Search for “canadian”'];
        await capture('currency-search-cad','Find the Canadian dollar',group,search,
          ['canadian','Canadian Dollar',/^CAD · /],['United States Dollar']);
        await textTap('Canadian Dollar');
        const changed=[...search,'Canadian Dollar'];
        await capture('currency-cad','Canadian dollars selected',group,changed,
          [...home,'CAD'],['canadian'], 'The offline sample changes its display currency. It does not fetch a live exchange rate.');
        await field(105,138,'usd','Escape');
        await capture('currency-search-usd','Find the US dollar',group,[...changed,'Search for “usd”'],
          ['usd','United States Dollar',/^USD · /],['Canadian Dollar']);
        await textTap('United States Dollar');
        await ready(initial,['usd']);
        record.currencyRestored='USD';
      },
    },{path:settings,home:preferences});
  },
  // Follow the local pricing and layout switches in the native iOS
  // collection-price-badges test. The demo catalog prices are fixed.
  async priceBadges(ctx){
    const {capture,tap,textTap,ready,reveal}=ctx;
    const stock=['Dashboard','Overview','Favorites Binder'];
    // The scrolled title may use the smaller, elided principal label.
    const screen=[/^Favorite(?:s Binder|…)$/,'Black Lotus','Blue-Eyes White Dragon'];
    const prices=[/^(?:US)?\$25,000\.00$/,/^(?:US)?\$18\.50$/];
    const group='Favorites Binder';
    const openPricing=async()=>{
      await tap(341,820);
      await ready(preferences);
      await reveal('Show Pricing',{below:676});
      await ready(['Show Pricing','Display estimated card values']);
    };
    await ready(stock,['EST. VALUE']);
    // EnvironmentStore starts the parity session with prices off.
    // SettingsView refreshes the profile from LocalStore, whose bundled
    // sample has them on. Observe that refresh before editing the switch.
    await openPricing();
    const enabled=async()=>visibleSwitch(await ctx.stats(),'Show Pricing')?.on;
    for(let i=0;i<20&&!await enabled();i++)await ctx.wait(180);
    if(!await enabled())throw Error('The sample did not load its pricing preference');
    const pricing=['Settings','Scroll to Show Pricing'];
    await capture('price-switch','Show pricing in Settings','Settings',pricing,
      ['Show Pricing','Display estimated card values','Display Currency'],[],
      'Opening Settings loads the saved preferences of the temporary sample, including prices.');
    await tap(130,824);
    await ready(collections);
    await textTap('Favorites Binder');
    await ready([...screen,'Grid','List']);
    const path=[...pricing,'Collections',group,'Scroll to Black Lotus'];
    await reveal('Black Lotus',{y:475,above:379,below:646});
    const visiblePrices=async()=>{
      const current=await ready([...screen,...prices]);
      return prices.map(p=>{
        const hit=current.texts.find(([t,x,y,w,i])=>p.test(t)&&i>=current.front&&
          x>=0&&x+w<=current.device[0]&&y>173&&y<769);
        if(!hit)throw Error('Expected a visible card badge for '+p);
        return hit[0];
      });
    };
    const literals=await visiblePrices();
    await capture('binder-priced','Card prices in the grid',group,path,[...screen,...prices],[],
      'Prices are the fixed per-card estimates from the bundled sample.');
    await reveal('List',{y:248,above:182,below:435});
    await textTap('List');
    await ready(['Condition: NM','Page 1 · Pocket 5']);
    await reveal('Black Lotus',{y:340,above:211,below:443});
    const list=[...path,'Scroll to List','List','Scroll to Black Lotus'];
    await visiblePrices();
    await capture('binder-priced-list','Card prices in the list',group,list,
      [...screen,...prices,'Condition: NM']);
    await reveal('Grid',{y:285,above:182,below:540});
    await textTap('Grid');
    await ready(screen,['Condition: NM']);
    await openPricing();
    await setSwitch(ctx,'Show Pricing',false);
    await ready(['Show Pricing','Display estimated card values']);
    await tap(130,824);
    await ready(screen,literals);
    await reveal('Black Lotus',{y:475,above:379,below:646});
    await capture('binder-hidden','Quantities with prices hidden',group,
      [...list,'Grid','Settings','Turn off Show Pricing','Collections','Scroll to Black Lotus'],
      [...screen,'1'],literals,'The local sample is back to its initial price display setting.');
  },
  // The pinned app's mobile-parity/maestro/flows/grading-workspace.yaml
  // supplies the first three inputs and the expected positive result.
  // The two later cases follow GradingScenario.calculate in the same pin.
  async gradeScenario(ctx){
    const {capture,ready,reveal,field}=ctx;
    await openSettings(ctx);
    await settingsLinks(ctx,{
      async 'Grading planner'(path){
        const section='Grading planner';
        await ready([section,'Currency','PSA','USD','View','Decision']);
        const enter=async(label,delta,value,replace=false)=>{
          const [, ,y]=await reveal(label,{y:360,above:196,below:607});
          await field(108,y+delta,value,'Escape',replace);
          await ready([section,'View']);
        };
        await enter('Currency',46,'50');
        const raw=[...path,'Enter 50 for Raw value'];
        await reveal('Expected gain over raw',{y:337,below:477});
        await capture('grading-insufficient','Missing scenario weights',section,raw,
          [/^More data needed/,'Expected gain over raw','Priced population: 0 / 0']);
        await enter('PSA 10',23,'100');
        await enter('PSA 10',51,'1');
        const example=[...raw,'Enter 100 for PSA 10 value','Enter 1 for PSA 10 weight'];
        for(const [value,id,title,verdict] of [
          ['50','grade','Above break-even',/^Worth grading under/],
          ['100','borderline','At break-even',/^Borderline/],
          ['150','keep','Below break-even',/^Keep it raw under/],
        ]){
          if(value!=='50'){
            await enter('Currency',46,value,true);
            example.push('Change Raw value to '+value);
          }
          await reveal('Expected gain over raw',{y:337,below:477});
          await capture('grading-'+id,title,section,[...example,'Review Decision'],
            [verdict,'Expected gain over raw','Expected graded value','Priced population: 1 / 1'],[],
            'This local example assumes a single possible outcome worth USD 100 and no fees. The scenario is left unsaved.');
        }
      },
    },{path:settings,home:preferences});
  },
  async settings(ctx){
    const {capture,tap,ready,reveal}=ctx;
    await openSettings(ctx);
    await capture('settings','Settings',group,settings,preferences);
    await settingsLinks(ctx,{
      'Customize Tab Bar':commonLinks(ctx)['Customize Tab Bar'],
      async 'Grading planner'(path){
        const section='Grading planner';
        await capture('grading','Grading planner',section,path,
          ['Grading planner','Card and market data','Find Pokémon card by name']);
        // These three rows advertise a picker in the live AX tree.
        // Inspect their menus with the initial selections still intact.
        for(const [label,key,choices] of [
          ['Card language','language',['English','Japanese']],
          ['Grader','graders',['PSA','BGS','CGC','SGC','ACE','TAG','HGA','ARS']],
          ['Currency','currency',['USD','CAD','EUR','GBP']],
        ]){
          await ctx.textTap(label);
          await capture('grading-'+key,label,section,[...path,label],choices);
          await tap(23,132);
          await ready(['Grading planner',label,choices[0]],choices.slice(1));
        }
        await reveal('View',{y:206,below:390});
        await capture('grading-decision','Decision and price estimates',section,[...path,'Scroll to Decision'],
          ['Decision','Prices and scenario weights']);
        const options=['Costs','Population','History','Receipts'];
        for(const [name,marker] of [
          ['Costs',/^Costs per card/],
          ['Population','Population and scenario weights'],
          ['History','Graded sales history (USD)'],
          ['Receipts','Actual submission expenses'],
        ]){
          await reveal('View',{y:234,below:649});
          await ctx.textTap('View');
          await ready(options);
          await ctx.textTap(name);
          await capture('grading-'+name.toLowerCase(),name,section,[...path,'View',name],[marker,'View'],
            options.filter(t=>t!==name));
        }
      },
      async 'Game Store'(path){
        await capture('game-store','Game Store',group,path,['Game Store','Sealed Products','Install from URL'],[],
          'The package catalog is unavailable offline.');
        await ctx.textTap('Install from URL');
        await capture('game-package','Install from URL',group,[...path,'Install from URL'],
          ['Package URL','Install from URL','Installed Packages'],[],
          'No external address was entered or downloaded.');
        await tap(42,84);
        await ready(['Game Store','Sealed Products'],['Package URL']);
      },
      async 'Display Currency'(path){
        await capture('currency','Display currency',group,path,['Display Currency','Current Display']);
      },
    },{path:settings,home:preferences});
    await ready(preferences);
  },
});

Object.assign(flows,{
  async saved(ctx){
    const {capture,tap,textTap,reveal,ready}=ctx;
    await openSettings(ctx);
    await settingsLinks(ctx,{
      async 'Pending saves'(path){
        await capture('pending','Pending saves',group,path,['Pending saves',/^No pending saves/]);
      },
      async 'Simulation history'(path){
        await capture('simulations','Simulation history',group,path,
          ['Simulation history','No saved simulations','Simulation favorites']);
      },
      async 'Backup & Restore'(path){
        const markers=['Backup & Restore','Transfer','Recovery Points'];
        await capture('backup','Backup and restore',group,path,markers);
        await reveal('Recovery Points');
        await textTap('Recovery Points');
        const points=[...path,'Recovery Points'];
        const list=await ready(['Recovery Points',/^(No Recovery Points|Latest)$/]);
        const item=list.labels.includes('Latest')?'Latest':'No Recovery Points';
        await capture('recovery','Recovery points',group,points,['Recovery Points',item]);
        if(item==='Latest'){
          await textTap('Latest');
          await capture('recovery-detail','Recovery point details',group,[...points,'Latest'],
            ['Recovery Point','Created','Format','TCGer JSON snapshot'],[],
            'The latest sample snapshot is inspected without restoring, exporting or deleting it.');
          await tap(42,84);
          await ready(['Recovery Points','Latest']);
        }
        await tap(42,84);
        await ready(markers);
      },
    },{path:settings,home:preferences});
    await reveal('Version',{y:644,below:772});
    await capture('settings-about','About',group,['Settings','Scroll to About'],['About','Version']);
  },
  async scanner({capture,tap}){
    await tap(270,823);
    await capture('scanner','Card scanner','Scanner',['Scan'],[/^Card scanning requires a device with a camera/],[],
      'Camera access and live recognition require physical hardware.');
  },
});

Object.assign(flows,{
  async collectionTools({capture,tap,textTap,ready}){
    const group='Collections',base=['Collections'];
    await tap(130,824);
    await ready(collections);
    await tap(360,84,1100);
    const titles=['Last Opened','Last Edited','Name','Value','Card Count'];
    // capture waits for every label and a second paint. A single immediate
    // snapshot can still show the binder list underneath an opening menu.
    await capture('collections-sort','Binder list options',group,[...base,'Binder list options'],titles);
    await tap(45,421);
    await ready(collections,['Card Count']);
    for(const [label,id,markers] of [
      ['Import Collection','import',['Import source','Download CSV template']],
      ['Collection History','history',['History requires a server']],
    ]){
      await tap(38,84);
      await ready(['New Binder',label]);
      await textTap(label);
      await capture('collections-'+id,label,group,[...base,'Add',label],[label,'Close',...markers]);
      await textTap('Close');
      await ready(collections,['Close']);
    }
    await tap(38,84);
    await ready(['New Smart Folder']);
    await textTap('New Smart Folder');
    const add=[...base,'Add','New Smart Folder'];
    await capture('smart-folder-new','New smart folder',group,add,['New Smart Folder','Add Rule','Save']);
    await textTap('Add Rule');
    await capture('smart-folder-options','Smart folder rules',group,[...add,'Add Rule'],['Rarity','Foil Only','Save']);
    await textTap('Rarity');
    await capture('smart-folder-rules','Match rare cards',group,[...add,'Add Rule','Rarity'],['Rules (1)','Save']);
    await textTap('Cancel');
    const action=await ready([/^(Discard Changes|Search binders)$/]);
    if(action.labels.includes('Discard Changes')){
      await capture('smart-folder-discard','Unsaved folder rules',group,[...add,'Add Rule','Rarity','Cancel'],
        ['Discard Changes','Keep Editing']);
      await textTap('Keep Editing');
      await ready(['Add Rule','Rules (1)'],['Discard Changes']);
    }
  },
});

Object.assign(flows,{
  async pricing(ctx){
    const {capture,tap,ready}=ctx;
    await openSettings(ctx);
    await settingsLinks(ctx,{
      async 'Pricing Source'(path){
        const home=['Pricing Source','Active Source','Provider Settings'];
        await capture('pricing','Pricing source',group,path,[...home,'Best Available']);
        await settingsLinks(ctx,{
          'Price Provider':path=>capture('pricing-provider','Price provider',group,path,
            ['Price Provider','Best Available','Scryfall','JustTCG (Personal Key)']),
          async 'JustTCG Defaults'(path){
            const defaults=['Pricing Defaults','JustTCG Variant Preference','Match Each Card'];
            await capture('pricing-defaults','Pricing defaults',group,path,defaults);
            await settingsLinks(ctx,{
              Condition:path=>capture('pricing-condition','Pricing condition',group,path,
                ['Condition','Match Each Card','Near Mint','Moderately Played','Damaged']),
              Language:path=>capture('pricing-language','Pricing language',group,path,
                ['Language','Match Each Card','English','Japanese','Chinese']),
            },{path,home:defaults});
          },
          'Configured':path=>capture('pricing-setup','Best available source',group,path,
            ['Best Available','Connection','Test Best Available Source'],[],
            'The walkthrough stops before testing a live provider connection.'),
        },{path,home});
      },
    },{path:settings,home:preferences});
  },
  async transactions(ctx){
    const {capture,tap,textTap,iconTap,ready}=ctx;
    const group='Transactions';
    await openSettings(ctx);
    await settingsLinks(ctx,{
      async 'Transaction History'(path){
        const list=['Transactions','Purchases','Sales','Trades'];
        await capture('transactions','Transaction history',group,path,list);
        await iconTap('plus');
        const create=[...path,'Add (+)'];
        const sheet=['New Transaction','Quantity: 1','Payment','Platform'];
        await capture('transaction-new','New transaction',group,create,sheet);
        await textTap('Sale');
        await capture('transaction-sale','Sale proceeds and costs',group,[...create,'Sale'],
          [...sheet,'Realized Sale',/^Marketplace fees/]);
        await textTap('Cancel');
        await ready(list,['New Transaction']);
        await ctx.reveal('Sales',{y:282,below:433});
        await textTap('Sales');
        await capture('transactions-sales','Sales',group,[...path,'Scroll to Sales','Sales'],
          ['Sales','Pikachu VMAX','Mewtwo GX'],['Charizard ex']);
        await textTap('Pikachu VMAX');
        await capture('transaction-detail','Sale details',group,[...path,'Scroll to Sales','Sales','Pikachu VMAX'],
          ['Realized Sale','Fees','Done','Transaction','Pikachu VMAX']);
        await textTap('Done');
        await ready(list,['Realized Sale']);
        await textTap('Trades');
        await capture('transactions-trades','No trades recorded',group,[...path,'Scroll to Trades','Trades'],
          ['No Transactions','Trades']);
      },
    },{path:settings,home:preferences});
  },
});

// Each group can be replayed from a fresh launch. Reset only the scroll
// offset so no subsequent link relies on the previous group's position.
async function openSettings({tap,ready,scroll}){
  await tap(341,820);
  const s=await ready(preferences);
  const y=s.texts.find(t=>t[0]==='Accent Color')?.[2];
  if(y<260)await scroll(-4000);
}

Object.assign(flows,{
  async filters({capture,tap,textTap,ready}){
    const group='Search',base=['Home','Search'];
    await tap(56,822);
    await ready(dashboard);
    await tap(363,84,1450);
    await ready(['Search Cards','Search All Cards']);
    await tap(170,820,900);
    const path=[...base,'Filters'];
    const filters=['Search Filters','Card Details','Card Number','Apply','Reset'];
    await capture('search-filters','Search filters',group,path,filters);
    await textTap('Any Set');
    await capture('search-sets','Choose a set',group,[...path,'Any Set'],['Set','Any Set','Search sets or codes']);
    await tap(40,99,950);
    await ready(filters,['Search sets or codes']);
    await textTap('Apply');
    await ready(['Search Cards','Search All Cards'],['Search Filters']);
    await textTap('Done');
    await ready(dashboard,['Search Cards']);
  },
  async catalogExtras({capture,tap,textTap,iconTap,field,ready}){
    const group='Search',base=['Home','Search','All Cards'];
    await tap(363,84,1450);
    await ready(['Search Cards','Search All Cards']);
    await iconTap('dice');
    const discover=[...base,'Discover'];
    const loading=['Search All Cards','Searching...','Search Failed'];
    // Discover samples a random game set. Check the result but never
    // assume the same collector number will appear when replaying it.
    await ready([/^(No Cards Found|#\S+)$/],loading);
    await capture('search-discover','Discover cards',group,discover,
      ['Search Cards','All Cards','My Collection'],loading,
      'Discover samples a random set from the local catalog. The cards can change between visits.');
    await field(76,150,'NoSuchCard');
    await textTap('Search');
    const none=[...discover,'Search for “NoSuchCard”'];
    await capture('search-empty','No matching cards',group,none,['NoSuchCard','No Cards Found'],loading);
    await field(76,150,'Lightning Bolt','Escape',true);
    await textTap('Search');
    const found=[...none,'Search for “Lightning Bolt”'];
    await capture('search-editions','Two editions of Lightning Bolt',group,found,
      ['Lightning Bolt','#146','#117'],['No Cards Found','Searching...']);
    await tap(97,359,1450);
    const add=[...found,'First Lightning Bolt'];
    const form=['Add Card','Printing','Quantity: 1'];
    await capture('card-editions','Choose a printing',group,add,form);
    await textTap('Printing');
    await capture('card-printings','Lightning Bolt printings',group,[...add,'Printing'],
      ['Magic 2010 · 146','Double Masters 2022 · 117']);
    await tap(43,244,1000);
    await ready(form);
    await textTap('Cancel');
    await ready(['Search Cards','#146','#117'],['Add Card']);
    await textTap('Done');
    await ready(dashboard,['Search Cards']);
  },
  async catalog({capture,tap,textTap,field,ready}){
    const group='Search',base=['Home','Search'];
    await tap(56,822);
    await ready(dashboard);
    await tap(363,84,1450);
    await ready(['Search Cards','Search All Cards']);
    await field(76,150,'Lotus');
    await textTap('Search');
    const path=[...base,'All Cards','Search for “Lotus”'];
    await capture('search-all','Search all cards',group,path,['Search Cards','Black Lotus','Rare','#233']);
    await tap(97,359,1450);
    const add=[...path,'Black Lotus'];
    const form=['Add Card','Quantity: 1','Add to Wishlist'];
    const choices=/^(Unsorted Library|Favorites Binder|Trade Binder|Choose or create a binder)$/;
    const s=await ready([...form,choices]);
    const dest=s.texts.find(([label,,,,i])=>i>=s.front&&choices.test(label));
    if(!dest)throw Error('Binder picker not visible in the Add Card sheet');
    await capture('search-add','Add a catalog result',group,add,[...form,dest[0]]);
    await textTap(dest[0]);
    await capture('card-destination','Choose a binder',group,[...add,dest[0]],
      ['Choose Binder','New Binder','Trade Binder','Favorites Binder','Cancel']);
    await textTap('Cancel');
    await ready(form,['Choose Binder']);
    await textTap('Add to Wishlist');
    await capture('card-wishlist','Choose a wishlist',group,[...add,'Add to Wishlist'],
      ['Add to Wishlist','Want List','Grails','Cancel']);
    await textTap('Cancel');
    await ready(form,['Grails','Want List']);
    await textTap('Cancel');
    await ready(['Search Cards','Black Lotus'],['Add Card']);
    await textTap('Done');
    await ready(dashboard,['Search Cards']);
  },
});


import {commonBinders,projectBinders} from './tcger-binders.js';
import {extended} from './tcger-project-tabs.js';
// A normal tap on an owned result opens the filtered binder. A hold
// can open a different sheet without visiting that binder first.
export async function ownedContext({tap,hold,ready,textTap,field,capture}){
  const query=['Home','Search','My Collection','Search for “Lotus”'];
  const menu=[...query,'Press and hold Black Lotus'];
  const result=['Search Cards','My Collection','Lotus','Black Lotus','#233'];
  const away=['Open Binder','Card Details','Card Number','Collector','Grid'];
  await tap(56,822);
  await ready(dashboard);
  await tap(363,84,1750);
  await ready(['Search Cards','All Cards','My Collection']);
  await tap(286,194);
  await field(76,150,'Lotus');
  await tap(363,154);
  await ready(result,away);
  await hold(97,359);
  await capture('owned-menu','Owned card actions','Search',menu,
    ['Open Binder','Card Details'],['Card Number','Collector']);
  await textTap('Card Details');
  await capture('owned-details','Details from search','Search',[...menu,'Card Details'],
    ['Card Details','Black Lotus','Magic: The Gathering','Card Number','Done'],['Open Binder','Collector']);
  await textTap('Done');
  await ready(result,away);
  await hold(97,359);
  await ready(['Open Binder','Card Details'],['Card Number','Collector']);
  await textTap('Open Binder');
  await ready([...binder,'Pages'],['Open Binder','Card Details']);
  await tap(54,100,1500);
  await ready(result,away);
  await tap(54,100,1250);
  await ready(dashboard,['Search Cards','Collector']);
}
// Walk the add flow on an existing binder without requiring the reviewer
// to create a second one. Both printings belong to the local sample.
async function addFromBinder({tap,textTap,capture,ready,input}){
  const path=['Home','Favorites Binder','Add (+)'];
  await tap(122,481,980);
  await ready(['Favorites Binder','Black Lotus','Collector']);
  await tap(361,84,1100);
  await capture('binder-add-card','Add a card to Favorites','Favorites Binder',path,
    ['Add Card to Binder','Add a Card','Search for cards...','Cancel']);
  await textTap('Search for cards...');
  await input('Lightning Bolt');
  await textTap('Search');
  await capture('binder-bolt','Find Lightning Bolt printings','Favorites Binder',
    [...path,'Search for “Lightning Bolt”'],['Lightning Bolt','Add Card to Binder','Cancel'],
    ['Searching...','Add a Card']);
  await textTap('Cancel');
  await ready(['Favorites Binder','Collector','Black Lotus'],['Add Card to Binder']);
}
// A press and a normal tap can present the same card. Keep both input
// sequences and verify both returns, with one destination capture.
async function gridDetails({capture,ready,tap,hold,textTap,record}){
  const grid=['Favorites Binder','Black Lotus','Grid','List','Collector'];
  const detail=['Card Details','Black Lotus','Magic: The Gathering','Card Number','Done'];
  const away=['Move Copies','Sold','Close'];
  await tap(122,481,980);
  await ready(grid);
  await hold(118,707);
  await ready(['Card Details','Edit','Move Copies','Sold'],['Card Number']);
  await textTap('Card Details');
  await capture('grid-details','Card details from the grid','Favorites Binder',
    ['Home','Favorites Binder','Press and hold Black Lotus','Card Details'],detail,away);
  const held=signature(await ready(detail,away));
  await textTap('Done');
  await ready(grid,['Card Details','Move Copies']);
  await tap(118,707,1150);
  const direct=signature(await ready(detail,away));
  if(direct!==held)throw Error('Grid tap and hold opened different detail views');
  await textTap('Done');
  await ready(grid,['Card Details','Move Copies']);
  record.gridDetails={held,direct,returned:true};
}

// The Home search has no preselected wishlist. Close the picker without
// selecting a destination, both here and in the release counterpart.
async function catalogMenu({capture,tap,textTap,ready,input,hold}){
  const base=['Home','Search','All Cards','Search for “Lotus”','Press and hold Black Lotus'];
  const result=['Search Cards','Black Lotus','Rare','#233','Lotus'];
  const choices=['Add Card','Card Details','Add to Wishlist','Close'];
  await tap(363,84,1450);
  await ready(['Search Cards','Search All Cards','Cards, sets, or codes']);
  await textTap('Cards, sets, or codes');
  await input('Lotus');
  await textTap('Search');
  await ready(result,['Searching...','Search All Cards']);
  await hold(97,359);
  await capture('search-context','Catalog card actions','Search',base,choices,['Quantity: 1']);
  await textTap('Card Details');
  await capture('catalog-details','Card details from the catalog','Search',[...base,'Card Details'],
    ['Card Details','Done','Black Lotus','Magic: The Gathering'],['Add to Wishlist','Close']);
  await textTap('Done');
  await ready(result,['Card Details']);
  await hold(97,359);
  await ready(choices,['Quantity: 1']);
  await textTap('Add to Wishlist');
  await capture('search-wishlist','Add a search result to a wishlist','Search',[...base,'Add to Wishlist'],
    ['Add to Wishlist','Grails','Want List','Cancel'],['Quantity: 1']);
  await textTap('Cancel');
  await ready(result,['Grails','Want List','Card Details']);
  await textTap('Done');
  await ready(dashboard,['Search Cards']);
}
const additional={...commonBinders(false),...projectBinders,...extended,ownedContext,addFromBinder,gridDetails,catalogMenu};
Object.assign(flows,additional);
order.push(...Object.keys(additional));

// These paths close their overlays and leave the sample data unchanged.
// Do not reuse a frame after the scanner since its capture mode persists.
// Scanner captures additionally verify the live sample surface identifier.
const preferenceGroups=['settings','gradeScenario','currencyChoice','pricing','transactions','saved'];
const inspectBinders={
  cardSwipe:[['Purchase Details','Cancel'],['Edit Card','Cancel']],
  cardContext:[['Move Card','Cancel']],
  copyRows:[['Move Card','Cancel']],
  binderLinks:[['Share Links','Done']],
  binderPages:[['Rescan','Done']],
  binderSelected:[['Change Condition','Cancel'],['1 Selected','Cancel']],
};
export const reusable=['dashboard','search','filters','catalog','catalogExtras','collections','favorites',
  'wishes','library','saleForm',...preferenceGroups,...Object.keys(inspectBinders)];
export async function prepareHome({tap,textTap,scroll,ready,key},previous){
  if(inspectBinders[previous]){
    for(const [name,button] of inspectBinders[previous]){
      const layer=await ready([name,button],[],4500);
      // Purchase Details focuses the price immediately. An outside tap
      // can be consumed by the number pad before Cancel receives it.
      if(layer.keyboard){
        await key('Escape');
        await ready([name,button],[],4500);
      }
      await textTap(button);
      await ready([],[name],4500);
    }
    await ready(binder,[],4500);
    await tap(37,84,1000);
    await ready(dashboard,['Collector'],4500);
    return;
  }
  if(!preferenceGroups.includes(previous))return;
  // Leave the underlying Settings list at its initial offset. This happens
  // outside the captured route, before the next Dashboard is verified.
  await scroll(-4000);
  const {texts}=await ready(preferences);
  if(!texts.some(([text,,y])=>text==='Customize Tab Bar'&&y>130&&y<725))
    throw Error('Settings has not returned to the top');
}
