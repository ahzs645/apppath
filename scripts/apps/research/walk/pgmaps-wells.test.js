import assert from 'node:assert/strict';
import {test} from 'node:test';
import {checkCounts,wellCases,wellCounts} from './pgmaps-wells.js';

test('the BCER walk covers each valid well filter and layer combination once',()=>{
  const cases=wellCases().flatMap(({o,p,variants})=>variants.map(item=>[o,p,item]));
  assert.equal(cases.length,18);
  assert.equal(new Set(cases.map(([, ,v])=>v.key)).size,18);
  const signatures=cases.map(([o,p,v])=>[o,p,v.heat,v.points].join('/'));
  for(const o of [0,1,2])for(const p of [0,1])for(const heat of [false,true])for(const points of [true,false]){
    assert.equal(signatures.includes([o,p,heat,points].join('/')),heat||points);
  }
});

test('the original loaded counts determine which BCER filter results are plausible',()=>{
  const all=wellCounts('Summary\n39,506 visible · 21,140 horizontal ·\n19,822 producing');
  assert.deepEqual(all,[39506,21140,19822]);
  checkCounts(all,all,0,0);
  checkCounts([18366,0,5000],all,2,0);
  checkCounts([19822,14822,19822],all,0,1);
  checkCounts([14822,14822,14822],all,1,1);
  assert.throws(()=>checkCounts(all,all,1,0));
  assert.throws(()=>checkCounts([18366,0,5000],all,2,1));
  assert.throws(()=>wellCounts('283 results'));
});
