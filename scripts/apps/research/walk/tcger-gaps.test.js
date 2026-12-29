import {test} from 'node:test';
import assert from 'node:assert/strict';
import {intermediateStates} from './tcger-gaps.js';

const tap=(from,to,label)=>({from,to,action:{kind:'tap',label}});
const list={modal:false,titles:['List']},sheet={modal:true,titles:['Choose a print']};
const session={ok:true,stops:[{state:'a'},{state:'c'}],nodes:{a:list,d:sheet,b:sheet,c:sheet},
  events:[tap('a','d','Choose'),{from:'d',to:'b',action:{kind:'settle'}},tap('b','c','Use'),
          tap('c','a','Done'),tap('a','b','Other'),tap('b','c','Use')]};
const accept=s=>s.ok;

test('a settling animation counts once at the state before the next input',()=>{
  const result=intermediateStates({picker:session},accept);
  assert.equal(result.intermediate,1);
  assert.equal(result.namedSheets,1);
  assert.equal(result.review[0].key,'b');
  assert.equal(result.review[0].examples.length,2);
});

test('a complete capture from a sibling path covers a gap within the same build',()=>{
  const other={...session,stops:[{state:'b'}]};
  assert.equal(intermediateStates({picker:session,other},accept).sheets,0);
  assert.equal(intermediateStates({picker:session,other:{...other,ok:false}},accept).sheets,1);
  assert.equal(intermediateStates({picker:session}).sessions,0);
});

test('an input that settles back to its initial state contributes no gap',()=>{
  const events=[tap('b','d','Select'),{from:'d',to:'b',action:{kind:'settle'}},tap('b','c','Use')];
  assert.equal(intermediateStates({picker:{...session,events}},accept).intermediate,0);
});
