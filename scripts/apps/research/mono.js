// SwiftAnywhere names the family requested by SwiftUI. Its free face for
// that family is JetBrains Mono. Use an installed SF Mono when available.
// No font data leaves the browser or enters the portable archive.
export async function appPathFont(family,url,descriptors,Face=FontFace,doc=document){
  const bundled=()=>new Face(family,'url('+JSON.stringify(url)+')',descriptors).load();
  if(family!=='SF Mono')return bundled();
  const italic=descriptors.style==='italic';
  const key=italic?'monoItalicFace':'monoFace';
  const named=(name,weight)=>{
    const n=italic?name+'Italic':name;
    const full=name+(italic?' Italic':'');
    const sources=['local("SFMono-'+n+'")','local("SF Mono '+full+'")'];
    if(name==='Regular')sources.push(italic?'local("SFMono-Italic")':'local("SF Mono")');
    return new Face(family,sources.join(', '),{...descriptors,weight:String(weight)}).load();
  };
  try{
    const regular=await named('Regular',400);
    // Static system font instances use distinct PostScript names.
    const others=await Promise.allSettled([['Light',300],['Medium',500],['Semibold',600],['Bold',700]]
      .map(([name,weight])=>named(name,weight)));
    for(const item of others)if(item.status==='fulfilled')doc.fonts.add(item.value);
    doc.documentElement.dataset[key]='SF Mono';
    return regular;
  }catch{
    const fallback=await bundled();
    doc.documentElement.dataset[key]='JetBrains Mono';
    return fallback;
  }
}
