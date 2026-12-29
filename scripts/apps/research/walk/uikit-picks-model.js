// Independent oracle for the finite, two-choice sample binder in App.swift.
import assert from 'node:assert/strict';
import {hash} from './uikit-search-model.js';

export const demo='Weekend trades',note='Ready for Saturday',color='Teal';
export const picker='uikit-samples',pickId=picks=>'uikit-pick-'+picks.join('-');
export const priceText=value=>'$'+value.toFixed(2);
const cents=price=>Math.round(price*100);

export function fixture(source,baseline){
  for(const code of ['collections.reversed().flatMap { $0.cards }.filter { seen.insert($0.id).inserted }',
    'collections[i].cards[j].copies += 1','copy.copies = 1','collections[i].cards.append(copy)',
    'Text(card.price.priceText)','cards.reduce(0) { $0 + $1.price * Double($1.copies) }'])
    assert(source.includes(code),'Review the Swift sample rules '+code);
  const binders=[...source.matchAll(/Collection\(id: "[^"]+", colorHex: "[^"]+", cards: \[([^\]]+)\]/g)]
    .map(([,body])=>[...body.matchAll(/CollectionCard\(id: "([^"]+)", tcg: "([^"]+)", icon: "([^"]+)", color: \.\w+, price: ([0-9.]+), copies: (\d+)\)/g)]
      .map(([,name,tcg,icon,price,copies])=>({name,tcg,icon,price:Number(price),copies:Number(copies)})));
  assert.deepEqual(binders.map(b=>b.length),[5,3]);
  const stock=binders.reverse().flat();
  const seen=new Set(),samples=stock.filter(c=>!seen.has(c.name)&&seen.add(c.name));
  const cards=samples.map(({name,tcg,price})=>({name,tcg,price}));
  const options=baseline.labels.filter(s=>s.endsWith(' Add'));
  assert.equal(baseline.id,picker);
  assert.equal(cards.length,8);
  assert.equal(options.length,8);
  cards.forEach((c,i)=>assert(options[i].endsWith(' '+c.name+' '+c.tcg+' Add'),'Picker order changed'));
  const initial={binders:binders.length,unique:stock.length,copies:stock.reduce((n,c)=>n+c.copies,0),
    value:stock.reduce((n,c)=>n+cents(c.price)*c.copies,0)/100};
  assert.deepEqual(initial,{binders:2,unique:8,copies:12,value:129});
  return {sourceSHA256:hash(source),initial,cards,options,icons:samples.map(c=>c.icon)};
}

export function expected(model,picks){
  assert([1,2].includes(picks.length)&&picks.every(n=>Number.isInteger(n)&&n>=1&&n<=8));
  const counts=new Map();
  for(const n of picks)counts.set(n,1+(counts.get(n)||0));
  const rows=[...counts].map(([n,copies])=>({...model.cards[n-1],copies}));
  const labels=['SwiftUI content','‹ Back',demo,'Add card',note,...[...counts].flatMap(([n,copies])=>{
    const card=model.cards[n-1];
    return [model.icons[n-1],card.name,priceText(card.price),'−',String(copies),'+'];
  })];
  const {binders,unique,copies,value}=model.initial;
  const totals={binders:binders+1,unique:unique+rows.length,copies:copies+picks.length,
    value:(cents(value)+rows.reduce((n,r)=>n+cents(r.price)*r.copies,0))/100};
  return {id:pickId(picks),picks,rows,totals,labels};
}

export function statistics({binders,unique,copies,value}){
  return ['Folder BINDERS '+binders,'Rectangle Stack Fill UNIQUE CARDS '+unique,
    'Square On Square TOTAL COPIES '+copies,'Dollarsign Circle Fill EST. VALUE '+priceText(value)];
}

const ids=[1,2,3,4,5,6,7,8];
// Start with a duplicate and opposite orders of the first and last cards.
// A small smoke run must include a scroll in each of the two pickers.
export const pairs=ids.flatMap(i=>ids.map(j=>[i,j])).sort((a,b)=>{
  const rank=([i,j])=>i===1&&j===1?0:i===1&&j===8?1:i===8&&j===1?2:i===j?3:4;
  return rank(a)-rank(b);
});

export function screen(model,picks){
  const {id,rows}=expected(model,picks);
  const steps=['Collections','New Binder','Enter “'+demo+'”','Add “'+note+'”',color,'Create'];
  for(const [i,n] of picks.entries()){
    steps.push(i?'Add card':'Add a sample card');
    if(n===8)steps.push('Scroll down');
    steps.push(model.cards[n-1].name);
  }
  const title=picks.length===2&&rows.length===1?'Two copies of '+rows[0].name:
    rows.map(r=>r.name).join(' then ');
  const total=rows.reduce((n,c)=>n+cents(c.price)*c.copies,0)/100;
  return {id,title,group:'Sample combinations',app:'TCGer',build:'uikit',steps,image:id+'.png',
    url:'?tcger=uikit&focus=1',picks,note:demo+' contains '+rows.map(r=>r.copies+' × '+r.name).join(' and ')+
      ' worth '+priceText(total)+'.'};
}

export function checkRows(visit,aim){
  assert.deepEqual(visit.labels,aim.labels,'Unexpected name, unit price, quantity or row order for '+aim.id);
  assert.deepEqual(visit.actions,['‹ Back','Add card',...aim.rows.flatMap(()=>['−','+'])]);
  const controls=visit.hits.filter(h=>h.name==='+');
  assert.equal(controls.length,aim.rows.length);
  for(const [i,h] of controls.entries()){
    assert(h.reachable&&!h.disabled&&h.y>110&&h.y<800&&(!i||controls[i-1].y<h.y));
  }
}

export function checkTarget(t){
  const e=t.touch;
  assert(t.reachable&&!t.disabled&&e?.trusted,'Missing trusted input on '+t.name);
  assert(t.x>=0&&t.x<402&&t.y>=0&&t.y<874);
  assert(e.tag&&e.tag===(t.kind==='scroll'?'CANVAS':t.hit),'Input landed on another element');
  if(t.kind==='tap'||t.kind==='scroll'){
    assert(Math.hypot(e.x-t.x,e.y-t.y)<=1.5);
    if(t.kind==='tap')assert(e.type==='pointerdown'&&e.pointer==='touch');
    else assert(e.type==='wheel'&&e.dx===0&&e.dy===90&&t.dx===0&&t.dy===90);
  }else{
    assert(['fill','blur'].includes(t.kind));
    assert.equal(e.type,t.kind==='fill'?'input':'blur');
    assert.equal(e.name,t.name);
    if(t.kind==='fill')assert.equal(e.value,t.value);
  }
}

export function link(model,from,picks,targets){
  const n=picks.at(-1),choice=model.options[n-1],second=picks.length===2;
  assert.equal(from,second?pickId([picks[0]]):picker);
  const expected=[...second?['Add card']:[],...n===8?['scroll']:[],choice];
  assert.deepEqual(targets.map(t=>t.kind==='scroll'?'scroll':t.name),expected);
  const steps=targets.map(t=>{
    checkTarget(t);
    const {kind,name,x,y,dx,dy}=t;
    if(kind==='scroll')return {kind,x,y,dx,dy};
    assert.equal(kind,'tap');
    return {kind,name,x,y};
  });
  const {x,y}=steps[0];
  return {from,to:pickId(picks),x,y,label:model.cards[n-1].name,...steps.length>1?{steps}:{}};
}
