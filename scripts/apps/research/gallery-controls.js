// Keep the selected picture in sync with the filtered list. Each embedded
// picture can also be opened directly in the interactive lab.
let lastView = 'opening';
function pictures(item) {
  return [{key:'opening',label:'Opening screen',src:images[item.key]},...(extra[item.key]||[])];
}
function matchFor(item,term) {
  if (!term || [item.title,item.help,item.section].join(' ').toLowerCase().includes(term)) return 'opening';
  return extra[item.key]?.find(row=>[row.label,row.heading||''].join(' ').toLowerCase().includes(term))?.key;
}
function updateDestination(linkEl,item,selected) {
  link(linkEl,item);
  const opening = linkEl.getAttribute('href');
  const chapter = selected.key === 'comparison' ? '4' : selected.key.match(/^chapter-(\d+)$/)?.[1];
  if(chapter) {
    linkEl.setAttribute('href',opening+'&chapter='+chapter);
    linkEl.textContent = 'Read in lab';
  } else if(['map','flat'].includes(selected.key)) {
    linkEl.setAttribute('href',opening+'&map='+selected.key);
    linkEl.textContent = 'Open map in lab';
  }
  linkEl.setAttribute('aria-label',linkEl.textContent+' · '+item.title+' · '+selected.label);
}
function choosePicture(item,preferred) {
  const options=pictures(item);
  const picker=$('#picture');
  picker.hidden=options.length<2;
  picker.replaceChildren(...options.map(row=>new Option(row.label,row.key)));
  const chapters=options.filter(opt=>opt.key.startsWith('chapter-'));
  picker.onchange=()=>{
    const selected=options.find(o=>o.key===picker.value);
    $('dialog img').src=selected.src;
    $('dialog img').alt=item.title+' · '+selected.label;
    $('dialog p').textContent=selected.key==='opening' ? item.help : selected.label;
    updateDestination($('dialog a'),item,selected);
    const phone=$('#open-app');
    if(phone){
      const path=$('dialog a').getAttribute('href').replace('AppPath-lab.html?view=','AppPath-Glass.html?page=');
      phone.setAttribute('href',path+'&focus=1');
      phone.setAttribute('aria-label','Open UIKitWeb · '+item.title+' · '+selected.label);
    }
    lastView=selected.key;
    const position=chapters.findIndex(c=>c.key===lastView);
    $('#passage').hidden=position<0;
    if (position>=0) {
      $('#stepStatus').textContent=(position+1)+' of '+chapters.length;
      $('#earlier').disabled=position===0;
      $('#later').disabled=position===chapters.length-1;
      const move=n=>{picker.value=chapters[n].key;picker.onchange()};
      $('#earlier').onclick=()=>move(position-1);
      $('#later').onclick=()=>move(position+1);
    }
  };
  const match=matchFor(item,$('input').value.trim().toLowerCase());
  picker.value=match!=='opening' && match ? match : options.some(o=>o.key===preferred)?preferred:'opening';
  picker.onchange();
}
function extraButton(node,item,i) {
  const rows=extra[item.key];
  if(!rows?.length)return;
  const make=(label,key)=>{
    const button=document.createElement('button');
    button.className='map-preview';
    button.textContent=label;
    button.setAttribute('aria-label',label+' · '+item.title);
    button.onclick=()=>{
      preview(i,key);
      $('#picture').value=key;
      $('#picture').onchange();
    };
    return button;
  };
  const options=document.createElement('div');
  options.className='extras';
  const map=rows.find(row=>['map','flat'].includes(row.key));
  if (map) options.append(make(map.label,map.key));
  const chapters=rows.filter(row=>row.key.startsWith('chapter-'));
  if(chapters.length) options.append(make(chapters.length+(chapters.length===1?' chapter':' chapters'),chapters[0].key));
  node.querySelector('p').after(options);
}
function showResult(node,item,i,term) {
  const match=matchFor(item,term);
  const selected=pictures(item).find(row=>row.key===match);
  node.querySelector('button').onclick=()=>preview(i,match);
  const img=node.querySelector('img');
  img.src=selected.src;
  img.alt='Enlarge '+item.title+' · '+selected.label;
  node.querySelector('p').textContent=selected.key==='opening'?item.help:selected.label;
  updateDestination(node.querySelector('a'),item,selected);
  extraButton(node,item,i);
}
