const {test}=require('node:test');
const assert=require('node:assert/strict');
const {inputModel,binders,packWells,packPicks}=require('./input-model.cjs');

function sample(){
  const ids=new Set(['home','first','space','empty']);
  const rows=[{name:'First · 1 copy',target:'first',summary:'1 copy',binder:'First'}];
  const model={sourceSHA256:'same',substrings:2,cases:[
    {id:'home',query:'',queries:[''],rows},
    {id:'space',query:' ',queries:[' ','s'],rows},
    {id:'empty',query:'comet',queries:['comet'],rows:[]},
  ]};
  const evidence=Object.fromEntries(model.cases.map(({id,query,rows})=>[id,{query,resultLabels:rows.map(r=>r.name)}]));
  return {ids,model,run:{sourceSHA256:'same',summary:{lists:3},evidence}};
}
test('omits untested inputs when the reports are absent',()=>{
  assert.deepEqual(inputModel([],__dirname),{});
});
function binderFixture(){
  const cards=Array.from({length:8},(_,i)=>({name:'Card '+i,tcg:'Sample',price:i+0.5}));
  const evidence={},screens=[];
  for(let a=1;a<=8;a++)for(let b=0;b<=8;b++){
    const id='uikit-pick-'+a+(b?'-'+b:'');
    screens.push({id});
    const rows=[{...cards[a-1],copies:a===b?2:1}];
    if(b&&a!==b)rows.push({...cards[b-1],copies:1});
    const totals={binders:3,unique:a===b?9:10,copies:14,value:129+a+b-1};
    evidence[id]={rows,selected:'Collections',picks:b?[a,b]:[a],totals,totalsVerified:!!b};
  }
  return [{cards,evidence,screens,summary:{complete:true}},new Set(Object.keys(evidence))];
}
test('ordered picks preserve reversed rows and a repeat contributes two copies',()=>{
  const {cases}=packPicks(...binderFixture());
  assert.equal(cases.length,72);
  const read=key=>cases.find(row=>row.id==='uikit-pick-'+key);
  assert.deepEqual(read('2-3').rows,read('3-2').rows.toReversed());
  assert.deepEqual(read('2-3').dashboard,read('3-2').dashboard);
  assert.equal(read('8-8').value,15);
  assert.equal(read('8-8').rows[0].copies,2);
  assert.equal(read('8-8').dashboard.unique,9);
  assert.equal(read('8').dashboard,undefined);
});
test('incomplete binder reports, missing screens and bad counts cannot populate Inputs',()=>{
  const [file,ids]=binderFixture();
  assert.equal(packPicks({...file,summary:{complete:false}},ids),undefined);
  assert.throws(()=>packPicks(file,new Set()),/Missing binder/);
  const item=file.evidence['uikit-pick-2-1'];
  item.rows.reverse();
  assert.throws(()=>packPicks(file,ids),/rows/);
  item.rows.reverse();
  item.totals.copies++;
  assert.throws(()=>packPicks(file,ids),/totals/);
});
test('equivalent searches preserve whitespace and their representative',()=>{
  const {ids,model,run}=sample();
  const data=binders(model,run,ids);
  assert.deepEqual(data[1],{id:'space',query:' ',queries:[' ','s'],rows:[{target:'first',summary:'1 copy',binder:'First'}]});
  assert.equal(data[0].query,'');
});
test('a result needs the correct revision, row labels, query set and destination',()=>{
  const {ids,model,run}=sample();
  assert.throws(()=>binders(model,{...run,sourceSHA256:'wrong'},ids),/different app/);
  ids.delete('first');
  assert.throws(()=>binders(model,run,ids),/Unverified tap/);
  ids.add('first');
  model.cases[1].queries.push('');
  assert.throws(()=>binders(model,run,ids),/Duplicate input/);
  model.cases[1].queries.pop();
  run.evidence.space.resultLabels=['Wrong label'];
  assert.throws(()=>binders(model,run,ids),/results changed/);
});
function dataset(){
  const rows=[[3,1,2],[2,1,2],[1,1,1],[1,1,1],[2,0,1],[1,0,1]];
  const results=rows.map(([visible,horizontal,producing],i)=>({area:'all',visible,horizontal,producing,
    id:'wells-'+['all','all-producing','horizontal','horizontal-producing','vertical','vertical-producing'][i]}));
  return {results,summary:{filterCombinations:6,options:1,mapped:3,empty:0}};
}
test('one row per filter and per area, including legitimate zeroes',()=>{
  const input=dataset();
  input.results.push(...input.results.map(r=>({...r,area:'Local',visible:0,horizontal:0,producing:0})));
  Object.assign(input.summary,{filterCombinations:12,options:2,empty:6});
  const out=packWells(input);
  assert.deepEqual(out.areas[1],['Local',Array(6).fill([0,0,0])]);
  assert.deepEqual(out.areas[0][1][5],[1,0,1]);
});
test('catches mismatched totals and displaced filters',()=>{
  const input=dataset();
  input.results[2].visible=2;
  assert.throws(()=>packWells(input));
  input.results.reverse();
  assert.throws(()=>packWells(input),/Filter order/);
});
