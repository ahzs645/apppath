// Explore only ordinary navigation links we can return from. The names and
// expected destinations come from SettingsView.swift for each build. Use
// their current display list order, scroll position and row geometry so a
// different screen size, extra rows or a reflow won't redirect a tap.
import assert from 'node:assert/strict';

export async function settingsLinks(ctx, links, {path, home, backX=42}){
  const {stats,tap,reveal,ready,record}=ctx;
  const audits=record?(record.discovery??=[]):[];
  const todo=new Map(Object.entries(links));
  while(todo.size){
    const s=await ready(home);
    const rows=s.texts.filter(([t,x,,,i])=>todo.has(t)&&x>0&&i>=s.front).sort((a,b)=>a[2]-b[2]);
    // Prefer a visible unexplored action, then the next lower one. Falling
    // back to reveal still works with virtual lists that omit offscreen rows.
    const choice=rows.find(a=>a[2]>171&&a[2]<730)||rows.find(a=>a[2]>730)||rows[0];
    const label=choice?.[0]||todo.keys().next().value;
    const [_,x,y,w]=await reveal(label);
    const {icons,front}=await stats();
    const arrow=icons.find(([name,cx,cy,i])=>i>=front&&
      (name==='symbol:chevron.forward'||name==='symbol:chevron.right')&&
      cx>x&&Math.abs(cy-y)<23);
    assert(arrow,'No navigation arrow next to '+label);
    const item={label,x:Math.round(x+w/2),y:y-5};
    audits.push(item);
    await tap(item.x,item.y,580,{label,n:-1,offsetX:0,offsetY:-5});
    await links[label]([...path,label],label);
    item.opened=true;
    await tap(backX,84);
    await ready(home);
    item.returned=true;
    todo.delete(label);
  }
}

export function commonLinks(ctx){
  const {capture,tap,textTap,iconTap,reveal,ready}=ctx;
  const group='Settings';
  return {
    async 'Customize Tab Bar'(path){
      const list=['Tab Bar','Tabs','Always on'];
      const initial=await ready(list);
      if(initial.labels.includes('Done'))await textTap('Done');
      await capture('settings-tabs','Tab bar order',group,path,[...list,'Edit']);
      await textTap('Edit');
      await capture('settings-tabs-edit','Reorder tabs',group,[...path,'Edit'],[...list,'Done']);
      await textTap('Done');
      await ready([...list,'Edit'],['Done']);
    },
    async 'Pricing Source'(path){
      const pricing=['Pricing Source','Primary Commercial Provider','Needs setup'];
      await capture('settings-pricing','Pricing source',group,path,pricing);
      await reveal('Personal JustTCG API key',{y:490});
      await capture('settings-pricing-setup','Phone-only pricing setup',group,
        [...path,'Scroll to Phone-Only Setup'],['Phone-Only Setup','Save API Key','Test JustTCG Connection'],[],
        'Pricing requires a personal API key. No key or connection is used for the walkthrough.');
    },
    async 'Transaction History'(path){
      const finance='Transactions';
      const list=['Transactions','SPENT','EARNED','Purchases','Sales','Trades'];
      await capture('transactions','Transaction history',finance,path,[...list,'Sale','Purchase']);
      await textTap('Sales');
      await capture('transactions-sales','Sales',finance,[...path,'Sales'],[...list,'Sale'],['Purchase']);
      await textTap('Trades');
      await capture('transactions-trades','No trades recorded',finance,[...path,'Trades'],[...list,'No Transactions']);
      await textTap('All');
      await ready([...list,'Sale','Purchase']);
      await iconTap('plus');
      const create=[...path,'Add (+)'];
      const sheet=['New Transaction','Cancel','Quantity: 1','Payment','Platform'];
      await capture('transaction-new','New transaction',finance,create,sheet);
      await textTap('None');
      await capture('transaction-platform','Transaction platform',finance,[...create,'Platform'],[...sheet,'Other']);
      await textTap('Local');
      await capture('transaction-local','Local transaction draft',finance,[...create,'Platform','Local'],
        [...sheet,'Local','None'],['Other']);
      await textTap('None');
      await capture('transaction-game','Transaction game',finance,[...create,'Platform','Local','TCG'],[...sheet,'Yu-Gi-Oh!','Magic','Pokémon']);
      await textTap('Pokémon');
      await capture('transaction-pokemon','Pokémon transaction draft',finance,[...create,'Platform','Local','TCG','Pokémon'],
        [...sheet,'Local','Pokémon'],['Yu-Gi-Oh!']);
      await textTap('Cancel');
      await ready(list,['New Transaction']);
    },
  };
}
