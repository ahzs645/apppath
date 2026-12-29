import assert from 'node:assert/strict';

// An unrelated glass tab bar does not prove the search field uses glass.
// Match the actual magnifier, wide capsule and Clear on the front layer.
export function inspectDrawer(view,filled){
  const icon=(name,rect)=>view.icons.filter(([src,x,y,i])=>src==='symbol:'+name&&i>=view.front&&
    x>rect[0]&&x<rect[0]+rect[2]&&Math.abs(y-rect[1]-rect[3]/2)<6).at(-1);
  const rect=view.glass.find(r=>r&&r[2]>=180&&Math.abs(r[3]-40)<=1&&
    r[1]>=view.sheetY&&r[1]<view.device[1]/2&&icon('magnifyingglass',r));
  assert(rect,'No 40 pt search capsule around the magnifier');
  const clear=icon('xmark.circle.fill',rect);
  assert.equal(!!clear,filled,'Clear visibility does not match the query');
  assert.equal(view.paint.sf,view.paint.text,'An app label did not use SF Pro');
  const submit=view.texts.find(([text,x,y,w,i])=>text==='Search'&&i>=view.front&&
    x>=rect[0]+rect[2]&&x+w<=view.device[0]&&y>=rect[1]&&y<=rect[1]+rect[3]);
  assert(submit,'No visible Search button next to the field');
  return {rect,magnifier:icon('magnifyingglass',rect).slice(1,3),clear:clear?.slice(1,3),submit:submit.slice(1,4)};
}

export function inspectQuery(view,{prompt,match,query},filled){
  const field=inspectDrawer(view,filled);
  const [left,top,width,height]=field.rect;
  const labels=view.texts.filter(([,x,y,w,i])=>i>=view.front&&x+w>0&&x<view.device[0]&&
    y>=view.sheetY&&y<view.device[1]);
  const inside=([,x,y])=>y>=top&&y<=top+height&&x>=left&&x<left+width;
  const text=filled?query:prompt;
  assert(labels.some(row=>inside(row)&&row[0]===text),'Query field does not show '+text);
  // The binder remains painted underneath the modal. A match must be
  // visible below the field, even when its name equals the query.
  assert.equal(labels.some(([s,,y])=>s===match&&y>top+height),filled,'Unexpected foreground result');
  if(!filled)assert(!labels.some(([s])=>s===query),'Query still visible after Clear');
  return field;
}

export async function exerciseDrawer({mode,form,sample,tap,ready,textTap,iconTap,input}){
  const release=mode==='release',binder=form==='binder';
  const prompt=binder||release?'Search for cards...':'Cards, sets, or codes';
  const title=binder?'Add Card to Binder':'Search Cards';
  if(binder){
    if(release){
      await tap(144,904);
      await ready(['Favorites Binder','Trade Binder']);
      await textTap('Favorites Binder');
    }else await tap(122,481,980);
    await ready(['Favorites Binder','Black Lotus',release?'Search cards, sets, or codes':'Collector']);
    if(release)await tap(402,104,1050);
    else await tap(361,84,1100);
  }else await tap(release?398:363,84,1500);
  await ready([title,prompt,'Search']);
  if(release)await textTap('Magic');
  else if(!binder)await textTap('My Collection');
  const query=binder&&!release?'Lightning Bolt':'Lotus';
  const match=query==='Lotus'?'Black Lotus':query;
  const terms={prompt,query,match};
  const empty=inspectQuery(await sample('empty'),terms,false);
  await textTap(prompt);
  await input(query);
  await textTap('Search');
  await ready([title,match,query],['Searching...','Add a Card','Search Your TCG Collection']);
  const result=inspectQuery(await sample('results'),terms,true);
  await iconTap('xmark.circle.fill');
  await ready([title,'Search',prompt],['Searching...']);
  const cleared=inspectQuery(await sample('cleared'),terms,false);
  assert.deepEqual(cleared,empty);
  return {empty,result,cleared:true};
}
