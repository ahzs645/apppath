// Merge full PGMaps runs with narrowly rerun failures. Accept a row only if
// its assertions reached the screenshot and the runner logged a completed visit.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const inventory = require('../../pgmaps/inventory.cjs');
const root = process.env.REFERENCE_OUT || 'dist/new/reference';
const audit = Object.create(null);
const keys = inventory.all.map(([id]) => id);
assert(process.argv.length > 2, 'Pass one or more test-pgmaps.js logs in chronological order');
for (const file of process.argv.slice(2)) {
  const records = new Map();
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const match = /^(AUDIT|OK|REVIEW|Failed) (\S+) (.*)$/.exec(line);
    if (!match) continue;
    const [,kind,id,rest] = match;
    assert(keys.includes(id), 'Unexpected route '+id);
    if (kind==='AUDIT') records.set(id,JSON.parse(rest));
    if (kind==='Failed') delete audit[id];
    if (kind==='OK') {
      assert(records.has(id),'Expected an audit before capture for '+id);
      audit[id] = records.get(id);
      records.delete(id);
    }
  }
}
const missing=keys.filter(id=>!audit[id]);
const check=keys.filter(id=>{
  const r=audit[id];
  if(!r)return false;
  return r.face!=='sf-pro'||r.review||r.loading||r.nextVisible===false||r.maxIcon>=80||
    r.fallback?.length||r.sheet?.offscreen||r.sheet?.overflow||r.maps.some(m=>!m.ready);
});
console.log({visited:Object.keys(audit).length,missing,check});
assert.deepEqual([...missing,...check],[]);
const target = path.join(root,'pgmaps-audit.json');
fs.writeFileSync(target+'.next',JSON.stringify(Object.fromEntries(keys.map(id=>[id,audit[id]])),null,1)+'\n');
fs.renameSync(target+'.next',target);
