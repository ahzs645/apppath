import test from 'node:test';
import assert from 'node:assert/strict';
import * as project from './tcger-project.js';
import * as release from './tcger-release.js';

const name='Rares or foils';
const summary='2 rules (any rule)';
const card=(y,i)=>['Pikachu',100,y,65,i];
function sample(rows=[card(200,5),card(356,6)]){
  const actions=[],stops={},checks=[];
  return {actions,stops,checks,
    tap:(x,y)=>actions.push([x,y]),
    field:(x,y,value)=>actions.push(value),
    textTap:label=>actions.push(label),
    ready:(yes,no)=>{
      checks.push({yes,no});
      return {front:4,texts:[card(90,1),...rows]};
    },
    capture:(id,title,group,path,yes,no)=>{
      assert.equal(group,'Collections');
      assert(!stops[id]);
      stops[id]={yes,no,path};
    },
  };
}

for(const [build,app] of Object.entries({project,release})){
  test(build+' verifies both match modes and returns to the saved folder list',async()=>{
    const ctx=sample(),store=app===release;
    assert.equal(app.order.filter(k=>k==='smartFolderAny').length,1);
    assert(!app.reusable.includes('smartFolderAny'));
    await app.flows.smartFolderAny(ctx);
    assert.deepEqual(ctx.actions.slice(2),['New Smart Folder',name,'Add Rule','Rarity',
      'Add Rule','Foil Only','Any Rule','Save',name,store?'Done':[37,84]]);
    const all=ctx.stops['smart-folder-all'],any=ctx.stops['smart-folder-any'];
    assert(all.yes.includes('Foil cards only')&&all.yes.includes('Card must match ALL rules'));
    assert(any.yes.includes('Card must match ANY rule')&&any.no.includes('Card must match ALL rules'));
    const results=ctx.stops['smart-folder-matches'];
    assert(results.yes.includes(store?'3 cards match':'4 cards match'));
    assert((store?results.no:results.yes).includes('Lightning Bolt'));
    assert.deepEqual(results.path,[...ctx.stops['smart-folder-list'].path,name]);
    const returned=ctx.checks.at(-1);
    assert([name,summary,'Search binders'].every(label=>returned.yes.includes(label)));
    assert(returned.no.includes(store?'3 cards match':'4 cards match'));
  });
}

test('a background row or duplicate text at the same position cannot stand in for a second copy',async()=>{
  const ctx=sample([card(200,5),card(200,7)]);
  await assert.rejects(release.flows.smartFolderAny(ctx),/two separate Pikachu rows/);
  assert(!ctx.stops['smart-folder-matches']);
});
