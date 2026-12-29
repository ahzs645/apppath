import {captureChoice,captureOverlay,mapCardMenus} from './pgmaps-choices.js';
import assert from 'node:assert/strict';
import {waitForTerrain} from './pgmaps-places.js';

// Follow controls inside the first-level panels. Exercise the return path on
// the same phone so a stale overlay cannot pass a subsequent assertion.
export default function more(flow){
  tabLoop(flow);
  dataControls(flow);
  interactiveMaps(flow);
  const food='#[aria-label^="Food Safety. "]:not([aria-label*="loading" i]):visible';
  flow('wheel-locate','mode-food','Map tools',food,async c=>{
    await c.tap(food,'Tap the Food Safety heading.');
    await c.tap('@open-food-spinner','Choose Food spinner.');
    await c.see('!Spin wheel');
    await c.expand();
    await c.tap('!Spin wheel','Spin the wheel and wait for a place.');
    await c.see('@wheel-winner',125000);
    await c.see('!Spin wheel again');
    const note='The wheel draws a random place. The pin locates it on the map without opening an inspection.';
    c.handoff('Spin the wheel to choose a place.');
    await c.capture('wheel-chosen','Show a food pick on the map','@locate-winner',{note,wheel:true,wait:850});
    const before=await c.p.evaluate(()=>window.previewCamera());
    await c.tap('@locate-winner','Use the pin next to Your pick.');
    await c.gone('@wheel-winner');
    await c.gone('@open-inspections');
    await c.p.waitForFunction(before=>{
      const now=window.previewCamera();
      return now&&!now.moving&&Math.hypot(now.lng-before.lng,now.lat-before.lat)>0.00001;
    },before);
    await c.capture('wheel-pin','Map centred on the chosen place',food,{note});
  });
  flow('wheel-result','mode-food','Map tools',food,async c=>{
    await c.tap(food,'Tap the Food Safety heading.');
    await c.tap('@open-food-spinner','Choose Food spinner.');
    await c.see('!Spin wheel');
    await c.expand();
    await c.tap('!Spin wheel','Tap the centre of the wheel and let it stop.');
    await c.see('@wheel-winner',85000);
    await c.see('!Spin wheel again');
    const note='The wheel draws a random place each time.';
    await c.capture('wheel-result','Food spinner result','@wheel-winner',{note,wheel:true,wait:850});
    await c.tap('@wheel-winner','Open the selected place under Your pick.');
    await c.capture('wheel-detail','Inspection details for the selection','@open-inspections',{note});
  });
  flow('library-filters','library','Field notes','@library-kind',async c=>{
    await c.tap('@library-kind','Open the Kind menu.');
    await c.see('Waypoints');
    await captureChoice(c,'library-kinds','Library item types');
    await c.tap('Routes','Choose Routes.');
    await c.tap('@library-sort','Open the Sort menu.');
    await captureChoice(c,'library-order','Library sort order');
    await c.tap('Nearest','Choose Nearest with location services unavailable.');
    await c.capture('library-distance','Sorting without a location',/Nearest needs your position/);
  });
  flow('form-questions','observations','Field notes','@field-library',async c=>{
    await c.tap('@field-library','Open Forms and links.');
    await c.tap('@create-form','Choose New form.');
    await c.tap('Add question','Scroll to Add question and tap it.');
    await c.see('Question 5 of 5');
    await c.fill('?Question label','Trail surface','Enter Trail surface as the question label.');
    await c.blur('?Question label');
    await c.tap('!Answer type','Open Answer type.');
    await captureChoice(c,'question-types','Question types');
    await c.tap('Choice','Choose Choice.');
    const where='?Comma-separated choices';
    await c.fill(where,'Gravel, Grass, Pavement','Enter Gravel, Grass, Pavement as the choices.');
    await c.blur(where);
    await c.capture('question-choices','Multiple-choice question',where,{at:where});
    await c.tap('Move earlier','Choose Move earlier.');
    await c.capture('question-position','Reordered questions','Question 4 of 5',{at:'Question 4 of 5'});
  });
  flow('table-layout','table','Table','@table-row-0',async c=>{
    await c.tap('Columns','Choose Columns.');
    c.startFrom('columns');
    await c.expand();
    c.handoff('This changes a local column preference. Restore the default columns when finished.');
    await c.tap('@show-column-layer','Switch off Layer under Visible columns.');
    await c.capture('table-hidden','Hide a table column','#[data-testid="show-column-layer"][aria-checked="false"]',{
      note:'Use Restore default columns to show all columns again.'
    });
    await c.tap('@reset-columns','Choose Restore default columns.');
    await c.see('#[data-testid="show-column-layer"][aria-checked="true"]');
    await c.tap('Rows','Return to Rows.');
    await c.see('!Sort by Layer');
  });
  flow('campus-follow','open-unbc','UNBC campus','@indoor-legend',async c=>{
    await c.see('#iframe[data-widget="IndoorDOM"]');
    await c.p.waitForFunction(()=>!/Opening (UNBC|floor)/.test(document.body.innerText));
    await c.tap('!Directions','Open Directions.');
    await c.tap('@indoor-example-0','Choose the first example under Try a route.');
    await c.tap('Start','Tap Start.');
    await c.see('@indoor-maneuver');
    c.startFrom('unbc-follow');
    await c.tap('@indoor-next','Tap the arrow for the next step.');
    await c.capture('campus-second-step','Next instruction on a campus route',/Step 2 of \d+/);
    await c.tap('@indoor-steps','Tap the directions card to open the step list.');
    await c.capture('campus-active-step','Selected route instruction','@indoor-step-1',{at:'@indoor-step-1'});
    await c.tap('@indoor-step-0','Tap the first instruction.');
    await c.see(/Step 1 of \d+/);
    await c.tap('!Route overview','Return to the overview.');
    await c.see('Start');
  });
  // Both branches only open an area preview and then cancel. No transfer,
  // platform storage, location fix or background job is required.
  const preview='The walk stops at the preview. It does not start a download.';
  flow('frame-preview','data','Saved items','@data-coverage',async c=>{
    await c.tap('@data-coverage','Open Data coverage.');
    await c.tap('Current view','Choose Current view.');
    await c.tap('@preview-download','Open Adjust area on map.');
    await c.see('Pan and zoom to select the area');
    await c.see(/Data size /);
    await c.capture('frame-preview','Select the area on the map','@area-counts',{note:preview});
    const before=await c.loc('@area-counts').innerText();
    await c.pan(143,302,263,509);
    c.step('Drag the map down and to the right.');
    await c.p.waitForFunction(old=>{
      const next=document.querySelector('[data-testid=area-counts]')?.innerText;
      return next && next!==old && next.includes('records');
    },before);
    await c.capture('frame-updated','Recalculated area estimate','@area-counts',{note:preview,check:async()=>{
      assert.notEqual(await c.loc('@area-counts').innerText(),before);
    }});
    await c.tap('Cancel','Cancel the preview.');
    await c.see('@data-coverage');
  });
  flow('frame-polygon','download','Saved items','@basemap-area',async c=>{
    await c.tap('@basemap-area','Open Basemap area.');
    await c.tap('Custom polygon','Choose Custom polygon.');
    await c.tap('@draw-download','Choose Draw on map.');
    await c.see('Use area');
    await c.pause(1100);
    for(const [x,y] of [[125,350],[285,384],[205,542]]){
      await c.point(x,y);
      await c.pause();
    }
    c.step('Tap three points to draw a triangle on the map.');
    await c.capture('frame-triangle','Draw an offline boundary',/3 points/);
    await c.tap('Use area','Tap Use area.');
    await c.capture('frame-custom','Custom basemap area','@preview-download',{at:'@preview-download',note:preview});
    await c.tap('@preview-download','Tap Preview boundary on map.');
    await c.capture('frame-custom-preview','Basemap boundary preview','@area-counts',{note:preview});
    await c.tap('Cancel','Cancel the preview.');
    await c.see('@basemap-area');
  });
}

function tabLoop(flow){
  flow('tab-loop','explore','Tabs','@current-explore',async c=>{
    await c.see('@map-scale');
    await c.tap('@tab-maps','Switch to the Maps tab.');
    await c.see('!Map options');
    await c.tap('@tab-explore','Return to Explore.');
    await c.see('@current-explore');
    await c.tap('@tab-saved','Open Saved.');
    await c.see('@current-saved');
    await c.tap('@tab-field','Open Field.');
    await c.see('@place-on-map');
    await c.tap('#[aria-label^="Field maps and packs. "]:visible','Open the Field maps and packs heading.');
    await c.see('@open-pack');
    c.startFrom('packs');
    await c.expand();
    await c.tap('@diagnostics','Scroll to Diagnostics and choose View local report.');
    await c.capture('local-report','Local diagnostics','Hide local report',{at:'@diagnostics',note:'The report is for this demo session only.'});
    await c.tap('@diagnostics','Hide the report.');
    await c.see('View local report');
    await c.tap('!Close','Close Packs and basemaps.');
    await c.gone('@open-pack');
    await c.tap('@tab-explore','Return to Explore.');
    await c.see('@current-explore');
    await c.see('@map-scale');
  });
  flow('map-card-menus','maps','Map panels','@mode-food',mapCardMenus);
  flow('settings-weather','maps','Settings','!Map options',async c=>{
    await c.tap('!Map options','Open Map options.');
    await captureOverlay(c,'map-options','Map options','Download basemap','actions');
    await c.tap('Settings','Choose Settings.');
    await c.see('Maps layout');
    c.startFrom('settings');
    c.handoff('Use the Weather control to change this session’s temperature display.');
    await c.tap('Feels like','Choose Feels like under Weather.');
    await c.capture('settings-feels','Feels-like temperature',/Feels like accounts for wind and humidity/);
    await c.tap('Air','Choose Air again.');
    await c.gone(/Feels like accounts for wind and humidity/);
  });
  flow('appearance-accent','layers','Settings','Appearance',async c=>{
    await c.tap('Appearance','Open Appearance.');
    await c.see('Accent colour');
    c.startFrom('appearance');
    c.handoff('Choose the colour and display style in this session.');
    await c.expand();
    await c.tap('Violet','Choose Violet under Accent colour.');
    await c.tap('Expanded','Choose Expanded under On the map.');
    await c.capture('appearance-violet','Violet accent and expanded legend','Violet',{at:'Violet'});
    await c.tap('Compact','Return to Compact.');
    await c.tap('Blue','Restore the Blue accent.');
  });
}

function dataControls(flow){
  flow('project-catalogue','mode-projects','Map panels','@result-0',async c=>{
    await c.tap('!Project folder','Open Project folder.');
    const collection='B.C. Climate & Health';
    await captureChoice(c,'project-folders','Project folders');
    await c.tap(collection,'Choose '+collection+'.');
    await c.capture('project-collection','Climate and health projects','@result-0',{at:'@result-0'});
    await c.tap('!Project type','Open Project type.');
    await captureChoice(c,'project-types','Project types');
    await c.tap('Climate maps','Choose Climate maps.');
    await c.capture('project-climate','Climate map collection','@result-0',{at:'@result-0',check:async()=>{
      assert.match(await c.loc('@result-0').innerText(),/Climate maps/);
    }});
  });
  flow('boundary-search','legend','Map panels','@all-boundaries',async c=>{
    await c.expand();
    await c.tap('@all-boundaries','Open All boundaries.');
    await c.fill('?Search boundary types','census','Enter census.');
    await c.blur('?Search boundary types');
    await c.capture('census-boundaries','Census boundary matches','@boundary-ct',{at:'@boundary-ct'});
    await c.tap('@boundary-ct','Choose Census tracts.');
    await c.see('Find and zoom to an area',36000);
    await c.tap('@toggle-boundaries','Turn on Emphasize outlines.');
    await c.capture('census-outlines','Emphasized tract outlines','Find and zoom to an area',{at:'@toggle-boundaries'});
    await c.tap('Find and zoom to an area','Open Find and zoom to an area.');
    await c.capture('census-tracts','Find a census tract','@pick-0',{at:'@pick-0'});
    await c.tap('@pick-0','Select the first tract.');
    await c.gone('Map legend');
    await c.capture('census-tract','Map fitted to a census tract','@map-scale',{wait:950});
  });
  const walkability='#[aria-label^="Walkability. "]:not([aria-label*="loading" i]):visible';
  flow('mobility-editor','mode-walkability','Layer controls',walkability,async c=>{
    await c.tap('@open-legend','Open the Walkability key.');
    await c.expand();
    if(await c.loc('@walkability-grid').getAttribute('aria-checked')==='false'){
      await c.tap('@walkability-grid','Turn on 30 m Mobility Index.');
    }
    await c.tap('Edit study factors','Choose Edit study factors.');
    await c.capture('mobility-factors','Study factor weight','!Study factor',{at:'!Study factor'});
    await c.tap('Grid options','Open Grid options.');
    await c.capture('mobility-options','Mobility grid options','Hide grid options',{at:'Hide grid options'});
    await c.tap('!Study factor','Choose Study factor.');
    await captureChoice(c,'mobility-choices','Mobility factors');
  });
  const correlation='#[aria-label^="Correlation Lab. "]:not([aria-label*="loading" i]):visible';
  flow('lab-spatial','mode-correlate','Map labs',correlation,async c=>{
    await c.tap(correlation,'Tap the Correlation Lab heading.');
    await c.expand();
    c.step('Scroll to the relationship chart.');
    await c.capture('lab-scatter','Relationship between measures','@correlation-region',{at:'@correlation-region'});
    if(await c.loc('@lab-clusters').getAttribute('aria-checked')==='false'){
      await c.tap('@lab-clusters','Turn on Map local clusters.');
    }
    await c.see('@moran-region',42000);
    await c.capture('lab-clusters','Local cluster pattern','@lab-fdr',{at:'@lab-fdr'});
    await c.tap('Residuals','Choose Residuals.');
    await c.capture('lab-residuals','Residual pattern','@moran-region',{at:'@moran-region'});
  });
}

function interactiveMaps(flow){
  flow('ski-custom','open-ski-hills','Ski Hills','Revelstoke Mountain Resort',async c=>{
    await c.tap('!Map options and credits','Open Map options and credits.');
    c.startFrom('ski-options');
    await c.expand();
    await c.tap('@ski-analysis','Open Terrain overlay.');
    await c.tap('Custom filter','Choose Custom filter.');
    await c.capture('ski-custom','Elevation and slope filter','!Maximum slope',{at:'!Minimum slope'});
    await c.tap('!Minimum slope','Open Minimum slope.');
    await c.capture('ski-angles','Slope options','Minimum slope · 15°');
    await c.tap('Minimum slope · 15°','Choose 15°.');
    c.step('Scroll to the aspect controls.');
    await c.capture('ski-aspects','Slope aspects','Reset terrain filters',{at:'Reset terrain filters'});
  });
  flow('cloud-water','open-cloudburst','Cloudburst','@cloud-drain',async c=>{
    const frame='iframe[data-widget="TerrainDOM"]';
    await c.see('#'+frame);
    const note=await waitForTerrain(c);
    const box=await c.p.locator(frame).boundingBox();
    assert(box&&box.height>200&&box.width>250);
    const x=Math.round(box.x+box.width/2);
    const y=Math.round(box.y+box.height/2);
    c.handoff('Hold and release on the terrain to create rain.');
    c.step('Hold the centre of the terrain for two seconds and release.');
    await c.p.mouse.move(x,y);
    await c.p.mouse.down();
    try{await c.pause(2000);}finally{await c.p.mouse.up();}
    const amount=/^[1-9][\d,]* m³$/;
    await c.see(amount,56000);
    await c.capture('cloud-rain','Rain on the terrain',amount,{wait:1100,note});
    await c.tap('@cloud-drain','Tap Drain to clear the water.');
    await c.see('0 m³');
  });
}
