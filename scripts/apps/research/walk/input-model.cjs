// Include only inputs with a checked source or browser run. Do not treat
// an equivalent query or a calculated row as another visited screen.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');

const modes=['all','all-producing','horizontal','horizontal-producing','vertical','vertical-producing'];
function binders(model,run,ids){
  assert.equal(model.sourceSHA256,run.sourceSHA256,'Search evidence is for a different app');
  assert.equal(model.cases.length,run.summary.lists);
  const seen=new Set();
  const search=model.cases.map(({id,query,queries,rows})=>{
    const proof=run.evidence[id];
    assert(ids.has(id)&&proof&&proof.query===query,'Search screenshot missing '+id);
    assert.deepEqual(proof.resultLabels,rows.map(row=>row.name),id+' results changed');
    assert(queries.includes(query));
    for(const q of queries){
      assert.equal(typeof q,'string');
      assert(!seen.has(q),'Duplicate input '+q);
      seen.add(q);
    }
    assert(rows.every(row=>ids.has(row.target)),'Unverified tap target for '+id);
    return {id,query,queries,rows:rows.map(({binder,target,summary})=>({binder,target,summary}))};
  });
  assert.equal(seen.size,model.substrings+2);
  assert(seen.has('')&&search.filter(r=>!r.rows.length).length===1);
  return search;
}

function packWells({summary,results}){
  assert.equal(results.length,summary.filterCombinations);
  const byArea=new Map();
  for(const {area,id,visible,horizontal,producing} of results){
    assert(typeof area==='string'&&area.trim(),'Missing area');
    if(!byArea.has(area))byArea.set(area,[]);
    const bucket=byArea.get(area);
    assert.equal(id,'wells-'+modes[bucket.length],'Filter order for '+area);
    assert([visible,horizontal,producing].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=visible));
    bucket.push([visible,horizontal,producing]);
  }
  assert.equal(byArea.size,summary.options);
  assert.equal(byArea.get('all')[0][0],summary.mapped);
  assert.equal(results.filter(r=>r.visible===0).length,summary.empty);
  for(const [area,rows] of byArea){
    assert.equal(rows.length,6,area);
    const [all,gas,h,hg,v,vg]=rows;
    assert.equal(all[0],h[0]+v[0]);
    assert.equal(all[2],gas[0]);
    assert.equal(all[1],h[0]);
    assert.equal(gas[0],hg[0]+vg[0]);
    for(const r of [gas,hg,vg])assert.equal(r[2],r[0]);
    for(const r of [h,hg])assert.equal(r[1],r[0]);
    for(const r of [v,vg])assert.equal(r[1],0);
  }
  return {summary,areas:[...byArea],modes};
}

// The order of rows in the new binder follows insertion order. A repeat
// increments that row's quantity. Do not merge A,B with B,A, even though
// both sequences add the same amount to the dashboard.
function packPicks({cards,summary,screens,evidence},ids){
  if(!summary?.complete)return;
  assert.equal(cards.length,8);
  assert.equal(new Set(cards.map(c=>c.name)).size,8);
  for(const {price,name,tcg} of cards){
    assert(typeof name==='string'&&name&&typeof tcg==='string'&&tcg);
    assert(Number.isSafeInteger(price*100)&&price>0);
  }
  const entries=new Set(screens.map(s=>s.id));
  assert.equal(entries.size,72);
  assert.equal(screens.length,72);
  const cases=[];
  for(let i=1;i<=8;i++)for(let j=0;j<=8;j++){
    const picks=j?[i,j]:[i],id='uikit-pick-'+picks.join('-');
    const row=evidence[id];
    assert(ids.has(id)&&entries.has(id)&&row,'Missing binder capture '+id);
    assert.equal(row.selected,'Collections');
    assert.deepEqual(row.picks,picks);
    const expected=[...new Set(picks)].map(n=>({...cards[n-1],copies:picks.filter(v=>v===n).length}));
    assert.deepEqual(row.rows,expected,id+' rows');
    const value=picks.reduce((v,k)=>v+cards[k-1].price,0);
    if(j){
      assert.equal(row.totalsVerified,true,id+' needs a dashboard check');
      assert.deepEqual(row.totals,{binders:3,unique:8+expected.length,copies:14,value:129+value},id+' totals');
    }
    cases.push({id,picks,rows:expected,value,...(j?{dashboard:row.totals}:{})});
  }
  return {cards,cases};
}

function inputModel(rows,root=process.env.WALK_OUT||'dist/new/walk'){
  const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
  const data={};
  if(fs.existsSync(path.join(root,'uikit-search/verified.json'))){
    data.search=binders(read('uikit-search/cases.json'),read('uikit-search/verified.json'),
      new Set(rows.filter(r=>r.build==='uikit').map(r=>r.id)));
  }
  if(fs.existsSync(path.join(root,'uikit-picks/verified.json'))){
    const picks=packPicks(read('uikit-picks/verified.json'),
      new Set(rows.filter(r=>r.build==='uikit').map(r=>r.id)));
    if(picks)data.picks=picks;
  }
  if(fs.existsSync(path.join(root,'wells/area-report.json')))
    data.wells=packWells(read('wells/area-report.json'));
  return data;
}
module.exports={inputModel,binders,packWells,packPicks};
