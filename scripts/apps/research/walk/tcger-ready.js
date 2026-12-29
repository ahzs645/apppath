// A busy frame can arrive just as the navigation timeout expires. Give it
// the same short stability check as an earlier match, then re-read. Never
// accept a transient match followed by a different screen.
export async function readyState({stats,wait,errors,now=Date.now},yes=[],no=[],timeout=23000){
  const matches=(v,s)=>v instanceof RegExp?s.labels.some(t=>v.test(t)):s.labels.includes(v);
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
  throw Error('Expected '+yes.map(String).join(', ')+' excluding '+no.map(String).join(', ')+
    ' | missing '+missing.join(', ')+' | unexpected '+extra.join(', ')+
    ' | shown '+s.labels.slice(-14).join(' • ')+' '+s.errors.join(' ')+errors.join(' '));
}
