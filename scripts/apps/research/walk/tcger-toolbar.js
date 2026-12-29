// Inspect the narrow Project header. A compact title can be truncated
// or omitted by SwiftAnywhere if its two toolbar groups fill the width.
// Only compare the single-line title with actual painted controls.
export function toolbarReading(s){
  const foreground=(x,y,i)=>i>=s.front&&x>=0&&x<s.device[0]&&y>64&&y<107;
  const symbols=s.icons.filter(([src,x,y,i])=>src.startsWith('symbol:')&&foreground(x,y,i));
  const labels=s.texts.filter(([t,x,y,,i])=>t&&foreground(x,y,i));
  const title=labels.find(([t])=>/^Fav|^\d+ Selected$/.test(t));
  const occupied=symbols.map(([src,x])=>[src,x-11,x+11]);
  for(const line of labels){
    if(line!==title)occupied.push([line[0],line[1],line[1]+line[3]]);
  }
  const overlap=!title?[]:occupied.filter(([,l,r])=>l<title[1]+title[3]&&r>title[1]).map(([t])=>t);
  return {title:title?.[0]||null,extent:title?[title[1],title[1]+title[3]]:null,occupied,overlap};
}

export function pickerReading(s){
  const names=['Last Opened','Last Edited','Name','Value','Card Count'];
  const keys=['clock','pencil','textformat','dollarsign.circle','square.stack.3d.up'];
  const icons=s.icons.slice(-keys.length);
  const visible=keys.every((key,i)=>icons[i]?.[0]==='symbol:'+key&&icons[i][3]>=s.front&&
    icons[i][2]>(icons[i-1]?.[2]||0)&&icons[i][2]<s.device[1]);
  const labels=visible?names.filter((name,i)=>s.texts.some(([t,x,y,w,j])=>
    j>=s.front&&t===name&&x>=0&&x+w<=s.device[0]&&Math.abs(y-icons[i][2])<15)):[];
  return {visible,labels,complete:labels.length===names.length};
}
