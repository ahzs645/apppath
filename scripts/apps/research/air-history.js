// The native app can read the provincial station CSV directly. The browser
// cannot read it cross origin. Only substitute the two columns that PGMaps
// uses, for station IDs with actual observations in the packaged archive.
window.installAirArchive=read=>{
  const remote=window.fetch.bind(window);
  const records=/^https:\/\/www\.env\.gov\.bc\.ca\/epd\/bcairquality\/aqo\/csv\/Hourly_Raw_Air_Data\/Station\/([A-Za-z0-9_-]{1,20})\.csv$/;
  let data;
  window.fetch=async function(input,opts){
    const request=input instanceof Request;
    const match=records.exec(request?input.url:String(input));
    if(match&&(opts?.method??(request?input.method:'GET')).toUpperCase()==='GET'){
      const signal=opts?.signal??(request?input.signal:null);
      signal?.throwIfAborted();
      const snapshot=await (data??=read());
      signal?.throwIfAborted();
      const id=match[1];
      if(Object.hasOwn(snapshot.files,id)){
        return new Response(snapshot.files[id],{headers:{
          'Content-Type':'text/csv; charset=utf-8',
          'X-AppPath-Snapshot-PST':snapshot.lastPST,
          'X-AppPath-Source':snapshot.source,
        }});
      }
    }
    return remote(input,opts);
  };
};
