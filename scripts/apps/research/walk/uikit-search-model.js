// Pure model of CardSearch in scripts/apps/ios/App.swift for the stock binders.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export const hash=data=>createHash('sha256').update(data).digest('hex');
export const inputName='Search cards or binders';
export const noResults='No matching cards or binders';
export const clear='Clear search';
export const all='uikit-search-typing';
export const home='uikit-home';
const normalize=value=>value.toLowerCase().normalize('NFC');
const baseline=new Map([['',all],['twi','uikit-search-card'],['poké','uikit-search-game'],
  ['trade','uikit-search-binder'],['comet','uikit-search-empty']]);

// Adapt this adapter if the Swift predicate or data schema changes.
export function fixture(source){
  for(const snippet of ['let needle = query.lowercased()', 'binder.name.lowercased().contains(needle)',
    '$0.id.lowercased().contains(needle) || $0.tcg.lowercased().contains(needle)',
    'cards.map(\\.id).joined(separator: ", ")','if !query.isEmpty {','No matching cards or binders'])
    assert(source.includes(snippet),'Review the Swift search predicate '+snippet);
  const binders=[...source.matchAll(/Collection\(id: "([^"]+)", colorHex: "[^"]+", cards: \[([^\]]+)\]/g)]
    .map(([,name,body])=>({
      name, target:name==='First editions'?'uikit-first':'uikit-trade',
      cards:[...body.matchAll(/CollectionCard\(id: "([^"]+)", tcg: "([^"]+)"[^\n]+copies: (\d+)/g)]
        .map(([,id,game,count])=>({id,game,count:Number(count)}))
    }));
  assert.deepEqual(binders.map(b=>[b.name,b.cards.length]),[['First editions',5],['Trade binder',3]]);
  return binders;
}

export function results(binders,query){
  const needle=normalize(query);
  const contains=value=>normalize(value).includes(needle);
  return binders.flatMap(({name:binder,target,cards})=>{
    const matches=cards.filter(c=>needle&&(contains(c.id)||contains(c.game)));
    if(!contains(binder)&&!matches.length)return [];
    const summary=matches.length?matches.map(c=>c.id).join(', '):cards.reduce((n,c)=>n+c.count,0)+' copies';
    return [{binder,target,summary,name:'Folder '+binder+' '+summary+' Forward'}];
  });
}

export function signature(query,labels,hits){
  // SwiftUI can append the restored first row after the retained second row
  // in the accessibility tree. Check the displayed order using hit centres.
  const rows=labels.filter(s=>s.startsWith('Folder ')&&s.endsWith(' Forward'));
  if(hits){
    const y=new Map(hits.map(h=>[h.name,h.y]));
    if(rows.some(name=>!y.has(name))||new Set(rows.map(name=>y.get(name))).size!==rows.length)return null;
    rows.sort((a,b)=>y.get(a)-y.get(b));
  }
  return JSON.stringify({
    clear:labels.includes(clear),empty:labels.includes(noResults),rows
  });
}

export function enumerate(source){
  const binders=fixture(source);
  const fields=binders.flatMap(b=>[b.name,...b.cards.flatMap(c=>[c.id,c.game])]);
  const words=new Set();
  for(const field of fields){
    const letters=Array.from(normalize(field));
    for(let i=0;i<letters.length;i++)for(let j=i+1;j<=letters.length;j++)words.add(letters.slice(i,j).join(''));
  }
  assert(!words.has('comet'));
  const groups=new Map();
  // Preserve the five existing views as representatives. Prefer short queries elsewhere.
  const cmp=(a,b)=>a.length-b.length||Number(a.includes(' '))-Number(b.includes(' '))||a.localeCompare(b,'en');
  for(const query of new Set([...baseline.keys(),...[...words].sort(cmp)])){
    const rows=results(binders,query);
    const key=JSON.stringify({clear:!!query,empty:!rows.length,rows:rows.map(r=>r.name)});
    if(!groups.has(key)){
      const slug=query===' '?'space':query;
      const id=baseline.get(query)||'uikit-search-case-'+slug;
      assert.match(id,/^uikit-[a-z-]+$/);
      groups.set(key,{id,query,baseline:baseline.has(query),rows,key,queries:[]});
    }
    groups.get(key).queries.push(query);
  }
  const cases=[...groups.values()];
  assert.equal(new Set(cases.map(c=>c.id)).size,cases.length);
  const labels=new Set(cases.flatMap(c=>c.rows.map(r=>r.name)));
  return {sourceSHA256:hash(source),fields:fields.length,substrings:words.size,lists:cases.length,
    rows:cases.reduce((n,c)=>n+c.rows.length,0),labels:labels.size,cases};
}

export function screen(c){
  const term=c.query===' '?'one space':c.query?'“'+c.query+'”':'';
  const title=term?'Search for '+term:'Start a search';
  const steps=['Home','Search Cards','Tap the search field',...(term?['Enter '+term]:[])];
  const note=c.rows.length?c.rows.map(r=>r.binder+' shows '+r.summary+'.').join(' '):'No cards or binders match this query.';
  return {id:c.id,title,group:'Search results',app:'TCGer',build:'uikit',steps,image:c.id+'.png',
    url:'?tcger=uikit&focus=1',note};
}

export function destinations(c){
  return [...c.rows.map(r=>({name:r.name,to:r.target,label:r.binder,kind:'result'})),
    ...(c.query?[{name:clear,to:all,label:clear,kind:'clear'}]:[]),
    {name:'Cancel',to:home,label:'Cancel',kind:'cancel'}];
}

export function checkTap(t,byId){
  assert(t.reachable&&!t.disabled&&t.touch.trusted&&t.touch.pointer==='touch');
  assert.equal(t.hit,t.touch.tag);
  assert(t.x>=0&&t.x<402&&t.y>=0&&t.y<874);
  assert(Math.hypot(t.touch.x-t.x,t.touch.y-t.y)<=1);
  const c=byId.get(t.from);
  if(c){
    const choices=destinations(c).filter(a=>a.name===t.name);
    assert.equal(choices.length,1);
    assert.equal(t.to,choices[0].to);
    return;
  }
  const expected=new Map([[home,['Search Cards','uikit-search']],['uikit-search',[inputName,all]],
    ['uikit-first',['‹ Back',home]],['uikit-trade',['‹ Back',home]]]);
  assert.deepEqual([t.name,t.to],expected.get(t.from));
}

// At this fixed viewport Chromium can round a few shades differently
// on the two outer corners of the keyboard. All search content must match.
export function keyboardRimErrors(a,b,alternates){
  const {width,height,channels,depth}=a;
  if(width!==402||height!==874||depth!==8||![3,4].includes(channels)||
    width!==b.width||height!==b.height||channels!==b.channels||depth!==b.depth||
    a.data.length!==width*height*channels||a.data.length!==b.data.length)return Infinity;
  let count=0,corners=0;
  for(let i=0;i<a.data.length;i+=channels){
    if(channels===4&&a.data[i+3]!==b.data[i+3])return Infinity;
    const red=a.data[i]-b.data[i],green=a.data[i+1]-b.data[i+1],blue=a.data[i+2]-b.data[i+2];
    if(!red&&!green&&!blue)continue;
    const x=(i/channels)%width,y=Math.floor(i/(width*channels));
    // The held key has another rounded surface, measured in the same
    // frame. Only allow antialiasing along its four outer corner edges.
    if(alternates){
      const left=x+.5-alternates.x,top=y+.5-alternates.y;
      const dx=Math.min(left,alternates.width-left),dy=Math.min(top,alternates.height-top);
      if(Math.min(dx,dy)>=-1&&Math.min(dx,dy)<=2.5&&Math.max(dx,dy)<=18&&
        Math.max(Math.abs(red),Math.abs(green),Math.abs(blue))<=4&&++corners<=32)continue;
    }
    if(y<546||y>547||x>=24&&x<width-24||red!==green||red!==blue||Math.abs(red)>8||++count>16)return Infinity;
  }
  return count+corners;
}
