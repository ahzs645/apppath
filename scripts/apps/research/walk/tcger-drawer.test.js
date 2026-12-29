import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectDrawer,inspectQuery} from './tcger-drawer.js';

const rect=[16,130,300,40];
const tab=[12,782,378,64];
const view={paint:{text:18,sf:18},front:10,sheetY:62,device:[402,874],glass:[tab,rect],
  texts:[['Search',326,155,55,24]],
  icons:[['symbol:xmark.circle.fill',275,150,2],['symbol:magnifyingglass',38,150,22]]};
test('only a foreground Clear inside the search capsule counts',()=>{
  assert.equal(inspectDrawer(view,false).clear,undefined);
  assert.throws(()=>inspectDrawer(view,true),/Clear/);
  const filled={...view,icons:[...view.icons,['symbol:xmark.circle.fill',294,150,26]]};
  assert.deepEqual(inspectDrawer(filled,true).clear,[294,150]);
  assert.throws(()=>inspectDrawer(filled,false),/Clear/);
});
test('a glass tab bar or a button from a covered sheet cannot satisfy search',()=>{
  assert.throws(()=>inspectDrawer({...view,glass:[tab]},false),/capsule/);
  assert.throws(()=>inspectDrawer({...view,texts:[['Search',326,155,55,3]]},false),/Search button/);
});
test('hidden binder labels neither supply a result nor obstruct clearing',()=>{
  const terms={prompt:'Search for cards...',match:'Lightning Bolt',query:'Lightning Bolt'};
  const texts=[...view.texts,[terms.query,16,345,83,1],[terms.query,16,1200,83,33]];
  const empty={...view,texts:[...texts,[terms.prompt,53,155,143,22]]};
  inspectQuery(empty,terms,false);
  const filled={...view,texts:[...texts,[terms.query,53,155,101,22]],
    icons:[...view.icons,['symbol:xmark.circle.fill',294,150,26]]};
  assert.throws(()=>inspectQuery(filled,terms,true),/foreground result/);
  const result=[terms.match,42,393,81,32];
  inspectQuery({...filled,texts:[...filled.texts,result]},terms,true);
  assert.throws(()=>inspectQuery({...empty,texts:[...empty.texts,result]},terms,false),/foreground result/);
});
