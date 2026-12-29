// Keep the typed value in memory. The exported cases are the same
// precomputed samples whichever query was entered.
function inputBrowser(data,panel,openCapture){
 const choices=[['search','TCGer · UIKitWeb search'],['picks','TCGer · Sample cards'],
   ['wells','PGMaps · BCER wells']].filter(([key])=>data[key]);
 if(!choices.length)return null;
 const {search,wells,picks}=data;
 let pickIndex=1;
 const lookup=new Map(search?.flatMap(row=>row.queries.map(key=>[key,row])));
 const noMatch=search?.find(r=>!r.rows.length);
 const number=n=>n.toLocaleString('en-US');
 const caption=q=>q===''?'Empty search':q===' '?'One space':'“'+q+'”';
 let mode=choices[0][0],query=lookup.has('twi')?'twi':'',area='all',filter=0,display='points';
 const element=(tag,cls,label)=>{
   const node=create(tag,label);
   node.className=cls;
   return node;
 };
 const picker=(id,label,options,value,change)=>{
   const select=create('select');
   select.id=id;
   select.setAttribute('aria-label',label);
   select.replaceChildren(...options.map(([key,name])=>new Option(name,key)));
   select.value=value;
   select.onchange=()=>change(select.value);
   return select;
 };
 function picture(frame,id,note){
   const row=byId(id);
   if(!row){frame.replaceChildren(create('p','No matching capture.'));return}
   const go=element('button','sample-preview');
   go.dataset.capture=id;
   go.onclick=()=>openCapture(row);
   const img=create('img');
   img.alt=row.title;
   img.src=source(id);
   go.append(img,create('span','Open capture ↗'));
   frame.replaceChildren(go,create('p',note));
 }
 function searchPanel(main,frame){
   const field=create('input');
   field.id='sample-query';
   field.type='search';
   field.autocomplete='off';
   field.spellcheck=false;
   field.setAttribute('autocapitalize','off');
   field.placeholder='Binder, card or game';
   field.value=query;
   const edit=create('label','Search two binders and eight cards');
   edit.htmlFor=field.id;
   const group=picker('sample-list','Recorded search result',search.map(({id,query},i)=>
     [id,(i+1)+' of '+search.length+' · '+caption(query)]),'',id=>{
       field.value=search.find(r=>r.id===id).query;
       update();
     });
   const note=create('label','Recorded result list');
   note.htmlFor=group.id;
   const results=element('div','sample-results');
   const status=element('p','sample-status');
   status.setAttribute('role','status');
   main.append(edit,field,status,results,note,group,
     create('p','Try “th”, “twi” or a single space. Open a row to see its binder. Your search stays on this device.'));
   text('#paths-stats',number(lookup.size)+' inputs · '+search.length+' result lists');
   function update(){
     query=field.value;
     const entry=lookup.get(query.toLowerCase().normalize('NFC'))||noMatch;
     group.value=entry.id;
     results.replaceChildren(...entry.rows.map(r=>{
       const row=element('button','sample-binder');
       row.dataset.target=r.target;
       row.append(create('b',r.binder),create('span',r.summary));
       row.onclick=()=>openCapture(byId(r.target));
       return row;
     }));
     status.textContent=entry.rows.length===0?'No results':entry.rows.length===1?'1 matching binder':'2 matching binders';
     const description=entry.query===query?'Recorded with this search.':
       'Same results as the recorded search '+caption(entry.query)+'.';
     picture(frame,entry.id,description);
   }
   field.oninput=update;
   update();
 }
 function cardPanel(main,frame){
   const {cards,cases}=picks;
   const price=n=>'$'+n.toFixed(2);
   const options=cards.map(({name,price:p},i)=>[i+1,name+' · '+price(p)]);
   const first=picker('pick-first','First card',options,'',change);
   const second=picker('pick-second','Second card',[[0,'No second card'],...options],'',change);
   const fields=element('div','pick-fields');
   for(const select of [first,second]){
     const field=create('div'),label=create('label',select.getAttribute('aria-label'));
     label.htmlFor=select.id;
     field.append(label,select);
     fields.append(field);
   }
   const actions=element('div','pick-actions');
   const position=create('span');
   const previous=create('button','Previous'),next=create('button','Next');
   previous.id='pick-previous';next.id='pick-next';
   previous.onclick=()=>{pickIndex--;update()};
   next.onclick=()=>{pickIndex++;update()};
   actions.append(previous,position,next);
   const status=element('p','sample-status');
   status.setAttribute('role','status');
   const results=element('div','pick-rows');
   const dashboard=create('p');
   dashboard.id='pick-totals';
   main.append(fields,actions,status,results,dashboard,
     create('p','Each test begins with an empty Weekend trades binder. Adding the same card twice increases its quantity.'));
   text('#paths-stats','8 first cards · 64 ordered pairs');
   function change(){
     const key=[first.value,second.value].filter(v=>v!=='0').join('-');
     pickIndex=cases.findIndex(c=>c.picks.join('-')===key);
     update();
   }
   function update(){
     const {id,picks:order,rows,value,dashboard:total}=cases[pickIndex];
     first.value=String(order[0]);
     second.value=String(order[1]||0);
     previous.disabled=pickIndex===0;
     next.disabled=pickIndex===cases.length-1;
     position.textContent=(pickIndex+1)+' of '+cases.length;
     status.textContent='Weekend trades · '+rows.length+(rows.length===1?' row':' rows')+' · '+price(value);
     results.replaceChildren(...rows.map(({name,tcg,price:p,copies})=>{
       const record=create('div');
       record.append(create('b',name),create('span',tcg),create('span',copies+' × '+price(p)));
       return record;
     }));
     dashboard.textContent=total?'Dashboard · '+total.binders+' binders · '+total.unique+' unique cards · '+
       total.copies+' copies · '+price(total.value):'Choose a second card to see the checked dashboard totals.';
     picture(frame,id,'Recorded in Collections.');
   }
   update();
 }
 function wellPanel(main,frame){
   const names=['All wells','Producing','Horizontal','Horizontal producing','Vertical','Vertical producing'];
   const areas=new Map(wells.areas);
   const title=key=>key==='all'?'All areas':key;
   const list=picker('sample-area','Well area',wells.areas.map(([key])=>[key,title(key)]),area,key=>{
     area=key;
     update();
   });
   const map=picker('sample-display','Map layer',[['points','Points'],['both','Heatmap and points'],['heat','Heatmap']],display,key=>{
     display=key;
     update();
   });
   const label=create('label','Area');
   label.htmlFor=list.id;
   const layer=create('label','Map layer');
   layer.htmlFor=map.id;
   const table=element('table','sample-filters');
   table.setAttribute('aria-label','Calculated well counts by filter');
   const head=table.createTHead().insertRow(),body=table.createTBody();
   for(const s of ['Filter','Visible','Horizontal','Producing']){
     const th=create('th',s);
     th.scope='col';
     head.append(th);
   }
   const buttons=wells.modes.map((key,i)=>{
     const tr=body.insertRow();
     const heading=create('th');
     heading.scope='row';
     const button=create('button',names[i]);
     button.dataset.filter=key;
     button.onclick=()=>{filter=i;update()};
     heading.append(button);
     tr.append(heading);
     tr.onclick=e=>{if(e.target!==button)button.click()};
     const values=[tr.insertCell(),tr.insertCell(),tr.insertCell()];
     return {tr,button,values};
   });
   const status=element('p','sample-status');
   status.setAttribute('role','status');
   main.append(label,list,table,status,layer,map,
     create('p','Counts come from the app’s well data. Producing means gas output above zero over five years. The layer changes the map only.'));
   text('#paths-stats',number(areas.size)+' area options · '+number(wells.summary.filterCombinations)+' filters');
   function update(){
     const counts=areas.get(area);
     buttons.forEach(({tr,button,values},i)=>{
       button.setAttribute('aria-pressed',String(i===filter));
       tr.classList.toggle('selected',i===filter);
       values.forEach((cell,j)=>{cell.textContent=number(counts[i][j])});
     });
     const total=counts[filter][0];
     status.textContent=number(total)+(total===1?' well':' wells')+' · '+title(area);
     const sample=filter===0&&display==='points'?'extra-key-bcer':'extra-wells-'+wells.modes[filter]+'-'+display;
     const id=byId(sample)?sample:'extra-key-bcer';
     const description=id!==sample?'Reference only. All areas with default filters.':
       area==='all'?'Recorded with these filters.':'All areas shown. The counts reflect your selected area.';
     picture(frame,id,description);
   }
   update();
 }
 function render(){
   const menu=picker('sample-kind','Sample data',choices,mode,key=>{
     mode=key;
     render();
     $('#sample-kind').focus();
   });
   const main=element('div','sample-controls');
   const frame=element('div','sample-frame');
   const box=element('div','sample-panel');
   box.append(main,frame);
   panel.replaceChildren(menu,box);
   if(mode==='search')searchPanel(main,frame);
   else if(mode==='picks')cardPanel(main,frame);
   else wellPanel(main,frame);
   $('#paths-export').disabled=false;
   panel.scrollTop=0;
 }
 function exportCases(){
   if(mode==='search')download(search,'AppPath-search.json');
   else if(mode==='picks')download(picks.cases,'AppPath-binder-cards.json');
   else download(wells.areas.flatMap(([area,totals])=>totals.map(([visible,horizontal,producing],i)=>({
     area,filter:wells.modes[i],visible,horizontal,producing
   }))),'AppPath-well-counts.json');
 }
 return {render,export:exportCases,select(key){if(data[key])mode=key}};
}
