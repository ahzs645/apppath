// Share the optional file picker and build identity between local previews.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
function describe(name, actual) {
  let identity=null,resources;
  if(fs.existsSync(actual)) {
    const bytes=fs.readFileSync(actual);
    identity={bytes:bytes.length,hash:crypto.createHash('sha256').update(bytes).digest('hex')};
    const marker='<!-- AppPath swift 1 ';
    const line=bytes.subarray(0,bytes.indexOf(10,0)).toString('utf8');
    if(line.startsWith(marker)&&line.endsWith(' -->')){
      resources=Object.keys(JSON.parse(line.slice(marker.length,-4))[2]);
      if(resources.some(id=>!/^[a-f0-9]{64}$/.test(id)))throw Error('Invalid companion archive');
    }
  }
  return {name,identity,resources};
}
module.exports=function companion(name, file, listing=false) {
  const project=describe(name,process.env.APP_FILE || file);
  const release=listing?describe('TCGer-Store.html', process.env.STORE_APP_FILE || 'dist/TCGer-Store.html'):null;
  return 'const projectBuild='+JSON.stringify(project)+';\n'
    + 'const storeBuild='+JSON.stringify(release)+';\n'
    + fs.readFileSync(path.join(__dirname,'companion.js'),'utf8')+'\n';
};
