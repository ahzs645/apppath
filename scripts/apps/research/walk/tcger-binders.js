// Common destinations exposed by both Swift revisions. The release opens
// binders in a sheet, while the project pushes them on the Home stack.
const collection='Collections', group='Favorites Binder';
const basic=['Search cards, sets, or codes','Favorites Binder','Black Lotus'];
const root=release=>[release?collection:'Home',group];
async function open(ctx,release){
  const {tap,textTap,ready}=ctx;
  if(release){
    await tap(144,904);
    await ready(['Search binders','Favorites Binder']);
    await textTap('Favorites Binder');
  }else{
    await tap(122,481,980);
  }
  await ready([...basic,release?'Done':'Collector']);
  return root(release);
}

async function startRareFolder({tap,textTap,ready,field},release,name){
  await (release?tap(144,904):tap(130,824));
  await ready(['Search binders','Favorites Binder','Trade Binder'],[name]);
  await (release?tap(382,257):tap(38,84));
  await ready(['New Smart Folder']);
  await textTap('New Smart Folder');
  await ready(['Folder Name','Add Rule','Save']);
  await field(105,198,name);
  await ready([name,'Add Rule']);
  await textTap('Add Rule');
  await ready(['Rarity','Foil Only','Save']);
  await textTap('Rarity');
  return [collection,'Add','New Smart Folder','Name it “'+name+'”','Add Rule','Rarity'];
}

export function commonBinders(release){
  return {
    async saleForm(ctx){
      const {capture,tap,textTap,ready,drag}=ctx;
      const base=await open(ctx,release);
      if(!release){
        await tap(111,559,860);
        await ready(['Condition: NM','Page 1 · Pocket 5','Black Lotus']);
        base.push('List');
      }
      // Keep this a short swipe. The destructive neighbor is configured
      // for full swipes. Only tap the literal Sold text in the same row.
      const y=release?527:656;
      const path=[...base,'Swipe left on Black Lotus'];
      await drag(298,y,174,y);
      const choices=['Black Lotus','Sold','Delete'];
      const state=await ready(choices);
      if(!state.texts.some(([label,,py,,i])=>i>=state.front&&label==='Sold'&&Math.abs(y-py)<68))
        throw Error('The Sold control is not in the Black Lotus row');
      await capture('card-trailing','Sale and removal actions',group,path,choices);
      await textTap('Sold');
      const titles=release?['Mark as Sold','Platform','Remove card from binder','Cancel']:
        ['Record sale','Sale details','Save sale','Close'];
      await capture('card-sale','Record a sale','Card details',[...path,'Sold'],titles,[],
        'This opens the blank form in a temporary sample. No sale is recorded and the card stays in Favorites.');
      await textTap(release?'Cancel':'Close');
      await ready(basic,[titles[0]]);
      if(release){
        await textTap('Done');
        await ready(['Search binders','Favorites Binder'],['Done']);
      }else{
        await tap(37,84,1050);
        await ready(['Dashboard','Favorites Binder'],['Collector']);
      }
    },
    async binderFilters(ctx){
      const {capture,tap,textTap,ready,stats}=ctx;
      const base=await open(ctx,release);
      const path=[...base,'Show filters'];
      await (release?tap(29,211,1000):tap(366,139,1000));
      const bar=['Filters','Tags','Name','Condition'];
      await capture('binder-filters','Filter cards',group,path,bar);
      await textTap('Name',0);
      await capture('binder-sort','Sort cards',group,[...path,'Name'],['Card Number','Rarity','Name']);
      await tap(25,681,860);
      await ready(bar,['Card Number']);
      await textTap('Tags',0);
      const s=await ready([/^(PC|Needs Grading|No tags in this binder)$/]);
      const tag=s.labels.findLast(label=>['PC','Needs Grading','No tags in this binder'].includes(label));
      await capture('binder-tag-menu','Filter by tag',group,[...path,'Tags'],[...bar,tag]);
      if(tag==='No tags in this binder')return;
      // The menu paints above rows which can also contain this tag.
      await textTap(tag);
      // The project shows the number of filters, not the tag string.
      // Require the selected card and exclude two rows that disappear.
      if(!release&&tag==='PC'){
        await capture('binder-tag','Tagged cards',group,[...path,'Tags',tag],
          ['Tags','1','Clear All','Filters','Charizard ex'],['Black Lotus','Blue-Eyes White Dragon','PC']);
      }else{
        await capture('binder-tag','Tagged cards',group,[...path,'Tags',tag],[tag,'Clear All','Filters']);
      }
      await textTap('Clear All');
      await ready(release?bar:[...bar,'Black Lotus','Blue-Eyes White Dragon'],['Clear All']);
      if(!release){
        await textTap('Games',0);
        await capture('binder-games','Filter by game',group,[...path,'Games'],
          ['All Games','Pokémon','Yu-Gi-Oh!']);
      }else{
        await textTap('Condition',0);
        await capture('binder-conditions','Filter by condition',group,[...path,'Condition'],
          ['Condition',/^(Near Mint|NM)$/i,/^Excellent$/i]);
      }
    },
    async smartFolder(ctx){
      const {capture,textTap}=ctx;
      const name='Showcase rares';
      const edit=await startRareFolder(ctx,release,name);
      await capture('smart-folder-form','Name a smart folder',collection,edit,
        [name,'Rules (1)','Save','Rare']);
      await textTap('Save');
      const stored=[...edit,'Save'];
      await capture('smart-folder-created','Saved smart folder',collection,stored,
        [name,'Search binders'],['Add Rule'], 'The new folder exists only in this temporary sample.');
      await textTap(name);
      // The Release presents this view in a modal. Project pushes it on
      // the binder stack and deliberately omits its own Done button.
      await capture('smart-folder','Matching rare cards',collection,[...stored,name],
        [name,...(release?['Done']:[]),/(cards match|No Matching Cards)$/],
        ['Finding matching cards...',...(release?[]:['Search binders'])]);
    },
    // The walk runs against the embedded on-device sample. Saving a folder
    // changes that sample, so this group must stay out of the reusable list.
    async smartFolderAny(ctx){
      const {capture,tap,textTap,ready}=ctx;
      const name='Rares or foils';
      const edit=await startRareFolder(ctx,release,name);
      await ready([name,'Rules (1)','Rare','Add Rule'],['Foil Only']);
      await textTap('Add Rule');
      await ready(['Rules (1)','Foil Only']);
      await textTap('Foil Only');
      const rules=[...edit,'Add Rule','Foil Only'];
      const form=[name,'Rules (2)','Rare','Foil cards only','Save'];
      const all='Card must match ALL rules',any='Card must match ANY rule';
      await capture('smart-folder-all','Require both rules',collection,rules,[...form,all],[any]);
      await textTap('Any Rule');
      const changed=[...rules,'Any Rule'];
      await capture('smart-folder-any','Match either rule',collection,changed,[...form,any],[all]);
      await textTap('Save');
      const saved=[...changed,'Save'];
      const summary='2 rules (any rule)';
      const list=['Search binders','Favorites Binder',name,summary];
      await capture('smart-folder-list','Saved folder with two rules',collection,saved,list,
        ['New Smart Folder','Add Rule'],'This folder is saved only in the temporary sample.');
      await textTap(name);
      // Both samples have two Pikachu rows and Black Lotus. Only Project
      // marks the Magic 2010 Lightning Bolt copy as foil.
      const count=release?'3 cards match':'4 cards match';
      const matches=[name,summary,count,'Pikachu','Black Lotus',release?'Done':'Lightning Bolt'];
      const absent=['Finding matching cards...','No Matching Cards','Pikachu ex','Charizard ex',
        'Blue-Eyes White Dragon',release?'Lightning Bolt':'Search binders'];
      const state=await ready(matches,absent);
      const pikachuRows=new Set(state.texts.filter(([label,,,,i])=>i>=state.front&&label==='Pikachu')
        .map(([, ,y])=>y));
      if(pikachuRows.size!==2)throw Error('Expected two separate Pikachu rows in '+name);
      await capture('smart-folder-matches','Rare cards or foil copies',collection,[...saved,name],
        matches,absent);
      if(release)await textTap('Done');
      else await tap(37,84,1050);
      await ready(list,[count,'Finding matching cards...',...(release?['Done']:[])]);
    },
  };
}

export const projectBinders={
  async cardContext(ctx){
    const {hold,ready,capture,textTap}=ctx;
    const path=[...await open(ctx,false),'Press and hold Black Lotus'];
    await ready(['Black Lotus','Grid','List']);
    await hold(118,707);
    await capture('card-context','Actions on a card in the grid',group,path,
      ['Card Details','Edit','Move Copies','Sold'],['Card Number']);
    await textTap('Move Copies');
    await capture('card-move-single','Move a single card','Card details',[...path,'Move Copies'],
      ['Move Card','Black Lotus','Destination Binder','Cancel'],['Close','Copies to Move'],
      'Black Lotus has one copy. No copies are selected or moved.');
  },
  async copyRows(ctx){
    const {capture,tap,textTap,ready,drag,reveal,iconTap}=ctx;
    const base=await open(ctx,false);
    await tap(111,559,850);
    await ready(['Condition: NM','Page 1 · Pocket 5','Black Lotus']);
    await reveal('Charizard ex',{y:243,above:190,below:318});
    await textTap('View 2 copies',0);
    const path=[...base,'List','Scroll to Charizard ex','View 2 copies'];
    await capture('binder-copies','Individual copies',group,path,
      ['Charizard ex','Hide copies','1 of 2','2 of 2']);
    await textTap('Copy #1');
    await capture('card-copy-edit','Edit a single copy','Card details',[...path,'Copy #1'],
      ['Edit Card','Charizard ex','Copy #1','Cancel','Save']);
    await textTap('Cancel');
    await ready(['Hide copies','Copy #1'],['Edit Card']);
    await textTap('Hide copies');
    await ready(['View 2 copies','Charizard ex'],['Hide copies']);
    const [, ,y]=await reveal('Charizard ex',{y:243,above:190,below:318});
    // Start on the labels, outside the artwork's context menu. A slow
    // first frame on the card art can show Close above the swipe buttons.
    await drag(174,y+27,320,y+27);
    const action=[...path,'Copy #1','Cancel','Hide copies','Swipe right on Charizard ex'];
    await capture('binder-copy-actions','Actions for all copies',group,action,
      ['Charizard ex','Edit','Move Copies','View 2 copies'],['Close']);
    await iconTap('arrowshape.turn.up.right');
    await capture('card-move','Move individual copies','Card details',
      [...action,'Move Copies'],
      ['Move Card','Destination Binder','Copies to Move','Cancel'],[],
      'This sheet offers a choice of copies and destination. The sample cards stay in Favorites.');
  },
  async library(ctx){
    const {capture,tap,textTap,ready,reveal}=ctx;
    await tap(130,824);
    const collectionList=['Unsorted Library','Favorites Binder','Trade Binder'];
    for(const [id,label] of [['library','Unsorted Library'],['trade-binder','Trade Binder']]){
      await ready(collectionList);
      await reveal(label,{y:393});
      await textTap(label);
      await capture(id,label,collection,[collection,label],[label,'Search cards, sets, or codes','Collector'],['Search binders']);
      await tap(37,84,1050);
    }
  },
  async binderPages(ctx){
    const {capture,tap,textTap,ready,reveal}=ctx;
    const base=await open(ctx,false);
    const list=['Page 1','Revision 1 · 9 cards','Rescan'];
    await textTap('Pages');
    await capture('binder-pages','Binder pages',group,[...base,'Pages'],list);
    await textTap('Done');
    await ready(basic,['Rescan']);
    await textTap('List');
    await ready(['Page 1 · Pocket 5']);
    await textTap('Page 1 · Pocket 5');
    const pocket=[...base,'List','Page 1 · Pocket 5'];
    await capture('binder-pocket','Find a card on its page',group,pocket,[...list,'This card']);
    await reveal('This card',{y:464,below:685});
    await capture('binder-location','Highlighted pocket in the list',group,
      [...pocket,'Scroll to Black Lotus'],['This card','Black Lotus','Blue-Eyes White Dragon']);
  },
  async binderRescan(ctx){
    const {capture,textTap,ready}=ctx;
    const base=await open(ctx,false);
    await textTap('Pages');
    await ready(['Page 1','Revision 1 · 9 cards','Rescan']);
    await textTap('Rescan');
    await capture('binder-rescan','Rescan the first page',group,[...base,'Pages','Page 1','Rescan'],
      ['Binder',/^(Roughly fit|Fit|Center).*page/i,'No games'],[],
      'The scanner opens in binder mode for page 1. Hardware recognition is unavailable in the browser.');
  },
  async identity(ctx){
    const {capture,tap,textTap,ready,reveal}=ctx;
    const base=await open(ctx,false);
    await textTap('TCG Advanced');
    await capture('binder-format','Yu-Gi-Oh! format',group,[...base,'Yu-Gi-Oh format'],
      ['TCG Advanced','Traditional','OCG','Goat']);
    await textTap('TCG Advanced');
    await ready(basic,['Goat']);
    await textTap('Consolidated');
    const path=[...base,'Consolidated'];
    const list=['Consolidated','Black Lotus',/^Cards are grouped by gameplay identity/];
    await capture('binder-consolidated','Group matching printings',group,path,list);
    await reveal('Black Lotus',{y:367,above:244,below:536});
    await textTap('Black Lotus');
    await capture('binder-printings','Black Lotus printings',group,
      [...path,'Scroll to Black Lotus','Black Lotus'],['Black Lotus','Limited Edition Alpha']);
  },
  async binderSelected(ctx){
    const {capture,tap,textTap,ready,reveal,stats,iconTap}=ctx;
    const base=await open(ctx,false);
    await tap(190,84,950);
    const select=[...base,'Select'];
    await capture('binder-select','Select cards',group,select,['0 Selected','Cancel','Black Lotus']);
    const [, ,y]=await reveal('Black Lotus',{y:440,below:648});
    const selectRow=(await stats()).icons.find(([src,x,cy])=>
      src==='symbol:circle'&&x<76&&Math.abs(cy-y-46)<62);
    if(!selectRow)throw Error('The selection control for Black Lotus is unavailable');
    await tap(selectRow[1],selectRow[2],920,{icon:'circle',n:0});
    const chosen=[...select,'Black Lotus'];
    // SwiftAnywhere follows iOS's icon-only bottom toolbar placement.
    // Require the entire selection bar before choosing a named symbol.
    const menu=['1 Selected','Cancel','Black Lotus'];
    const selected=await ready(menu);
    const buttons=['checkmark.circle','arrowshape.turn.up.right','pencil','trash'];
    if(!buttons.every(name=>selected.icons.some(([src,,y])=>src==='symbol:'+name&&y>790)))
      throw Error('Selection toolbar unavailable');
    await capture('binder-checked','Bulk actions',group,chosen,menu,[],
      'The four actions select all, move cards, change condition or delete. No changes are saved.');
    await iconTap('arrowshape.turn.up.right');
    await capture('binder-move','Move selected cards',group,[...chosen,'Move'],['Move Cards','Trade Binder','Cancel']);
    await textTap('Cancel');
    await ready(menu,['Move Cards']);
    await iconTap('pencil');
    await capture('binder-condition','Change card condition',group,[...chosen,'Condition'],
      ['Change Condition',/^Set condition for 1 card/]);
  },
  async binderLinks(ctx){
    const {capture,tap}=ctx;
    const base=await open(ctx,false);
    await tap(249,84,1080);
    await capture('binder-links','Manage sharing links',group,[...base,'Manage share links'],
      ['Share Links','Done','Create Link'],[],
      'This sample stays offline. No share link is created or sent.');
  },
};

// Querying a binder can leave a search responder in front of the swipe
// region. Start from the actual list and distinguish the two Lightning
// Bolt editions using the condition on the same row.
export async function editReleaseRow(ctx,{card,marker,actionId,offset=0,scrollId}){
  const {capture,tap,drag,ready,scroll}=ctx;
  const path=await open(ctx,true);
  if(offset){
    await scroll(offset);
    path.push('Scroll to '+card);
  }
  const state=await ready([card,marker]);
  const hits=state.texts.filter(([v,x,y,,i])=>i>=state.front&&v===card&&x>85&&y>245&&y<852&&
    state.texts.some(([t,,py,,j])=>j>=state.front&&t===marker&&py>y&&py-y<94));
  if(hits.length!==1)throw Error('Expected one visible '+card+' with '+marker);
  if(scrollId)await capture(scrollId,'Find '+card+' in the binder',group,[...path],[card,marker]);
  // CollectionCardRow wraps its condition and game badges in their own
  // horizontal ScrollView. Start on the title so that the outer list
  // owns the gesture. The Edit action is centered farther down the row.
  const titleY=hits[0][2];
  await drag(134,titleY-5,288,titleY-5);
  const row=await ready(['Move','Edit'],['Close']);
  const action=row.texts.find(([label,x,py,,i])=>i>=row.front&&label==='Edit'&&
    x<85&&py>titleY&&py<titleY+110);
  if(!action)
    throw Error('The Edit action did not appear on '+card);
  path.push('Swipe right on '+card+' ('+marker+')');
  await capture(actionId,'Actions on '+card,group,path,[card,'Move','Edit'],['Close']);
  await tap(36,action[2]-5,1100);
  return [...path,'Edit'];
}

export const releaseBinders={
  async moveCard(ctx){
    const {capture,tap,drag,ready,textTap,stats}=ctx;
    const base=await open(ctx,true);
    await drag(134,527,288,527);
    await ready(['Black Lotus','Edit','Move']);
    await textTap('Move');
    const path=[...base,'Swipe right on Black Lotus','Move'];
    const form=['Move Card','Destination Binder','Black Lotus','Cancel'];
    await capture('card-move','Move Black Lotus','Card details',path,form);
    const s=await stats();
    const value=s.texts.find(([v,,,,i])=>i>=s.front&&/^(Trade Binder|Unsorted Library|Select a binder|Choose a binder)$/i.test(v));
    if(value){
      await textTap(value[0]);
      await capture('card-destination','Destination binder','Card details',
        [...path,'Destination Binder'],['Choose Binder','Cancel','Trade Binder']);
    }
  },
  async editCopy(ctx){
    const path=await editReleaseRow(ctx,{card:'Charizard ex',marker:'Notes vary across copies',
      actionId:'card-copy-actions'});
    await ctx.capture('card-choose-copy','Select a copy to edit','Card details',path,
      ['Select Copy','Cancel','Copy #1','Copy #2']);
  },
  async binderQuery(ctx){
    const {field,capture,textTap,ready}=ctx;
    const base=await open(ctx,true);
    const path=[...base,'Search for “M10”'];
    await field(115,159,'M10');
    await capture('binder-print-search','Find a printing by set code',group,path,
      ['M10','Lightning Bolt','Condition: EX','For Trade'],['Black Lotus','Blue-Eyes White Dragon']);
    await field(115,159,'Charizard','Escape',true);
    await capture('binder-copy-search','Find a card with multiple copies',group,[...path,'Search for “Charizard”'],
      ['Charizard','Charizard ex','Notes vary across copies'],['Lightning Bolt','Black Lotus']);
    await textTap('Done');
    await ready(['Search binders','Trade Binder'],['Done']);
  },
};
