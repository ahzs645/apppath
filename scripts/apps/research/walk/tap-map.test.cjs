// Lightweight Swift presentation fixtures, no Swift compiler or browser needed.
const test=require('node:test');
const assert=require('node:assert/strict');
const {tapMap}=require('./tap-map.cjs');

const tap=(x,y)=>({kind:'tap',x,y});
const open=tap(398,84),magic=tap(291,201);
function run(states,actions,ids){
  const nodes=Object.fromEntries(states.map(s=>[s,{modal:!['dashboard','wishes'].includes(s),captures:[]}]));
  const events=actions.map((action,i)=>({from:states[i],to:states[i+1],action,changed:states[i]!==states[i+1]}));
  const stops=Object.entries(ids).map(([n,id])=>{
    const state=states[n];
    nodes[state].captures.push(id);
    return {state,after:Number(n),id};
  });
  const captures=stops.map(({id,state})=>({id,hash:'image-'+state}));
  return {ok:true,nodes,events,stops,captures};
}
function links(...sessions){
  const captures=sessions.flatMap(s=>s.captures);
  const rows=captures.map(({id})=>({id,app:'TCGer',build:'release',asset:id,width:440,height:956}));
  const assets=captures.map(({id,hash})=>({id,digest:hash}));
  return tapMap(rows,assets,{release:{sessions}},{},{},{});
}
function searches(){
  const home=run(['dashboard','dashboard','filters'],[tap(70,904),open],
    {0:'release-dashboard',2:'release-search'});
  const wishes=run(['wishes','list','tools','find'],[tap(101,258),tap(400,102),tap(204,113)],
    {2:'release-wishlist-tools',3:'release-wishlist-find'});
  const catalog=run(['dashboard','find','magic'],[open,magic],{2:'release-search-magic'});
  return {home,wishes,catalog};
}

test('an uncaptured Home sheet neither enters wishlist search nor borrows it as a Magic origin',()=>{
  const {home,wishes,catalog}=searches();
  const map=links(home,wishes,catalog);
  assert.deepEqual(map['release-wishlist-tools'],[{x:204,y:113,to:'release-wishlist-find'}]);
  assert.equal(map['release-wishlist-find'],undefined);
  assert.deepEqual(map['release-dashboard'],[
    {x:398,y:84,to:'release-search'},
    {x:398,y:84,to:'release-search-magic',steps:[open,magic]}
  ]);
});

test('same presenter joins survive two owners of one visible state, no-ops and settling',()=>{
  const {home,wishes,catalog}=searches();
  const entry=run(['dashboard','dashboard','loading','find'],[tap(70,904),{...open,ms:810},{kind:'settle'}],
    {3:'release-search-start'});
  const map=links(home,wishes,catalog,entry);
  assert.deepEqual(map['release-dashboard'].map(t=>t.to),['release-search','release-search-start']);
  assert.deepEqual(map['release-search-start'],[{x:291,y:201,to:'release-search-magic'}]);
  assert.equal(map['release-wishlist-find'],undefined);
});

test('identical gestures on different tabs do not share a return stack',()=>{
  const home=run(['dashboard','find','dashboard'],[open,tap(62,100)],{0:'home',1:'home-search'});
  const wishes=run(['wishes','find','wishes'],[open,tap(62,100)],{0:'wishes'});
  assert.deepEqual(links(home,wishes),{
    home:[{x:398,y:84,to:'home-search'}],
    'home-search':[{x:62,y:100,to:'home'}]
  });
});

test('a new presentation after dismissal cannot reuse a modal from another control or hold',()=>{
  for(const other of [tap(21,84),{...open,hold:750}]){
    const both=run(['dashboard','find','dashboard','find','magic'],[open,tap(62,100),other,magic],
      {0:'home',1:'first',4:'result'});
    const map=links(both);
    assert.deepEqual(map.first,[{x:62,y:100,to:'home'}]);
    assert.deepEqual(map.home.find(t=>t.to==='result').steps,[other,magic]);
    assert.equal(map.home.filter(t=>t.to==='first').length,1);
  }
});

test('duplicate witnesses of one ID agree, distinct aliases require an exact stop',()=>{
  const {home,catalog}=searches();
  const witness=id=>run(['dashboard','find'],[open],{1:id});
  const same=links(home,witness('first'),witness('first'),catalog);
  assert.deepEqual(same.first,[{x:291,y:201,to:'release-search-magic'}]);
  const aliases=links(home,witness('first'),witness('second'),catalog);
  assert.equal(aliases.first,undefined);
  assert.equal(aliases.second,undefined);
  assert.deepEqual(aliases['release-dashboard'].filter(t=>!t.steps).map(t=>t.to),['first','release-search','second']);
  assert.deepEqual(aliases['release-dashboard'].find(t=>t.to==='release-search-magic').steps,[open,magic]);
});

test('an unknown presenter allows witnessed stops but cannot supply cross-session origins',()=>{
  const exact=run(['find','magic'],[magic],{0:'first',1:'second'});
  const other=run(['find','new'],[tap(14,84)],{1:'third'});
  assert.deepEqual(links(exact,other),{first:[{x:291,y:201,to:'second'}]});
});
