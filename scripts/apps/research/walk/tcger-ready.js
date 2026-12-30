// A busy frame can arrive just as the navigation timeout expires. Give it
// the same short stability check as an earlier match, then re-read. Never
// accept a transient match followed by a different screen.
export async function readyState({stats,wait,errors,now=Date.now},yes=[],no=[],timeout=23000){
  // Older Swift menus can present the icon before (or without) its title.
  // A control can identify that intermediate menu. The actual capture
  // still requires the declared title markers at the destination.
  const matches=(v,s)=>v instanceof RegExp?s.labels.some(t=>v.test(t)):
    v?.label&&v?.icon?s.labels.includes(v.label)||s.icons.some(([src])=>src==='symbol:'+v.icon):
    s.labels.includes(v);
  const describe=v=>v?.label&&v?.icon?v.label+' or symbol:'+v.icon:String(v);
  const until=now()+timeout;
  let s,firstOk,attempts=0;
  do{
    attempts++;
    s=await stats();
    if(s.errors.length||errors.length||s.phase!=='running')break;
    if(yes.every(v=>matches(v,s))&&!no.some(v=>matches(v,s))){
      firstOk??=now();
      if(!s.busy||now()-firstOk>=1800)return s;
    }else firstOk=undefined;
    await wait(210);
  }while(attempts<3||now()<until||firstOk!==undefined);
  const missing=yes.filter(v=>!matches(v,s)),extra=no.filter(v=>matches(v,s));
  throw Error('Expected '+yes.map(describe).join(', ')+' excluding '+no.map(describe).join(', ')+
    ' | missing '+missing.map(describe).join(', ')+' | unexpected '+extra.map(describe).join(', ')+
    ' | shown '+s.labels.slice(-14).join(' • ')+' '+s.errors.join(' ')+errors.join(' '));
}
