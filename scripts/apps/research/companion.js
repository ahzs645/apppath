// Each gallery owns at most one collection of immutable binaries. Serve
// only digests listed by the build, never a file name supplied by a frame.
let retainedBuild;
function companionFiles(build){
  if(retainedBuild?.build===build)return retainedBuild.ready;
  async function get(){
    const files={};
    const pending=build.resources.slice();
    async function read(){
      while(pending.length){
        const id=pending.shift();
        const response=await fetch(build.name+'?asset='+id,{
          mode:'same-origin',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'
        });
        if(!response.ok||response.headers.get('Content-Type')!=='application/octet-stream')
          throw Error('Missing companion asset');
        files[id]=await response.blob();
      }
    }
    await Promise.all([read(),read()]);
    return files;
  }
  const ready=get().catch(error=>{
    if(retainedBuild?.build===build)retainedBuild=null;
    throw error;
  });
  retainedBuild={build,ready};
  return ready;
}

// SwiftAnywhere is a separate, local build. Keep its code and data out
// of the lab package. A sibling file can signal that it loaded even when
// the two documents have different (or opaque) origins.
function buildPhone(badge,back=()=>pair('full'),backLabel='Browse captures',build=projectBuild,route) {
  const {name:companionName,identity:companionIdentity}=build;
  const wrap=document.createElement('div');
  wrap.className='build-phone';
  const note=document.createElement('div');
  note.className='build-message';
  note.innerHTML='<h3>Opening TCGer</h3><p role="status"></p><span hidden><button class="action" type="button">Choose local build</button><input type="file" accept=".html" hidden><button type="button" class="subtle"></button></span>';
  const heading=one('h3',note), status=one('p',note), actions=one('span',note);
  const input=one('input',note);
  one('.subtle',note).textContent=backLabel;
  status.textContent='Looking for '+companionName+' in this folder…';
  wrap.append(note);
  let current;
  const label=(text,live=false)=>{
    badge.dataset.static=String(!live);
    badge.dataset.live=String(live);
    badge.textContent=text;
  };
  const missing=message=>{
    wrap.onJump?.('manual');
    note.hidden=false;
    label('Local file');
    heading.textContent='TCGer for iOS';
    status.textContent=message||'Keep '+companionName+' beside this page, or choose the file here. The app runs on this device.';
    actions.hidden=false;
    one('.action',note).hidden=!companionIdentity || !crypto.subtle;
  };
  function start(url,shared=false) {
    note.hidden=false;
    label('Opening');
    heading.textContent='Opening TCGer';
    status.textContent='Reading the local build…';
    actions.hidden=true;
    const frame=document.createElement('iframe');
    frame.title='TCGer iOS app in SwiftAnywhere';
    frame.referrerPolicy='no-referrer';
    frame.sandbox='allow-scripts';
    frame.dataset.build='pending';
    if(shared){
      frame.receiveFiles=async port=>{
        if(!port||current!==frame||!frame.isConnected)return;
        frame.receiveFiles=null;
        try{
          const files=await companionFiles(build);
          if(current===frame&&frame.isConnected)port.postMessage(files);
        }catch{port.postMessage(null)}
        finally{port.close()}
      };
    }
    const check=()=>{
      if(frame.isConnected && current===frame && frame.dataset.build==='pending'){
        frame.remove();
        missing();
      }
    };
    frame.onload=()=>setTimeout(check,1200);
    frame.onerror=check;
    // A sandbox with an opaque origin can report 1× and the default media
    // preferences even when its parent is on a high-density display.
    const options=new URLSearchParams({apppath:route||'',density:String(Math.min(3,devicePixelRatio))});
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)options.set('motion','reduce');
    if(matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active)').matches)options.set('opaque','1');
    frame.src=url+'#'+options;
    current?.remove();
    current=frame;
    wrap.prepend(frame);
    setTimeout(check,25000);
  }
  wrap.receive=state=>{
    if(state==='interacting'){wrap.onJump?.(state);return}
    if(state==='starting'){
      current.dataset.build=state;
      status.textContent='Starting the Swift app and its sample collection…';
    }
    if(state==='running'||state==='manual'){
      current.dataset.build='running';
      current.dataset.jump=state==='manual'?'manual':'ready';
      note.hidden=true;
      label(state==='manual'?'Follow steps':'Live',true);
      wrap.onJump?.(current.dataset.jump);
    }
    if(state==='failed'){
      current.dataset.build=state;
      missing('The build could not start. Try opening '+companionName+' on its own.');
    }
  };
  one('.action',note).onclick=()=>input.click();
  one('.subtle',note).onclick=back;
  input.onchange=async()=>{
    const file=input.files?.[0];
    if(!file || !companionIdentity || !crypto.subtle)return;
    // Never execute a selected HTML file unless it matches the private
    // build this comparison was generated for. No file leaves the browser.
    try {
      if(file.size!==companionIdentity.bytes)throw Error('size');
      const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
      if(hash!==companionIdentity.hash)throw Error('build');
      if(!wrap.isConnected)return;
      build.url ||= URL.createObjectURL(file.slice(0,file.size,'text/html'));
      start(build.url);
    }catch {
      missing('Choose the '+companionName+' file that came with this copy of AppPath.');
    }
    input.value='';
  };
  if(build.url)start(build.url);
  else if(/^(file|https?):$/.test(location.protocol)){
    const shared=window.previewSharedFiles===true&&build.resources?.length>0&&
      ['127.0.0.1','localhost','[::1]'].includes(location.hostname);
    start(new URL(companionName+(shared?'?shell=1':''),location.href).href,shared);
  }
  else missing();
  return wrap;
}
addEventListener('message',event=>{
  if(event.data?.kind==='apppath-local-files'&&event.origin==='null'&&event.ports?.length===1){
    for(const frame of many('iframe[data-build]')){
      if(frame.contentWindow===event.source)frame.receiveFiles?.(event.ports[0]);
    }
    return;
  }
  if(event.data?.kind!=='apppath-tcger-build')return;
  for(const frame of many('iframe[data-build]')){
    if(frame.contentWindow===event.source)frame.parentElement.receive?.(event.data.state);
  }
});
