// Observe what is on screen, then retain the small amount of state hidden
// by a sheet. These IDs describe the initial two binders only. The scripted
// session in uikit.js covers typing, long presses, scrolling and edits.
const assert=require('node:assert/strict');

function identify(state,previous){
 const {labels,selected,check}=state;
 const visible=labels.filter(Boolean).slice(1);
 const pricing=check!=null?check==='true':previous?.pricing??true;
 const suffix=pricing?'':'-pricing-off';
 let key,back,title;
 if(selected==='Settings'&&visible.includes('Show pricing')){
   assert(['true','false'].includes(check));
   key=pricing?'settings':'pricing-off';
 }else if(selected&&visible[0]==='‹ Back'&&visible[2]==='Add card'){
   assert(['Home','Collections'].includes(selected));
   const [name,slug]=visible[1]==='First editions'?['First editions','first']:['Trade binder','trade'];
   assert.equal(visible[1],name);
   const from=selected==='Home'?'home':'collections';
   key=slug+(from==='collections'?'-collections':'')+suffix;
   if(key==='first-pricing-off')key='details-pricing-off';
   back='uikit-'+from+suffix;
   title=name+' from '+selected;
 }else if(selected==='Home'&&visible[0]==='Overview'){
   assert.equal(visible.some(l=>l.includes('EST. VALUE')),pricing);
   key='home'+suffix;
 }else if(selected==='Collections'&&visible[0]==='Collections'){
   assert.equal(visible.some(l=>l.includes('$90.00')),pricing);
   key='collections'+suffix;
 }else if(!selected&&visible[0]==='Search Cards'){
   back='uikit-home'+suffix;
   key='search'+suffix;
   title='Search cards';
 }else if(!selected&&visible[1]==='New Binder'){
   back='uikit-collections'+suffix;
   key='create'+suffix;
   title='New binder';
 }else if(!selected&&visible[1]==='Add a sample card'){
   back=previous?.id;
   assert.match(back||'',/^uikit-(?:details|first|trade)(?:-collections)?(?:-pricing-off)?$/);
   key='add-to-'+back.slice(6);
   title='Add a card to '+(back.includes('trade')?'Trade binder':'First editions')+
     ' from '+(back.includes('collections')?'Collections':'Home');
 }else throw Error('Unrecognised screen '+[selected,...visible.slice(0,3)].join(' / '));
 if(!selected)assert.equal(back,previous?.id,'Unexpected sheet origin');
 return {id:'uikit-'+key,pricing,back,title:title&&(title+(pricing?'':' · prices hidden'))};
}
function label(name){
 if(name.startsWith('Folder BINDERS '))return 'Binders';
 if(name.includes('UNIQUE CARDS'))return 'Unique cards';
 if(name.includes('TOTAL COPIES'))return 'Total copies';
 if(name.includes('EST. VALUE'))return 'Estimated value';
 if(name.includes('First editions'))return 'First editions';
 if(name.includes('Trade binder'))return 'Trade binder';
 if(['Home','Collections','Settings'].includes(name))return name+' tab';
 return name.replace('‹ ','');
}
module.exports={identify,label};
