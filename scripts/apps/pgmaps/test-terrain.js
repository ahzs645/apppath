// The browser archive and the route recorder use the same checked-in
// request keys. Unrelated map tiles retain their original transport.
export async function installTerrain(page) {
  if(process.env.APPPATH_PRIVATE_REFERENCE!=='1')return;
  const initial=(await import('./terrain-data.cjs')).grid();
  const detail=(await import('./street-data.cjs')).streets()?.tiles;
  const answer=(body,contentType)=>r=>r.request().method()==='GET'
    ?r.fulfill({body,contentType,headers:{'Access-Control-Allow-Origin':'*'}})
    :r.fallback();
  for(const [key,data] of initial||[])
    await page.route('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+key.slice(8),answer(data,'image/png'));
  for(const [url,data] of detail||[])
    await page.route(url,answer(data,url.endsWith('.pbf')?'application/x-protobuf':'application/json'));
}
