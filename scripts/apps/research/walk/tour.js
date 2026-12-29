// A tour visits each directed pair of distinct tabs once, including returns
// to tabs already seen. Hierholzer's algorithm avoids resets between steps.
// Only the named, read-only tab sets in live.js are eligible for replay.
export function tour(names,start=names[0]){
 if(!names.length||new Set(names).size!==names.length||!names.includes(start))throw Error('Expected unique tabs and a starting point');
 const edges=new Map(names.map(name=>[name,names.filter(n=>n!==name).reverse()]));
 const stack=[start],path=[];
 while(stack.length){
  const here=stack.at(-1);
  const next=edges.get(here);
  if(next.length)stack.push(next.pop());
  else path.push(stack.pop());
 }
 return path.reverse();
}
