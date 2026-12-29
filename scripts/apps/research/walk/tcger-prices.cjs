// The USD sample in these walks formats its fixed amounts as either
// US$ or $ depending on the Swift locale. Never loosen a currency choice,
// a number, a control label, or a price in a different test.
const screens=new Set(['release-sealed-catalog','release-sealed-magic','release-collections-query',
  'release-library','release-trade-binder','project-binder-priced','project-binder-priced-list','project-binder-hidden']);
function prices(id,labels){
  if(!screens.has(id))return;
  const entries=[];
  for(const label of labels){
    const parts=/^(MSRP )?(US)?(\$\d{1,3}(?:,\d{3})*\.\d{2})$/.exec(label);
    if(parts)entries.push([label,(parts[1]||'')+(parts[2]?'':'US')+parts[3]]);
  }
  if(entries.length)return Object.fromEntries(entries);
}
function shown(text,label,aliases){
  return text.includes(label)||!!(aliases&&Object.hasOwn(aliases,label)&&text.includes(aliases[label]));
}
module.exports={prices,shown};
