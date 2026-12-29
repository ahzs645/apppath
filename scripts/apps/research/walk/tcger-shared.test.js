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
test('the binder row is shared only for the copy and swipe branches',()=>{
  const scroll={from:'top',to:'rows',action:{kind:'scroll',dy:407}};
  const a={id:'release-binder-middle',state:'rows',after:1,events:[
    scroll,tap('rows','copies',{icon:'chevron.down'})
  ]};
  const drag={kind:'drag',x:134,y:574,x2:288,y2:574};
  const b={id:'release-card-print-row',state:'rows',after:1,events:[
    scroll,{from:'rows',to:'actions',action:drag}
  ]};
  assert(sharedRoute(b,a));
  assert.equal(sharedRoute(a,{...b,events:[scroll,a.events[1]]}),undefined);
  drag.x2=120;
  assert.equal(sharedRoute(a,b),undefined);
});
test('empty and populated binders reuse the picker before different queries',()=>{
  const picker=(id,from,props,value)=>({id,state:'picker',after:1,events:[
    tap(from,'picker',props),tap('picker','typing',{label:'Search for cards...'}),
    {from:'typing',to:'typed',action:{kind:'input',value}}
  ]});
  const a=picker('project-binder-first-card','empty',{label:'Add Your First Card'},'Lotus');
  const b=picker('project-binder-add-again','populated',{x:357,y:84},'NoSuchCard');
  assert(sharedRoute(a,b));
  assert.equal(sharedRoute(b,{...a,events:a.events.slice(0,2)}),undefined);
  b.events[2].action.value='Lotus';
  assert.equal(sharedRoute(a,b),undefined);
});
