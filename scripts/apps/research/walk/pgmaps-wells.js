import assert from 'node:assert/strict';

const orientations=['All wells','Horizontal','Vertical'];
const production=['All wells','Producing (5-yr gas > 0)'];
const displays=[
  {id:'points',label:'Points',heat:false,points:true},
  {id:'both',label:'Heatmap and points',heat:true,points:true},
  {id:'heat',label:'Heatmap',heat:true,points:false},
];

// WellControls shows its points switch only while the heatmap is on.
// Separate sessions bound the length of each replay. Area stays fixed.
export function wellCases(){
  return orientations.flatMap((label,o)=>production.map((_,p)=>{
    const id='wells-'+['all','horizontal','vertical'][o]+(p?'-producing':'');
    const title=(p?'Producing ':'')+(o?label.toLowerCase()+' wells':'wells');
    return {id,o,p,variants:displays.map(mode=>({
      ...mode,key:id+'-'+mode.id,title:mode.label+' · '+title
    }))};
  }));
}

export function wellCounts(text){
  const row=text.match(/([\d,]+) visible\s*·\s*([\d,]+) horizontal\s*·\s*([\d,]+) producing/);
  assert(row,'Missing visible, horizontal and producing well totals');
  return row.slice(1).map(value=>Number(value.replaceAll(',','')));
}

export function checkCounts([n,h,p],initial,orientation,producing){
  assert(n>0&&n<=initial[0]&&h<=n&&p<=n&&h<=initial[1]&&p<=initial[2]);
  if(orientation===1)assert.equal(h,n,'Horizontal filter');
  if(orientation===2)assert.equal(h,0,'Vertical filter');
  if(producing)assert.equal(p,n,'Production filter');
  if(!orientation)assert.equal(n,producing?initial[2]:initial[0]);
  else if(!producing)assert.equal(n,orientation===1?initial[1]:initial[0]-initial[1]);
}

async function select(c,key,values,index){
  const target='@bcer-'+key;
  const options=values.map(label=>key[0].toUpperCase()+key.slice(1)+' · '+label);
  const radio='dialog[open] [role=menuitemradio]';
  const rows=c.p.locator(radio);
  const check=async expected=>{
    await c.see('#'+radio);
    assert.deepEqual((await rows.allInnerTexts()).map(s=>s.trim()),options);
    const marked=c.p.locator(radio+'[aria-checked=true]');
    assert.equal(await marked.count(),1);
    assert.equal((await marked.innerText()).trim(),options[expected]);
  };
  if(index){
    await c.tap(target,'Open '+key+'.');
    await check(0);
    await c.tap(rows.nth(index),'Choose '+options[index]+'.');
    await c.gone('#'+radio);
  }
  assert.equal((await c.loc(target).innerText()).trim(),options[index]);
  const restore=c.checkpoint();
  await c.tap(target);
  await check(index);
  await c.press('#'+radio+'[aria-checked=true]','Escape');
  await c.gone('#'+radio);
  assert(await c.loc(target).evaluate(node=>document.activeElement===node),'Focus left '+key);
  restore();
}

async function readLayers(c,heat,points){
  await c.p.waitForFunction(({heat,points})=>{
    const layers=window.previewWellLayers();
    return layers?.heat===heat&&layers.points===points;
  },{heat,points},{timeout:110000,polling:480});
  const selected=key=>c.loc('@bcer-'+key).locator('[data-symbol=checkmark]').count();
  assert.equal(await selected('heat'),Number(heat));
  assert.equal(await c.loc('@bcer-points').count(),Number(heat));
  if(heat)assert.equal(await selected('points'),Number(points));
}

export function wellVariants(flow,heading){
  for(const {id,o,p,variants} of wellCases()){
    flow(id,'mode-bcer','Well filters',heading,async c=>{
      await c.tap('@open-legend','Open the BCER map key.');
      await c.see('Map legend');
      await c.expand();
      await c.see('@bcer-area');
      const totals=async()=>wellCounts(await c.body());
      const initial=await totals();
      assert.equal((await c.loc('@bcer-area').innerText()).trim(),'All areas');
      await select(c,'orientation',orientations,o);
      await select(c,'production',production,p);
      const expected=await totals();
      checkCounts(expected,initial,o,p);
      for(const variant of variants){
        const {heat,points,key,title}=variant;
        if(heat&&points)await c.tap('@bcer-heat','Turn on Production heatmap.');
        if(!points)await c.tap('@bcer-points','Turn off Show wells over heatmap.');
        await readLayers(c,heat,points);
        assert.deepEqual(await totals(),expected,'A display toggle changed the filter');
        console.log('BCER',key,...expected);
        // The default is already shown in the BCER legend walkthrough.
        if(!o&&!p&&!heat)continue;
        await c.capture(key,title,heat?'@bcer-points':'@bcer-heat',{
          at:'@bcer-heat',note:'All areas. The totals reflect the data available when this view was recorded.'
        });
      }
      await c.tap('@bcer-points','Restore the well markers.');
      await c.tap('@bcer-heat','Turn off the heatmap.');
      if(o||p)await c.tap('Reset well filters','Restore the original filters.');
      await c.gone('Reset well filters');
      await readLayers(c,false,true);
      assert.deepEqual(await totals(),initial);
      assert.equal((await c.loc('@bcer-area').innerText()).trim(),'All areas');
      await c.tap('!Close','Close the map key.');
      await c.gone('@bcer-area');
    });
  }
}
