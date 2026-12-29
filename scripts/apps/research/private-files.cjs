// These files belong in the local review folder, outside Pages. Check each
// asset again when packaging so replacing a trace resource cannot silently
// substitute other local files. Atomic replacement keeps live reloads whole.
const {createHash,randomUUID}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const known=require('./references.json');
function reference(folder,name){
  if(process.env.APPPATH_PRIVATE_REFERENCE!=='1')throw Error('Private comparison disabled');
  if(!Object.values(known).includes(name))throw Error('Unknown comparison asset');
  const data=fs.readFileSync(path.join(folder,name));
  if(known[createHash('sha256').update(data).digest('hex')]!==name)
    throw Error('The supplied reference does not match '+name);
  return data;
}
function write(target,data){
  const folder=fs.realpathSync(path.dirname(target));
  const pages=path.resolve('dist/pages');
  if(folder===pages || folder.startsWith(pages+path.sep))throw Error('Keep local comparisons outside the public site');
  const tmp=path.join(folder,'.review-'+randomUUID());
  fs.writeFileSync(tmp,data,{flag:'wx',mode:0o600});
  fs.renameSync(tmp,target);
}
// Use the same family outside the phone in the owner's copy. In
// particular, Linux system-ui builds can lack ↗ and the chapter arrows.
// Each standalone file can be opened independently of the preview server.
function reviewType(html,folder=path.resolve(process.env.TRIAL_DIR||'dist/new','reference')){
  if(process.env.APPPATH_PRIVATE_REFERENCE!=='1')return html;
  const family='AppPath Review';
  const face=reference(folder,'graded.woff2');
  const css='@font-face{font-family:"'+family+'";src:url(data:font/woff2;base64,'+
    face.toString('base64')+') format("woff2");font-weight:1 1000;font-display:swap}'+
    'html:root,html body{font-family:"'+family+'",-apple-system,system-ui,sans-serif;font-optical-sizing:auto}';
  return html.replace('</style>',()=>css+'</style>');
}
module.exports={reference,write,reviewType};
