// Private, user-local data only. Leave the transport metadata (URL, request
// origin, last-modified, ETag and headers) out of both browser documents.
const fs = require('node:fs');
const path = require('node:path');
const {gunzipSync}=require('node:zlib');
const url='https://pgmaps.ahmadjalil.com/data/projects/iea-data-centres/hubs.json.gz';
function snapshot(){
  if(process.env.APPPATH_PRIVATE_REFERENCE!=='1')return;
  const file=path.join(process.env.PGMAPS_FIELD_READER||'.sources/field-update',
    'public/data/projects/iea-data-centres/hubs.json.gz');
  if(!fs.existsSync(file))return;
  const {hubs}=JSON.parse(gunzipSync(fs.readFileSync(file),{maxOutputLength:2*1024*1024}));
  if(!Array.isArray(hubs)||!hubs.length)throw Error('Missing IEA records in the PGMaps snapshot');
  const selected=hubs.map(({hub_name,market,type,latitude,longitude,value})=>{
    if(typeof hub_name!=='string' || typeof market!=='string' || !['greater','less','greater2026'].includes(type)
       || !Number.isFinite(latitude) || !Number.isFinite(longitude)
       || (value!==null && !Number.isFinite(value)))throw Error('Check PGMaps snapshot format');
    return {hub_name,market,type,latitude,longitude,value};
  });
  return {hubs:selected};
}
module.exports={url,snapshot};
