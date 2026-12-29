import test from 'node:test';
import assert from 'node:assert/strict';
import {tour} from './tour.js';

test('Every supported tab count, from every possible first screen',()=>{
 for(let count=1;count<=8;count++){
  const tabs=Array.from({length:count},(_,i)=>'tab '+i);
  for(const start of tabs){
   const path=tour(tabs,start);
   assert.equal(path[0],start);
   assert.equal(path.at(-1),start);
   assert.equal(path.length,count*(count-1)+1);
   const edges=new Set(path.slice(1).map((to,i)=>path[i]+'/'+to));
   for(const a of tabs)for(const b of tabs)assert.equal(edges.has(a+'/'+b),a!==b);
   assert.deepEqual(path,tour(tabs,start));
  }
 }
});
test('Ambiguous states fail before execution',()=>{
 for(const args of [[[]],[['Home','Home']],[['Home'],'Unknown']])assert.throws(()=>tour(...args));
});
