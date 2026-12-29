import assert from 'node:assert/strict';
import inventory from '../../pgmaps/inventory.cjs';

// Custom SwiftUI popovers and action menus use the same glass host as
// pickers, but they contain arbitrary controls rather than radio rows.
export async function captureOverlay(c,id,title,proof,kind='popover',note){
  await c.see(proof);
  const selector='dialog[open].ap-choice-host '+(kind==='actions'?'.ap-action-list[role=menu]':'.ap-popover[role=group]');
  await c.see('#'+selector,18000);
  await c.p.mouse.move(0,0);
  const overlay=await c.p.locator(selector).evaluate(el=>{
    const button=document.querySelector('[aria-controls="'+CSS.escape(el.id)+'"][aria-expanded=true]');
    const box=node=>{
      const {x,y,width,height}=node.getBoundingClientRect();
      return [x,y,width,height].map(Math.round);
    };
    const rect=el.getBoundingClientRect();
    const actions=[...el.querySelectorAll('[role=menuitem]')];
    return {
      label:el.ariaLabel,testID:button?.dataset.testid,kind:el.getAttribute('role'),side:el.dataset.side,
      frame:box(el),anchor:button&&box(button),
      visible:rect.left>=0&&rect.right<=innerWidth+1&&rect.top>=0&&rect.bottom<=innerHeight+1,
      rows:el.querySelectorAll('[role=menuitem],[role=button]').length,
      ...(actions.length?{items:actions.map(item=>item.innerText.trim())}:{}),
      focused:el.contains(document.activeElement)
    };
  });
  assert(overlay.anchor&&overlay.visible&&overlay.label,'Review anchored overlay '+JSON.stringify(overlay));
  if(kind==='actions')assert(overlay.rows>0&&overlay.focused,'Review action focus '+JSON.stringify(overlay));
  const label=overlay.label.startsWith('Map scale,')?'[aria-label^="Map scale,"]':'[aria-label='+JSON.stringify(overlay.label)+']';
  await c.capture(id,title,'#'+selector+label,{overlay,note});
  return overlay;
}

// Long-press menus on the Maps tab share a component, but differ in what
// they offer. Open each via its keyboard equivalent, record one view for
// each distinct ordered list of actions and dismiss without choosing any.
export async function mapCardMenus(c){
  const maps=new Set(inventory.all.map(([id])=>id).filter(id=>/^(?:mode-|open-)/.test(id)));
  const cards=c.p.locator('[aria-haspopup=menu][data-testid]');
  const ids=await cards.evaluateAll(nodes=>[...new Set(nodes
    .filter(n=>n.getClientRects().length)
    .map(n=>n.dataset.testid))]).then(ids=>ids.filter(id=>maps.has(id)));
  assert(ids.includes('mode-explorer')&&ids.includes('mode-food')&&ids.includes('mode-projects'),
    'Check map card availability');
  const examples=new Map();
  const menu=c.p.locator('dialog[open].ap-choice-host .ap-action-list[role=menu]');
  for(const id of ids){
    const restore=c.checkpoint();
    const target='@'+id;
    await c.center(target);
    const card=c.loc(target);
    const label=await card.getAttribute('aria-label');
    assert(label,'Unnamed map card '+id);
    await c.press(target,'ArrowDown');
    c.step('Press and hold the '+label+' map card.');
    await c.see(menu);
    await c.pause(300);
    const rows=menu.getByRole('menuitem');
    const items=(await rows.allInnerTexts()).map(t=>t.trim());
    assert(items.length>0&&items.every(Boolean),'Empty map actions on '+label);
    assert.equal(await menu.getAttribute('aria-label'),label);
    assert.equal(await card.getAttribute('aria-expanded'),'true');
    assert(await rows.first().evaluate(el=>el===document.activeElement),'Missing menu focus for '+label);
    const shape=JSON.stringify(items);
    if(!examples.has(shape)){
      const overlay=await captureOverlay(c,'card-'+id.toLowerCase(),label+' map actions',menu,'actions');
      overlay.cards=[];
      examples.set(shape,overlay);
    }
    const gallery=examples.get(shape);
    gallery.cards.push({id,label});
    await c.key('Escape');
    await c.gone(menu);
    await c.p.waitForFunction(id=>document.activeElement?.dataset.testid===id,id,{timeout:7500});
    assert.equal(await card.getAttribute('aria-expanded'),'false');
    console.log('CHECKED',id,items.length,'actions');
    restore();
  }
}

// Discover the remaining picker triggers in a reviewed tool sheet. Scope
// discovery to UIKitWeb's button that opens local choices. Do not select
// options or follow unchecked links and action buttons.
export async function sheetChoices(c,group){
  const root=c.p.locator('.pg-sheet:visible').last();
  if(!await root.count())return;
  const list=await root.locator('button.ap-picker[aria-haspopup=menu]:enabled').evaluateAll(buttons=>
    buttons.filter(b=>b.getClientRects().length&&!b.closest('[hidden],[inert],[aria-hidden=true]'))
      .map(b=>({name:b.ariaLabel,id:b.dataset.testid,caption:b.innerText.trim()})));
  if(!list.length)return;
  const items=list.map(({name,id,caption})=>{
    const trigger=id?'[data-testid='+JSON.stringify(id)+']':name?'[aria-label='+JSON.stringify(name)+']':'';
    const slug=(id||name||caption).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    return {name:name||caption,slug,target:trigger?'#button.ap-picker'+trigger:caption};
  });
  await c.expand();
  for(const {name,slug,target} of items){
    if(!name||!slug||items.some(other=>other.slug===slug&&other.target!==target))continue;
    // An ambiguous selector is a review candidate, not a safe tap.
    const matches=target.startsWith('#')?c.p.locator(target.slice(1)):c.p.getByText(target,{exact:true});
    if(await matches.count()!==1)continue;
    if(!await matches.first().evaluate(el=>!!el.closest('button.ap-picker:enabled')))continue;
    const restore=c.checkpoint();
    await c.center(target);
    await c.tap(target,'Open '+name+'.');
    const variables=group==='census-variables';
    const suffix=variables?' in the variable browser':' options';
    const scope=variables?'body:has([placeholder="Search by name or vector ID"])':undefined;
    await captureChoice(c,'choices-'+group+'-'+slug,name+suffix,{dismiss:true,scope});
    restore();
  }
}

// Inspect real menu rows, including the initial selection and focus. Keep
// the captured route short when another independent menu shares its sheet.
export async function captureChoice(c,id,title,{dismiss=false,note,scope}={}){
  const openMenu='dialog[open] [role=menu]';
  await c.see('#'+openMenu+' [role=menuitemradio]',65000);
  // Chromium keeps the test cursor over the newly opened menu. A touch
  // should not leave an unrelated row highlighted on the simulated phone.
  await c.p.mouse.move(0,0);
  const opener=dismiss?await c.p.locator('button[aria-haspopup=menu][aria-expanded=true]').elementHandle():null;
  const choice=await c.p.locator(openMenu).evaluate(el=>{
    const trigger=document.querySelector('[aria-controls="'+CSS.escape(el.id)+'"][aria-expanded=true]');
    const rect=el.getBoundingClientRect();
    const rows=[...el.querySelectorAll('[role=menuitemradio]')];
    const checked=rows.filter(n=>n.getAttribute('aria-checked')==='true');
    const selected=checked[0]?.getBoundingClientRect();
    return {
      label:el.ariaLabel,
      testID:trigger?.dataset.testid,
      caption:trigger?.innerText.trim(),
      options:rows.length,
      items:rows.map((n,index)=>({index,label:n.innerText.trim(),disabled:n.disabled,selected:checked.includes(n)})),
      selected:checked[0]?.innerText.trim(),
      one:checked.length===1,
      labelled:rows.every(n=>n.innerText.trim().length>0),
      focused:document.activeElement===checked[0],
      visible:rect.top>=0&&rect.left>=0&&rect.bottom<=innerHeight+1&&rect.right<=innerWidth+1&&
        selected?.top>=rect.top-1&&selected?.bottom<=rect.bottom+1,
    };
  });
  assert(choice.label&&choice.caption,'No trigger or selected caption for '+id);
  assert.equal(choice.selected,choice.caption,choice.label+' selected row differs from its caption');
  assert(choice.one&&choice.labelled&&choice.visible&&choice.focused,choice.label+' menu needs review: '+JSON.stringify(choice));
  const current='#'+openMenu+'[aria-label='+JSON.stringify(choice.label)+'] [role=menuitemradio][aria-checked=true]';
  const marker=scope?'#'+scope+' '+current.slice(1):current;
  await c.capture(id,title,marker,{choice,note});
  // Walk every enabled row once, including rows outside the initial scroll
  // window. Arrow keys only change focus. Finish where we started without
  // committing an edit, starting a transfer, or multiplying screen counts.
  const enabled=choice.items.filter(row=>!row.disabled);
  const start=enabled.findIndex(row=>row.selected);
  assert(start>=0,'Initial selection is disabled in '+choice.label);
  const focus=async(key,index)=>{
    await c.key(key);
    const position=await c.p.locator(openMenu).evaluate(el=>
      [...el.querySelectorAll('[role=menuitemradio]')].indexOf(document.activeElement));
    assert.equal(position,enabled.at(index).index,'Incorrect '+key+' focus in '+choice.label);
  };
  for(let i=1;i<=enabled.length;i++)await focus('ArrowDown',(start+i)%enabled.length);
  assert.equal((await c.loc(current).innerText()).trim(),choice.selected,'Focus changed the selected row.');
  choice.focusedRows=enabled.length;
  if(dismiss){
    await focus('Home',0);
    await focus('ArrowUp',-1);
    await focus('End',-1);
    assert.equal((await c.loc(current).innerText()).trim(),choice.selected,'Focus changed the selected row.');
    choice.keyboard=true;
    await c.press(current,'Escape');
    await c.gone(current);
    assert(await opener.evaluate((button,caption)=>document.activeElement===button&&
      button.matches('button[aria-haspopup=menu][aria-expanded=false]')&&
      button.innerText.trim()===caption,choice.caption),'Focus did not return to '+choice.label);
    await opener.dispose();
    choice.restored=true;
  }
  return current;
}

async function menu(c,id,title,target,select){
  const restore=c.checkpoint();
  const button=c.loc(target);
  await c.center(target);
  const label=await button.getAttribute('aria-label');
  const caption=(await button.innerText()).trim();
  assert(label&&caption,'Missing picker caption or accessible label: '+target);
  await c.tap(target,'Open '+label+'.');
  const current=await captureChoice(c,'choices-'+id,title,{dismiss:!select});
  if(select){
    const expected=(await c.loc(select[0]).innerText()).trim();
    await c.tap(select[0],select[1]);
    await c.gone(current);
    assert.equal((await button.innerText()).trim(),expected,'Selection was not applied to '+label);
    return;
  }
  assert.equal((await button.innerText()).trim(),caption,'Dismissal changed '+label);
  assert(await button.evaluate(el=>el===document.activeElement),'Focus did not return to '+label);
  restore();
}

export default function choices(flow,{mapBar,routeTitle}){
  // The catalogue and wheel expose different fields after changing sections.
  // Read the current choices from the app without guessing names or values.
  for(const [mode,id,tool,title,section,ready] of [
    ['canue','canue','canue','Monthly air quality','@canue-catalogue','!Family'],
    ['food','spinner','food-spinner','Food spinner','Options','Wheel size']
  ]){
    flow('choices-'+id,'mode-'+mode,'Map tools',mapBar(mode),async c=>{
      await c.tap(mapBar(mode),'Tap the '+routeTitle(mode)+' heading.');
      await c.tap('@open-'+tool,'Choose '+title+'.');
      await c.tap(section,mode==='canue'?'Open All datasets and years.':'Open Options.');
      await c.see(ready);
      await sheetChoices(c,id);
    });
  }
  function legend(mode,id,items,setup){
    flow('choices-'+id,'mode-'+mode,'Layer controls',mapBar(mode),async c=>{
      await c.tap('@open-legend','Open the map key under '+routeTitle(mode)+'.');
      await c.see('Map legend');
      await c.expand();
      if(setup)await setup(c);
      for(const [key,title,target,select] of items)await menu(c,key,title,target||'@'+key,select);
    });
  }
  legend('food','food',[
    ['food-month','Months with inspection data'],
    ['food-window','Inspection history windows'],
  ]);
  legend('transit','transit',[['transit-stop-filter','Transit stop filters']]);
  legend('air','air',[['air-correction','Air-quality correction models','!PM2.5 correction']]);
  legend('flood','flood',[
    ['flood-mode','River forecast layers'],
    ['flood-risk','Flood return periods'],
  ]);
  legend('monitoring','monitoring',[['monitoring-visits','Latest visit filters']]);
  legend('heatShade','heat',[
    ['surface-year','Temperature imagery years'],
    ['surface-period','Warm-season periods'],
    ['surface-opacity','Temperature overlay opacity'],
  ],async c=>{
    if(await c.loc('@surface-temperature').getAttribute('aria-checked')==='false')
      await c.tap('@surface-temperature','Enable Daytime surface temperature.');
  });
  legend('openLitterMap','litter',[
    ['litter-category','Litter categories'],
    ['litter-object','Reported objects'],
  ]);
  legend('assessment','assessment',[['amendment-year','Years with zoning amendments']],async c=>{
    await c.tap('@assessment-amendments','Turn on Zoning amendments.');
  });
  legend('bcer','bcer',[
    ['bcer-orientation','Well orientations'],
    ['bcer-area','Well areas'],
    ['bcer-production','Well production status'],
  ]);
  legend('icbc','icbc',[
    ['icbc-dataset','Crash types'],
    ['icbc-year','Crash report years','@icbc-year',['#dialog[open] [role=menuitemradio]:last-child','Select the last year in the list.']],
    ['icbc-window','Crash reporting windows'],
  ]);
  legend('wars','wildlife',[
    ['wars-species','Species in wildlife reports'],
    ['wars-year','Wildlife report years'],
    ['collision-display','Collision map displays'],
  ]);
  legend('wars','density',[
    ['wars-density-scale','Wildlife density scales'],
    ['wars-weight','Wildlife density weights','!Weight by'],
    ['wars-colours','Wildlife heatmap colours','!Density colours'],
    ['wars-radius','Wildlife heatmap radius','!Heatmap radius'],
    ['wars-intensity','Wildlife heatmap intensity','!Heatmap intensity'],
    ['wars-opacity','Wildlife heatmap opacity','!Heatmap opacity'],
  ],async c=>{
    await c.tap('@collision-display','Open Display collisions.');
    await c.tap('Points and density','Select Points and density.');
    await c.see('@wars-density-scale');
    c.step('Scroll to the heatmap controls.');
    await c.capture('wildlife-density','Wildlife density settings','@wars-density-scale',{at:'@wars-density-scale'});
  });
  function record(mode,id,run){
    flow('choices-'+id,'mode-'+mode,'Map records',mapBar(mode),async c=>{
      await c.tap(mapBar(mode),'Tap the '+routeTitle(mode)+' heading.');
      await c.tap('@result-0','Open the first result.');
      await c.see('@save-map');
      await c.expand();
      await run(c);
    });
  }
  record('bcer','well',async c=>{
    await c.tap('@bcer-record','Open the linked well record.');
    await menu(c,'bcer-record-tab','Well record sections','@bcer-record-tab',['Monthly production','Choose Monthly production.']);
    await menu(c,'gas-units','Gas production units','!Gas units');
  });
  record('assessment','parcel',async c=>{
    await c.tap('@parcel-zoning','Open City zoning and bylaws.');
    await c.see('@parcel-dates',40000);
    await c.tap('@parcel-dates','Compare parcel and zoning dates.');
    await menu(c,'parcel-from','Earlier parcel sources','@parcel-from');
    await menu(c,'parcel-to','Later parcel sources','@parcel-to');
    await c.tap('@parcel-run-comparison','Tap Compare these dates.');
    const comparison='#[aria-label^="Parcel boundaries · "]';
    await c.see(comparison,155000);
    const drawings=c.p.getByRole('img',{name:/^Parcel boundaries · /});
    assert.equal(await drawings.count(),2);
    const fonts=await drawings.evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node.querySelector('text')).fontFamily));
    assert(fonts.every(f=>/SF Pro|system-ui|-apple-system|Inter/.test(f)),fonts.join(', '));
    await c.capture('parcel-drawing','Parcel and zoning comparison',comparison,{at:comparison});
    c.step('Continue down to Parcel overlaps.');
    await c.capture('parcel-overlaps','Land overlap by date','Parcel overlaps',{at:'Parcel overlaps'});
  });
  record('water','water',async c=>{
    for(const [id,title] of [['bacteriological','Bacteriological samples'],['chemical','Chemical results']]){
      const heading=new RegExp('^'+title+' · [0-9]');
      await c.tap('@water-'+id,'Choose '+title+'.');
      await c.see(heading,48000);
      await c.capture('water-'+id,title,heading,{at:heading,note:'This is a snapshot. Check current water information with the issuer.'});
    }
  });
  flow('choices-fixes','measure','Field','@fix-policy-picker',async c=>{
    await menu(c,'fix-policy','GPS fix settings','@fix-policy-picker');
  });
  flow('choices-campus','open-unbc','UNBC campus','@indoor-legend',async c=>{
    await c.see('#iframe[data-widget="IndoorDOM"]');
    await c.p.waitForFunction(()=>!/Opening (UNBC|floor)/.test(document.body.innerText));
    await c.tap('!Directions','Open Directions.');
    await c.see('@indoor-example-0');
    c.startFrom('unbc-directions');
    await menu(c,'campus-profile','Campus routing profiles','!Route profile');
  });
}
