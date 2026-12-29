const {test}=require('node:test');
const assert=require('node:assert/strict');
const {prices,shown}=require('./tcger-prices.cjs');

test('the same USD amount can use either label in the two offline libraries',()=>{
  for(const id of ['release-library','release-trade-binder']){
    const aliases=prices(id,['US$18.50','Done']);
    assert.deepEqual(aliases,{'US$18.50':'$18.50'});
    for(const value of ['US$18.50','$18.50'])assert(shown([value],'US$18.50',aliases));
    for(const value of ['18.50','CAD$18.50','$18.51','US$18.5','MSRP $18.50','CA$18.50'])
      assert(!shown([value],'US$18.50',aliases));
  }
});
test('both variants must disappear when prices are hidden',()=>{
  const aliases=prices('project-binder-hidden',['$25,000.00']);
  assert(shown(['US$25,000.00'],'$25,000.00',aliases));
  assert(!shown(['$18.50'],'$25,000.00',aliases));
});
test('no alias for text input or selected currency, preserve MSRP',()=>{
  assert.equal(prices('project-currency',['$18.50']),undefined);
  assert.equal(prices('release-library',['a$1.50','CA$18.50','USD','Show Pricing']),undefined);
  const a=prices('release-sealed-magic',['MSRP $287.64']);
  assert(shown(['MSRP US$287.64'],'MSRP $287.64',a));
  assert(!shown(['US$287.64'],'MSRP $287.64',a));
});
