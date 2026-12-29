// Each page remains a standalone HTML document. On loopback the browser
// can opt into a small page and read just the indexed binary resources.
// The index is in bytes, including for non-ASCII file names.
const {createHash}=require('node:crypto');
module.exports=function archive(pack,kind){
  if(kind!=='kit'&&kind!=='swift')throw Error('Unknown archive type');
  const small={},ids={},ranges={};
  let inline='{',offset=1;
  for(const [key,encoded] of Object.entries(pack)){
    const data=Buffer.from(encoded,'base64');
    if(data.length<128*1024||(kind==='kit'&&(data[0]!==31||data[1]!==139))){
      small[key]=encoded;
      continue;
    }
    if(encoded.length>=96*1024*1024)throw Error('Embedded resource too large '+key);
    const id=createHash('sha256').update(data).digest('hex');
    ids[key]=id;
    const label=(offset>1?',':'')+JSON.stringify(key).replaceAll('<','\\u003c')+':"';
    offset+=Buffer.byteLength(label);
    inline+=label+encoded+'"';
    ranges[id]=[offset,encoded.length];
    offset+=encoded.length+1;
  }
  inline+='}';
  function wrap(template){
    const parts=template.split('/*__INLINE__*/');
    if(parts.length!==2)throw Error('Missing resource archive marker');
    const directory=[Buffer.byteLength(parts[0]),offset+1,ranges];
    const line='<!-- AppPath '+kind+' 1 '+JSON.stringify(directory)+' -->\n';
    if(line.length>256*1024||directory[0]>=8*1024*1024||Buffer.byteLength(parts[1])>=1048576)
      throw Error('Resource directory too large for preview server');
    console.log(Object.keys(ranges).length,'on-demand files,',Math.round(Buffer.byteLength(template)/1024),'KiB initial HTML');
    return line+parts.join(inline);
  }
  return {ids,small,wrap};
};
