// Run with node --test scripts/apps/research/walk/tcger-walk.test.js.
// Synthetic display operations exercise the renderer checks without loading
// the private app, its font, or any sample data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {sheetFrame} from './tcger-sheet.js';
import {graph,tracker} from './tcger-graph.js';
import {inventory,needsRun,missingBackdrop,linkedMetric} from './tcger-inventory.js';
import {readControls,visibleControls,controlAudit,readLayout,dashboardTargets,visitMetrics,dashboardTypography} from './tcger-controls.js';
import {dragTouch} from './tcger-gestures.js';
import {readyState} from './tcger-ready.js';
import {chartSample,scrubChart} from './tcger-chart.js';
import {pickerReading,toolbarReading} from './tcger-toolbar.js';
import {editReleaseRow} from './tcger-binders.js';
import {selectedPrinting} from './tcger-release.js';

test('a print selection requires a single checkmark on its own foreground row',()=>{
  const mark=(y,index=18)=>['symbol:checkmark.circle.fill',395,y,index];
  const picker={front:10,texts:[['A',90,187,35,12],['B',90,294,35,17]],icons:[mark(297,5),mark(195)]};
  assert.equal(selectedPrinting(picker,'A')[0],'A');
  assert.throws(()=>selectedPrinting(picker,'B'),/checkmark/);
  picker.icons.push(mark(299));
  assert.throws(()=>selectedPrinting(picker,'B'),/unique/);
  picker.icons.shift();
  picker.icons.shift();
  assert.equal(selectedPrinting(picker,'B')[0],'B');
  assert.throws(()=>selectedPrinting(picker,'C'),/checkmark/);
});

const clip=(rect,r=20)=>({op:'clip',path:{rect,r}});
const text=(s,y)=>({op:'text',x:100,y,lines:[{s,x:0,y:0,w:54}]});
const inspect=(...ops)=>sheetFrame({width:402,height:874,ops});
const full=clip([0,62,402,812]);
const inset=clip([8,415,386,451]);

test('a full-screen scanner owns the labels above an open binder page',()=>{
  const parent=[{op:'save'},full,text('Rescan',191),{op:'restore'}];
  const camera=(src,paint='rgba(255,255,255,1)')=>[
    {op:'save'},{op:'fill',path:{rect:[0,0,402,874]},paint},
    {op:'save'},clip([0,0,402,874],0),{op:'image',src},{op:'restore'},
    text('Binder',799),text('No games',97),{op:'restore'}];
  const surface='surface:sc-camera-1';
  const frame=inspect(...parent,...camera(surface));
  assert.deepEqual(frame.text,['Binder','No games']);
  assert.deepEqual(frame.rect,[0,0,402,874]);
  assert(frame.settled);
  assert.equal(inspect(...parent,{op:'transform',m:[1,0,0,1,0,107]},...camera(surface)).settled,false);
  assert.deepEqual(inspect(...parent,...camera('symbol:camera')).text,['Rescan']);
  assert.deepEqual(inspect(...parent,...camera(surface,'rgba(0,0,0,0.2)')).text,['Rescan']);
});

test('a translated or transparent sheet cannot satisfy a destination',()=>{
  const moved=inspect({op:'transform',m:[1,0,0,1,0,812]},full,text('Catalog',109));
  assert.deepEqual(moved.rect,[0,874,402,1686]);
  assert.equal(moved.settled,false);
  assert.deepEqual(moved.text,[]);
  assert.equal(inspect({op:'layer',a:0},full,text('Catalog',109)).visible,false);
  assert.equal(inspect({op:'transform',m:[1,0,0,1,0,12]},inset).settled,false);
});

test('keep foreground labels inside a nested sheet and its scroll clip',()=>{
  const sheet=inspect(full,text('Catalog',102),{op:'save'},inset,text('Product',449),
    {op:'save'},clip([16,500,370,90],0),text('Quantity',540),text('Price',661),
    {op:'restore'},{op:'restore'},text('Outside',187));
  assert.equal(sheet.visible,true);
  assert.equal(sheet.settled,true);
  assert.deepEqual(sheet.text,['Product','Quantity']);
  assert.equal(inspect(text('Dashboard',98)),null);
});

test('confirmation dialogs and alerts replace the parent as foreground evidence',()=>{
  const parent=[{op:'save'},full,text('New Smart Folder',101),{op:'restore'}];
  const dialog=(path,changes=[])=>[{op:'save'},{op:'layer',a:1},...changes,{op:'save'},
    {op:'fill',path},{op:'restore'},{op:'backdrop',path},{op:'stroke',path},
    text('Discard changes?',374),text('Keep Editing',531),text('Outside',636),
    {op:'endLayer'},{op:'restore'}];
  for(const path of [{rect:[81,336,240,229],r:27},{rect:[41,336,320,229],r:35}]){
    const frame=inspect(...parent,...dialog(path));
    assert.equal(frame.settled,true);
    assert.deepEqual(frame.text,['Discard changes?','Keep Editing']);
    const hidden=inspect(...parent,...dialog(path,[{op:'alpha',a:0}]));
    assert.equal(hidden.settled,false);
    assert.deepEqual(hidden.text,[]);
    assert.equal(inspect(...parent,...dialog(path,[{op:'transform',m:[.9,0,0,.9,0,0]}])).settled,false);
    const missingRim=dialog(path).filter(op=>op.op!=='stroke');
    assert.deepEqual(inspect(...parent,...missingRim).text,['New Smart Folder']);
  }
});

test('a sibling menu must have a visible platter and matching clip',()=>{
  const sheet=[{op:'save'},full,text('Edit Card',101),{op:'restore'}];
  const menu=clip([48,190,250,107],32);
  const backdrop={op:'backdrop',path:menu.path};
  const labels=[menu,text('PSA',226),text('Missing',398)];
  assert.deepEqual(inspect(...sheet,backdrop,...labels).text,['Edit Card','PSA']);
  assert.deepEqual(inspect(...sheet,...labels).text,['Edit Card']);
  assert.deepEqual(inspect(...sheet,{op:'alpha',a:0},backdrop,...labels).text,['Edit Card']);
  assert.deepEqual(inspect(...sheet,{op:'transform',m:[1,0,0,1,0,27]},backdrop,...labels).text,['Edit Card']);
});

const state=title=>({device:[402,874],keyboard:0,front:0,icons:[],
  texts:[[title,23,95,79,1]],decorations:[]});
test('a return to the same state preserves the actual route prefix',async()=>{
  let s=state('Dashboard');
  const run={},trace=tracker(run,async()=>s);
  for(const [title,x,id] of [['Details',40],['Dashboard',70],['Details',95,'project-details']]){
    await trace.begin({kind:'tap',x,y:200});
    s=state(title);
    await trace.observe(s,id);
  }
  const {project}=graph({project:{sessions:{sample:run}}});
  assert.equal(project.summary.observations,2);
  assert.deepEqual(project.routes['project-details'].actions.map(a=>a.x),[40,70,95]);
});

test('inventory separates missing symbols, failed attempts and pending work',()=>{
  const ok={ok:true,nodes:{a:{titles:['Dashboard']}},events:[],stops:[{}],rows:[{}],
    captures:[{id:'project-sample',expected:['Details'],absent:[]}]};
  const icons={...ok,missing:['arrow']};
  const partial={...ok,ok:false};
  const item=inventory({ok,icons,partial},['ok','icons','partial','untested']);
  assert.deepEqual(Object.values(item.groups).map(g=>g.status),['ok','icons','retry','pending']);
  assert.equal(item.screens,2);
  assert(!needsRun(ok));
  assert(needsRun(icons));
  assert(needsRun({...ok,blocked:['offline request']}));
  assert(needsRun({...ok,nodes:{a:{titles:['Settings']}}}));
  assert(needsRun({...ok,captures:[{id:'project-sample',expected:['/Details/'],absent:[]}]}));
});

test('icon-only popup captures trigger a retry even with a complete symbol set',()=>{
  for(const [id,title] of [
    ['release-scanner-mode','Binder'],['project-codes-options','Add Codes Manually'],
    ['project-codes-menu','Mark As'],['project-collections-sort','Last Opened'],
  ]){
    const session={ok:true,nodes:{a:{titles:['Dashboard']}},events:[],stops:[{}],rows:[{}],
      captures:[{id,expected:['Underlying screen'],absent:[]}],missing:[]};
    assert.equal(inventory({session},['session']).groups.session.status,'labels');
    assert(needsRun(session));
    session.captures[0].expected=[title];
    assert(!needsRun(session));
  }
});

test('a binder swipe starts on the correct edition above its horizontal badges',async()=>{
  const row=(label,x,y)=>[label,x,y,35,10];
  const before={front:3,texts:[
    row('Lightning Bolt',118,579),row('Condition: EX',218,630),
    row('Lightning Bolt',118,752),row('Condition: NM',218,802),
  ]};
  const after={front:3,texts:[row('Edit',336,110),row('Edit',25,640),row('Move',102,640)]};
  const gestures=[];
  const ctx={tap:(x,y)=>gestures.push(['tap',x,y]),drag:(...p)=>gestures.push(['drag',...p]),
    ready:labels=>labels.includes('Move')?after:before,
    capture:()=>{},scroll:dy=>gestures.push(['scroll',dy]),textTap:()=>{}};
  const params={card:'Lightning Bolt',marker:'Condition: EX',offset:407,actionId:'actions'};
  await editReleaseRow(ctx,params);
  assert.deepEqual(gestures.slice(1),[['scroll',407],['drag',134,574,288,574],['tap',36,635]]);
  after.texts.splice(1,1);
  await assert.rejects(editReleaseRow(ctx,params),/Edit action did not appear/);
});

test('a scanner with controls alone is incomplete even if the title matches',()=>{
  const record={captures:[{id:'project-scanner-options'}],events:[{to:'a'}],
    nodes:{a:{titles:['No games'],icons:2,candidates:['flashlight','ellipsis']}}};
  assert(missingBackdrop(record));
  record.nodes.a.icons++;
  assert(!missingBackdrop(record));
});

test('corroborate Swift accessibility controls with the active sheet and keyboard',()=>{
  const row=(label,y,t=['button'])=>({label,t,f:[30,y,195,40]});
  const rows=[row('Behind sheet',155),row('Cancel',160),row('Covered',701),
    {label:'Manual entry',t:[],f:[33,238,42,40]},row('Not active',279,['button','disabled']),
    row('example@hidden',338),row('Cancel',160)];
  const scene={device:[402,874],front:16,sheetY:132,keyboard:304,
    texts:[['Behind sheet',53,178,64,8],['Cancel',53,183,64,21],['Covered',53,723,64,27],
           ['Not active',53,299,64,28],['example@hidden',53,363,64,29]],
    icons:[['symbol:keyboard',54,258,30]]};
  const snap=visibleControls(rows,scene);
  assert.equal(snap.rows,7);
  assert.deepEqual(snap.controls.map(c=>[c.label,c.role]),[
    ['Cancel','button'],['Manual entry','annotation']]);
  const tap=(label,changed)=>({action:{kind:'tap',x:91,y:176,label},changed});
  assert.deepEqual(controlAudit(snap.controls,[tap('Behind sheet',true),tap('Cancel',false)])
    .map(c=>c.status),['unchanged','untried']);
  assert.equal(controlAudit(snap.controls,[tap('Cancel',true)])[0].status,'changed');
  const hold=tap('Cancel',true);
  hold.action.hold=750;
  const [held]=controlAudit(snap.controls,[hold]);
  assert.equal(held.status,'untried');
  assert.equal(held.longPress,'changed');
  const [mixed]=controlAudit(snap.controls,[hold,tap('Cancel',false)]);
  assert.equal(mixed.status,'unchanged');
  assert.equal(mixed.longPress,'changed');
  assert.equal(visibleControls(null,scene),null);
});

test('direct accessibility identifiers and parent scope are distinct',()=>{
  const button={label:'Currency',f:[42,250,142,42],t:['button']};
  const context=['feature.settings.browse','option.settings.displayCurrency'];
  const rows=readControls({ax:()=>JSON.stringify([
    {...button,value:'redacted',identifier:context[1],identifierPath:context},
    {...button,identifierPath:[context[0],'feature.unknown@example','input.no.12345678']},
    {...button,identifier:'unregistered.field'},
  ])});
  assert.deepEqual(rows[0],{...button,identifier:context[1],ancestorIdentifiers:[context[0]]});
  assert.deepEqual(rows[1],{...button,ancestorIdentifiers:[context[0]]});
  assert.deepEqual(rows[2],button);
  const scene={device:[402,874],front:0,keyboard:0,texts:[['Currency',68,276,71,18]],icons:[]};
  const target=visibleControls(rows.slice(0,1),scene).controls[0];
  assert.equal(target.identifier,context[1]);
  assert.deepEqual(target.ancestorIdentifiers,[context[0]]);
  assert.equal(visibleControls(rows.slice(1,2),scene).controls[0].identifier,undefined);
  assert.equal(readControls({}),null);
});

test('the last runtime overlay owns candidate control frames',()=>{
  const base={t:'DashboardView',f:[14,214,186,78]};
  const form={t:'CardSearchView',f:[158,810,72,46]};
  const menu={t:'AddCardSheet',f:[175,808,36,44]};
  const layout=readLayout({k:'_SCRootNode',c:[base,form,menu]});
  assert.equal(layout.overlays,2);
  assert.deepEqual(layout.mounted,['AddCardSheet','CardSearchView','DashboardView']);
  assert.deepEqual(layout.front,['AddCardSheet']);
  const items=[{label:'Wishlists',t:['button'],f:form.f},{label:'Filter',t:['button'],f:menu.f}];
  const scene={device:[402,874],front:12,sheetY:62,keyboard:0,texts:[],
    icons:[['symbol:line.3.horizontal.decrease.circle',193,830,15]]};
  const snapshot=visibleControls(items,scene,layout);
  assert.deepEqual(snapshot.controls.map(i=>i.label),['Filter']);
  assert.equal(readLayout(base).frames,null);
});

test('automated Dashboard discovery verifies the callback and re-reads target geometry',async()=>{
  const seen=[],targets=[];
  const snapshot=()=>{
    const left=seen.length?243:161;
    const state={key:'home',labels:['Dashboard','Overview'],keyboard:0,front:0,
      texts:[['BINDERS',27,155,69,4],['UNIQUE CARDS',left,155,122,8],['Delete',17,306,79,9]]};
    const button=(text,icon,x)=>({role:'button',text,icon,frame:[x,130,143,70]});
    const controls={controls:[button('BINDERS','folder.fill',14),
      button('Delete','trash',11),button('UNIQUE CARDS','rectangle.stack.fill',left)]};
    return {state,controls};
  };
  const first=snapshot();
  assert.equal(dashboardTargets(first.controls,{...first.state,front:1}).length,0);
  const result=await visitMetrics({snapshot,signature:s=>s.key,anchor:'home',
    tap:async(x,y)=>seen.push([x,y]),textTap:async label=>assert.equal(label,'Home'),
    captureTarget:async({label},target)=>targets.push([label,target]),
    ready:async yes=>({key:yes.includes('Binders')?'binders':'home'})});
  assert.deepEqual(seen,[[62,150],[304,150]]);
  assert.deepEqual(targets,[['BINDERS','binders']]);
  assert.equal(result.length,2);
  assert(result.every(c=>c.to==='binders'&&c.returned));
});

test('an overview link needs the same button and a Home return on the saved destination',()=>{
  const item={label:'BINDERS',x:84,y:239};
  const points={'release-dashboard':[{...item,to:'release-collections'}]};
  assert(!linkedMetric(points,'release',item));
  points['release-collections']=[{to:'release-dashboard',label:'Home'}];
  assert(linkedMetric(points,'release',item));
  assert(!linkedMetric(points,'release',{...item,x:85}));
  assert(!linkedMetric(points,'project',item));
});

test('a late frame is rechecked, but a disappearing sheet still fails',async()=>{
  let time=0;
  const snapshot=(labels,busy=true)=>({labels,phase:'running',errors:[],busy});
  const card=snapshot(['Edit Card','Charizard ex','Copy #1','Cancel','Save']);
  const old=snapshot(['Copy #1','Hide copies']);
  const read=frames=>readyState({now:()=>time,errors:[],wait:async ms=>{time+=ms},
    stats:async()=>{time+=12000;return frames.length>1?frames.shift():frames[0]}},
    ['Edit Card',/^Copy #1$/],['Hide copies']);
  assert.equal(await read([old,card,card]),card);
  await assert.rejects(read([old,card,old]),/missing Edit Card.*unexpected Hide copies/);
  await assert.rejects(read([{...card,errors:['damaged frame']}]),/damaged frame/);
});

test('a card swipe moves past the hold threshold before yielding for paint',async()=>{
  const events=[];
  class PointerEvent {
    constructor(type,values){Object.assign(this,{type},values)}
  }
  const canvas={ownerDocument:{defaultView:{PointerEvent}},
    getBoundingClientRect:()=>({left:20,top:24,width:201,height:437}),
    dispatchEvent:e=>events.push(e)};
  const swipe=dragTouch({x:174,y:270,x2:320,y2:270},{canvas,device:{width:402,height:874}});
  assert.deepEqual(events.map(e=>e.type),['pointerdown','pointermove']);
  assert((events[1].clientX-events[0].clientX)*2>10);
  await swipe;
  assert.deepEqual(events.map(e=>e.buttons),[1,1,1,1,1,0]);
  assert(events.every(e=>e.pointerType==='touch'&&e.clientY===159));
  assert.equal(events.at(-1).clientX,180);
});

test('the font check uses an isolated context and only inspects known Dashboard headings',()=>{
  const ctx={font:'',measureText(){return {width:this.font.includes('SF Pro')?74.48698:69}},
    save(){this.original=this.font},restore(){this.font=this.original}};
  const doc={createElement:()=>({getContext:()=>ctx}),
    fonts:[{family:'SF Pro',weight:'1 1000',style:'normal',status:'loaded'}]};
  const ops=['Overview','private value'].map(s=>({op:'text',font:'600 17px "SF Pro"',lines:[{s,w:74.487}]}));
  const renderer={_textOp(c,op){
    c.font='590 17px "SF Pro", sans-serif';
    c.letterSpacing='-0.43px';
    this._textOx=16;
    this._fillSnapped(c,op.lines[0].s,16,200,{},-0.43);
  }};
  const {samples}=dashboardTypography({renderer,list:{ops}},doc);
  assert.equal(renderer._textOx,undefined);
  assert.equal(renderer._fillSnapped,undefined);
  assert.equal(samples.length,1);
  assert.equal(samples[0].css,'590 17px "SF Pro"');
  assert.equal(samples[0].layoutError,0);
  assert.equal(samples[0].generic,69);
  assert.equal(ctx.font,'590 17px "SF Pro", sans-serif');
});

test('Dashboard buttons labeled with a numeric value need a matching visible heading and icon',()=>{
  const row={label:'$25,155.90',t:['button'],f:[226,308,198,80]};
  const state={device:[440,956],labels:['Dashboard','Overview'],keyboard:0,front:0,
    texts:[['EST. VALUE',270,336,68,9],['$25,155.90',236,373,142,10]],
    icons:[['symbol:dollarsign.circle.fill',250,332,8]]};
  const targets=(s=state,r=row)=>dashboardTargets(visibleControls([r],s),s);
  assert.deepEqual(targets(),[{label:'EST. VALUE',icon:'dollarsign.circle.fill',x:304,y:331}]);
  assert.deepEqual(targets({...state,icons:[['symbol:trash',250,332,8]]}),[]);
  assert.deepEqual(targets({...state,icons:[['symbol:dollarsign.circle.fill',185,332,8]]}),[]);
  assert.deepEqual(targets({...state,texts:state.texts.slice(1)}),[]);
  assert.deepEqual(targets(state,{...row,t:['button','disabled']}),[]);
  assert.deepEqual(targets(state,{...row,label:'Save'}),[]);
});

test('menu hit areas must contain a painted label inside a foreground menu title',()=>{
  const row=[20,126,240,42];
  const menu={k:'MenuPopupNode',c:[{k:'_SCAXWrapperNode',f:[68,137,66,20]}]};
  const layout=readLayout({k:'_SCRootNode',c:[{k:'DashboardView'},menu]});
  const items=['Card','Scan'].map(label=>({label,t:['button'],f:row}));
  const scene={device:[402,874],front:0,sheetY:0,keyboard:0,
    texts:[['Card',70,152,62,30],['Scan',178,152,35,24]],
    icons:[['symbol:plus',42,147,27]]};
  assert.deepEqual(visibleControls(items,scene,layout).controls.map(i=>i.label),['Card']);
});

test('a Dashboard metric must return from the observed state via Home',async()=>{
  const {observedMetric}=await import('./tcger-inventory.js');
  const item={label:'BINDERS',x:83,y:210,from:'home',to:'collections',returned:true};
  const tap=(from,to,label)=>({changed:true,from,to,action:{kind:'tap',label,x:item.x,y:item.y}});
  const go=tap(item.from,item.to,item.label),back=tap(item.to,item.from,'Home');
  assert(observedMetric({events:[go,back]},item));
  assert(!observedMetric({events:[go]},item));
  assert(!observedMetric({events:[go,{...back,from:'editor'}]},item));
  assert(!observedMetric({events:[go,back]},{...item,returned:false}));
});

test('a toolbar title does not inherit a distant glyph from its group',()=>{
  const scene={device:[440,956],front:0,keyboard:0,texts:[['Select',251,110,48,24]],
    icons:[['symbol:plus',402,104,27]]};
  const items=[{label:'Select',t:['button'],f:[251,82,169,36]}];
  const {controls}=visibleControls(items,scene);
  assert.equal(controls[0].label,'Select');
  assert.equal(controls[0].icon,undefined);
});

test('the floating tab glyph takes precedence over a scrolled card underneath it',()=>{
  const scene={device:[402,874],front:0,keyboard:0,texts:[['Wishlists',179,838,44,32]],
    icons:[['symbol:checkmark.seal',198,820,20],['symbol:heart.fill',201,813,31]]};
  const items=[{label:'Wishlists',t:['button'],f:[163,795,77,54]}];
  const control=visibleControls(items,scene).controls[0];
  assert.equal(control.icon,'heart.fill');
});

test('the dated reading belongs to the chart and changes only during a held scrub',async()=>{
  const state={device:[402,874],front:0,keyboard:0,missing:[],
    texts:[['$1,000.00',44,217,90,0],['Latest',281,113,54,1],
      ['Collection Value',32,306,190,2],['Latest',313,362,42,3],
      ['$25,155.90',32,354,90,4],['Dec 29, 2026',32,375,90,5]],
    icons:[['symbol:clock',299,358,6]]};
  const home=chartSample(state);
  assert.equal(home.symbol,'symbol:clock');
  assert.equal(home.value,'$25,155.90');
  assert.throws(()=>chartSample({...state,front:3}),/Collection Value/);
  let held=false,x;
  const pointer={move(px){x=px},down(){held=true},up(){held=false}};
  const sample=(stage,label)=>{
    assert.equal(held,label==='Exploring');
    if(!held)return home;
    return {...home,label,symbol:'symbol:hand.draw',date:x===134?'Dec 5, 2026':'Dec 18, 2026',
      value:x===134?'$20.01':'$23.59'};
  };
  await scrubChart({pointer,sample});
  await assert.rejects(scrubChart({pointer,sample:()=>home}));
  await assert.rejects(scrubChart({pointer,sample:(...args)=>({...sample(...args),missing:['hand.draw']})}),
    /missing glyph/);
  await assert.rejects(scrubChart({pointer,sample:()=>{
    if(held)throw Error('Sampling failed');
    return home;
  }}),/Sampling failed/);
  assert.equal(held,false);
});

test('measure compact binder titles against painted neighboring controls',()=>{
  const scene={device:[402,874],front:0,icons:[['symbol:checkmark.circle',190,84,5],
    ['symbol:link',247,84,6],['symbol:pencil',304,84,7],['symbol:plus',362,84,8]]};
  const reading=(label,x,w)=>toolbarReading({...scene,texts:[[label,x,90,w,9]]});
  assert.deepEqual(reading('Favorites Binder',137,128).overlap,['symbol:checkmark.circle','symbol:link']);
  assert.deepEqual(reading('Favorite…',71,78).overlap,[]);
  assert.deepEqual(reading('Favorites Binder',61,117).overlap,[]);
});

test('a picker needs one matching foreground label per visible choice',()=>{
  const scene={device:[402,874],front:4,
    icons:['clock','pencil','textformat','dollarsign.circle','square.stack.3d.up']
      .map((name,i)=>['symbol:'+name,346,97+i*42,5+i]),
    texts:['Last Opened','Last Edited','Name','Value','Card Count']
      .map((t,i)=>[t,147,103+i*42,130,5+i])};
  assert(pickerReading(scene).complete);
  assert.deepEqual(pickerReading({...scene,texts:[]}),{visible:true,labels:[],complete:false});
  assert(!pickerReading({...scene,front:6}).complete);
  assert(!pickerReading({...scene,texts:scene.texts.map(a=>[a[0],a[1],a[2]+42,a[3],a[4]])}).complete);
});
