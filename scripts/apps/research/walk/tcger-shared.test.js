import assert from 'node:assert/strict';
import test from 'node:test';
import {sharedRoute} from './tcger-shared.js';

const tap=(from,to,props)=>({from,to,action:{kind:'tap',...props}});
const search=(id,label,to,x=398)=>({id,state:'search',after:1,events:[
  tap('dashboard','search',{x,y:84}),tap('search',to,{label})
]});
const details=(id,owner,to=owner)=>({id,state:'details',after:2,events:[
  tap(owner,'menu',{hold:750}),tap('menu','details',{label:'Card Details'}),
  tap('details',to,{label:'Done'})
]});

test('matching Home search image needs both observed branches',()=>{
  const a=search('release-search','Filters','filter');
  const b=search('release-search-start','Magic','game');
  assert(sharedRoute(b,a));
  for(const other of [{...b,id:'another-page'},{...b,state:'other'},
    search(b.id,'Magic','filter'),search(b.id,'Magic','game',302),search(b.id,'Filters','game')]){
    assert.equal(sharedRoute(a,other),undefined);
  }
});
test('both details paths must return to their own distinct originating list',()=>{
  const a=details('project-owned-details','owned');
  const b=details('project-catalog-details','catalog');
  assert(sharedRoute(a,b));
  assert.equal(sharedRoute(a,details(b.id,'owned')),undefined);
  assert.equal(sharedRoute(a,details(b.id,'catalog','unrelated')),undefined);
  delete a.events[0].action.hold;
  assert.equal(sharedRoute(a,b),undefined);
});
