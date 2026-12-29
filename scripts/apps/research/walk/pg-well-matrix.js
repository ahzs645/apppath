// Validate the full orientation × production × area matrix through the
// pinned PGMaps mobile functions. This is a data check, not a screenshot.
// Give it a local copy of BCER_DATA_BASE/wells/search.json.gz. Only the
// resulting counts and hash need to accompany a review.
import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync,renameSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {wellCases} from './pgmaps-wells.js';

const file=process.argv[2],output=process.argv[3]||'dist/new/walk/wells';
assert(file,'Pass a local wells/search.json.gz file');
const root=resolve(process.env.PGMAPS_SOURCE||'.sources/mobile/pgmaps/apps/mobile/src','..');
const paths=JSON.parse(readFileSync(join(root,'tsconfig.json'))).compilerOptions.paths;
const alias=Object.fromEntries(Object.entries(paths)
  .filter(([k])=>k.startsWith('@')&&!k.endsWith('*')).map(([k,v])=>[k,resolve(root,v[0])]));
const {outputFiles}=await build({
  entryPoints:[join(root,'src/maps/wells.ts')],bundle:true,write:false,
  platform:'node',format:'esm',alias:{...alias,'@':resolve(root,'../../src')},
  // Resolve the app aliases explicitly without the Expo dev server.
  tsconfigRaw:{},logLevel:'warning',treeShaking:true,
});
const {wellPlace,wellChoices,wellView,applyWellWeights}=await import(
  'data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const data=readFileSync(file);
const raw=data[0]===31&&data[1]===139?gunzipSync(data):data;
const records=JSON.parse(raw);
assert(Array.isArray(records)&&records.length);
const places=[],indices=new Map(),facts=[];
const counts=new Map();
for(const w of records){
  // Use raw coordinates, area, orientation and positive gas volume as
  // the reference. Never use the app's own options as the expected set.
  const valid=Number.isFinite(w.surfLat)&&Math.abs(w.surfLat)<=85.051129&&
    Number.isFinite(w.surfLon)&&Math.abs(w.surfLon)<=180;
  const place=wellPlace(w);
  assert.equal(!!place,valid);
  if(!valid)continue;
  const area=w.areaDesc?.trim()||'Unassigned area';
  const horizontal=/^h/i.test(w.orientation||'');
  const producing=Number.isFinite(w.gasProd5Yr)&&w.gasProd5Yr>0;
  counts.set(area,(counts.get(area)||0)+1);
  indices.set(place,places.length);
  facts.push({horizontal,producing,area});
  places.push(place);
}
const areas=wellChoices(places);
assert.equal(areas.length,counts.size+1);
assert.equal(areas[0].value,'all');
assert.equal(new Set(areas.map(a=>a.value)).size,areas.length);
assert.deepEqual(new Set(areas.slice(1).map(a=>a.value)),new Set(counts.keys()));
const features=places.map((_,row)=>({properties:{row}}));
applyWellWeights({features},places);
for(const [i,{properties:{weight}}] of features.entries()){
  assert(Number.isFinite(weight)&&weight>=0);
  assert.equal(weight>0,facts[i].producing);
}

const results=[];
for(const {value:area} of areas){
  const members=[];
  facts.forEach((w,i)=>{if(area==='all'||area===w.area)members.push(i)});
  const reference=area==='all'?places.length:counts.get(area);
  assert.equal(members.length,reference);
  for(const {o,p,id} of wellCases()){
    const filters={area,orientation:['all','horizontal','vertical'][o],production:p?'producing':'all'};
    const expected=members.filter(i=>(!o||facts[i].horizontal===(o===1))&&(!p||facts[i].producing));
    const result=wellView(places,areas,filters);
    assert.deepEqual(result.filters,filters);
    assert.equal(result.applied,!!o||!!p||area!=='all');
    assert.deepEqual(result.filtered.map(item=>indices.get(item)),expected,area+' '+id);
    results.push({area,id,visible:expected.length,
      horizontal:expected.filter(i=>facts[i].horizontal).length,
      producing:expected.filter(i=>facts[i].producing).length});
  }
}
assert.equal(results.length,areas.length*6);
const summary={
  rows:records.length,mapped:places.length,areas:counts.size,options:areas.length,
  filterCombinations:results.length,empty:results.filter(r=>!r.visible).length,
  sourceSHA256:createHash('sha256').update(raw).digest('hex'),
  scope:'Data tests only. Verifies membership, order and heat weights in the mobile source. No browser views are counted.',
};
mkdirSync(output,{recursive:true,mode:0o700});
const target=join(output,'area-report.json');
writeFileSync(target+'.tmp',JSON.stringify({summary,results},null,2)+'\n',{mode:0o600});
renameSync(target+'.tmp',target);
console.log(summary);
console.table(results.slice(0,6));
