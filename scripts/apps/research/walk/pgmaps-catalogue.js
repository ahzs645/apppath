import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import choices,{captureChoice,captureOverlay,sheetChoices} from './pgmaps-choices.js';
import {wellVariants} from './pgmaps-wells.js';
const names = new Map(JSON.parse(readFileSync(new URL('../../pgmaps/catalogue.json',import.meta.url),'utf8')));
const routeTitle = mode => names.get('mode-'+mode);
const mapBar = mode => '#[aria-label^="'+routeTitle(mode)+'. "]:not([aria-label*="loading" i]):visible';

export default function catalogue(flow){
  navigation(flow);
  legendFlows(flow);
  featureDetails(flow);
  choices(flow,{mapBar,routeTitle});
  wellVariants(flow,mapBar('bcer'));
  flow('search','search','Map panels','?Search places and layers',async ({tap,expand,capture,fill,blur,see,checkpoint,backTo})=>{
    await expand();
    await capture('expanded-search','Full-height search','@search-layer-Parks');
    await tap('@search-layer-Parks','Choose Parks under Layers in Explorer.');
    await capture('layer-search','Search only parks','@clear-search-layer');
    await fill('?Search places and layers','Cottonwood','Enter Cottonwood.');
    await blur('?Search places and layers');
    await see('@match-place-0');
    await tap('@match-place-0','Select Cottonwood Island Park.');
    await capture('search-detail','Park with return to search','@open-parks');
    const restore=checkpoint();
    await tap('@open-parks','Open the park tool from place details.');
    await see('@choose-first');
    await capture('search-park-tool','Park tool with return to details','!Details');
    await backTo('tool','Details','@open-parks');
    await backTo('detail','Search','@match-place-0');
    await tap('@match-place-0','Return to the park details.');
    restore();
    await tap('@site-note','Scroll down to Field notes and choose Add field note.');
    await capture('feature-note','Note attached to a map feature','@field-title');
  });
  flow('sort','results','Map panels','@result-0',async c=>{
    const {tap,capture,expand}=c;
    await expand();
    await tap('@sort-results','Open the Sort results menu.');
    await captureChoice(c,'result-order','Result order');
    await tap('Nearest to map centre','Choose Nearest to map centre.');
    await capture('result-distance','Results by distance',/Straight-line distance from the map centre/, {at:'@result-0'});
  });
  flow('table-layers','table','Table','@table-row-0',async ({tap,see,capture,backTo})=>{
    const sortOrder=expected=>({values:{'Sort by Name':expected}});
    await tap('@table-source','Tap All layers above the table.');
    await capture('table-layers','Table layers','@all-sources');
    await tap('@source-layer-Parks','Choose the Parks layer.');
    await tap('Done','Tap Done.');
    await see('@table-row-0');
    await capture('table-parks','Parks table','@table-source',sortOrder('Name'));
    await tap('!Sort by Name','Tap the Name column heading.');
    await capture('table-sorted','Sorted names','@table-row-0',sortOrder('Name ↑'));
    await tap('!Sort by Name','Tap Name again to reverse the sort.');
    await capture('table-descending','Names in reverse order','@table-row-0',sortOrder('Name ↓'));
    await tap('@table-row-0','Tap the first park.');
    await capture('table-detail','Park with return to table','@save-map');
    await backTo('detail','Table','@table-row-0');
  });
  flow('table-options','table','Table','@table-row-0',async c=>{
    const {loc,tap,capture}=c;
    if(await loc('Visible').isVisible()){
      await tap('Visible','Choose Visible under Map extent.');
      await capture('table-extent','Records in view','@table-row-0');
    }
    await tap('!Table options','Open Table options.');
    await captureOverlay(c,'table-menu','Table options','Fit rows on map','actions');
  });
  flow('table-scope','results','Table','@result-0',async c=>{
    // A deep link can mount a table before the map has measured its
    // viewport. Enter through Results to exercise the live map extent.
    await c.p.waitForFunction(()=>window.readPreviewMaps().some(m=>m.ready),null,{timeout:45000});
    await c.tap('Table','Tap Table beside the Results title.');
    await c.see('@table-row-0');
    await c.tap('@table-source','Open the table layers.');
    await c.fill('?Search layers','Parks','Search layers for Parks.');
    await c.blur('?Search layers');
    await c.gone('@source-layer-Food');
    await c.capture('table-layer-search','Find the Parks layer','@source-layer-Parks');
    await c.fill('?Search layers','','Clear the layer search.');
    await c.blur('?Search layers');
    await c.see('@source-layer-Food');
    await c.tap('@only-in-view','Include only records in the visible map area.');
    await c.capture('table-area-scope','Restrict layers to the map area','@only-in-view-checked');
    await c.tap('Done','Apply the layer scope.');
    await c.see('@table-row-0');
    await c.capture('table-visible','Visible records in the table','#[aria-label="Map extent"] button:nth-of-type(2)[aria-pressed=true]');
    await c.tap('All','Return to all records.');
    await c.see('#[aria-label="Map extent"] button:nth-of-type(1)[aria-pressed=true]');
  });
  flow('table-columns','table','Table','@table-row-0',async ({tap,capture,fill,loc,expand,blur})=>{
    await expand();
    await fill('?Search table','Park','Enter Park in Search table.');
    await blur('?Search table');
    await capture('table-search','Find a record','@table-row-0');
    await tap('!Next columns','Use the right arrow to view later columns.');
    await capture('table-next','Additional columns','!Previous columns');
  });
  flow('table-summary','table','Table','@table-row-0',async c=>{
    await c.tap('Summary','Choose Summary.');
    c.startFrom('summary');
    await c.expand();
    c.step('Scroll to the numeric summary.');
    await c.capture('table-statistics','Numeric summary','Average',{at:'Average'});
    await c.tap('!Summary column','Open Summary column.');
    await captureChoice(c,'table-summary-fields','Summary fields');
    await c.tap('Layer','Choose Layer.');
    await c.capture('table-frequencies','Records by layer','Most frequent');
  });
  flow('table-reorder','table','Table','@table-row-0',async c=>{
    await c.tap('Columns','Choose Columns.');
    c.startFrom('columns');
    await c.expand();
    await c.tap('!First column after Name','Open First column after Name.');
    await captureChoice(c,'table-pick-column','First column choices');
    await c.tap('Details','Choose Details.');
    await c.tap('Rows','Return to Rows.');
    await c.capture('table-details','Reordered table','!Sort by Details');
  });
  flow('legend','legend','Map panels','Map legend',async({tap,see,expand,capture})=>{
    await expand();
    await tap('@all-boundaries','Browse all boundary types.');
    await capture('boundary-types','Reference boundaries','?Search boundary types');
  });
  flow('expanded-key','explore','Map panels','@toggle-legend',async({tap,capture})=>{
    await tap('@toggle-legend','Tap Expand legend beside Map layers.');
    await capture('visible-layers','Expanded map key','#[data-testid="legend-layer-Parks"][aria-checked=true]');
    await tap('@legend-layer-Parks','Tap the Parks key to hide this layer.');
    await capture('filtered-layers','Filtered Explorer map','#[data-testid="legend-layer-Parks"][aria-checked=false]');
  });
  flow('saved-list','detail','Saved items','@save-map',async({tap,capture,see})=>{
    await tap('@save-map','Choose Save to favourites in place details.');
    const note='The favourite is temporary in this review session.';
    await capture('saved-list','Populated favourites','@favourite-0',{note});
    await tap('@favourite-0','Open the saved favourite.');
    // This view is the existing favourite route. Verify the destination
    // without adding a duplicate of that baseline to the gallery.
    await see('@open-favourite');
  });
  flow('catalogue-lower','maps','Map panels','@mode-food',async({center,step,capture})=>{
    await center('@mode-walkability');step('Scroll the map catalogue to Communities.');
    await capture('catalogue-communities','Community maps','@mode-walkability');
    await center('@mode-correlate');step('Continue to the map labs.');
    await capture('catalogue-labs','Map labs and experiments','@mode-correlate');
  });
  // The first two rows on the map are independent tool entry points.
  // Clicking a layer key and clicking the map title lead to different panels.
  // The picker component is shared. Exercise its actual options in each
  // host, then return without changing the record for later tool actions.
  async function browsePrimary(c,id){
    const titles={
      inspections:['restaurant or facility','Restaurant and facility search'],
      canue:['area','CANUE area search'],
      census:['area','Census area search'],
      drought:['basin','Basin search']
    };
    if(!titles[id])return;
    const [label,title]=titles[id];
    await c.expand();
    const restore=c.checkpoint();
    await c.tap('@choose-first','Open the current '+label+'.');
    await c.see('@pick-0');
    await c.capture(id+'-pick',title,'?Find '+label,{at:'@pick-0'});
    await c.tap('@choose-first','Cancel the search.');
    await c.gone('@pick-0');
    restore();
  }
  function tool(mode,id,title,marker,additional){
    flow('tool-'+id,'mode-'+mode,'Map tools',mapBar(mode),async c=>{
      await c.tap(mapBar(mode),'Tap the '+routeTitle(mode)+' heading.');
      await c.tap('@open-'+id,'Choose '+title+'.');
      await c.see(marker,30000);
      // Animated DOM widgets can announce ready before painting their canvas.
      if(id!=='food-spinner')await c.capture('tool-'+id,title,marker,{wait:750});
      await browsePrimary(c,id);
      if(['canue','census','crime','drought','chargers','inspections'].includes(id)){
        await sheetChoices(c,'tool-'+id);
      }
      if(additional)await additional(c);
    });
  }
  tool('food','food-spinner','Food spinner','Wheel',async ({see,tap,capture})=>{
    await tap('Places','Tap Places.');
    await see(/eligible/);
    await capture('food-places','Places on the wheel','#[aria-label="Food spinner view"] button:nth-of-type(2)[aria-pressed=true]');
    await tap('Options','Tap Options.');
    await see('Wheel size');
    await capture('food-options','Food spinner options','#[aria-label="Food spinner view"] button:nth-of-type(3)[aria-pressed=true]');
    await tap('Wheel','Return to Wheel.');
    await see('!Spin wheel');
    await capture('tool-food-spinner','Food spinner','!Spin wheel',{wait:2400,wheel:true});
  });
  tool('food','inspections','Inspections','@choose-first',async({tap,expand,capture,loc,see})=>{
    await expand();
    await see('@visit-0');
    const visit=await loc('@visit-0').innerText();
    await tap('@visit-0','Open the first recorded inspection.');
    await capture('inspection-visit','Recorded inspection','@visit-0',{at:'@visit-0',check:async()=>{
      if(visit===await loc('@visit-0').innerText())throw Error('Visit details did not expand');
    }});
    await tap('@inspection-metric-1','Select the second metric under Map colours.');
    await capture('inspection-colour','Colour by inspection metric','@inspection-metric-1',{at:'@inspection-metric-1'});
  });
  tool('transit','transit','Departures','@choose-first',async({tap,capture,expand})=>{
    await expand();
    await tap('@choose-first','Tap the current stop or route.');
    await capture('transit-pick','Stop or route search','@pick-0',{at:'@pick-0'});
  });
  tool('ev','chargers','Charger filters','All levels',async({tap,capture})=>{
    await tap('All levels','Open the Charging level menu.');
    await tap('DC fast','Choose DC fast.');
    await capture('charger-fast','Fast charging stations','@apply-map-filter');
    await tap('@apply-map-filter','Choose Show on map.');
    await capture('charger-filtered','Filtered charger map',mapBar('ev'));
  });
  flow('tool-air','mode-air','Map tools',mapBar('air'),async c=>{
    await c.tap(mapBar('air'),'Tap the '+routeTitle('air')+' heading.');
    await c.tap('@open-air','Choose Station history.');
    await c.see('@choose-first');
    const chart=async()=>{
      // The source offers Retry while a request is merely slow. Wait for
      // the chart or a final state before making a second read.
      await c.p.waitForFunction(()=>{
        const title=document.body.innerText;
        // SeriesChart hides its section title when a period menu is present.
        // A title by itself would actually match its no-readings state.
        return !!document.querySelector('[data-testid="chart-bar-23"]')||
          title.includes('Retry')&&!title.includes('Still loading…')&&
          !title.slice(-550).includes('Loading…');
      },null,{timeout:24000});
      return c.loc('@chart-bar-23').isVisible();
    };
    if(!await chart()){
      const restore=c.checkpoint();
      await c.tap('Retry','Retry the archive.');
      const available=await chart();
      restore(); // The Retry action only exists after a transient error.
      if(!available)throw Error('BC ENV station history remained unavailable after a retry.');
    }
    const checkBars=n=>async()=>{
      const count=await c.p.locator('[data-testid^="chart-bar-"]').count();
      if(count!==n)throw Error('Expected '+n+' station readings, received '+count);
    };
    await c.capture('tool-air','Station history','@chart-bar-23',{check:checkBars(24),note:'Check the archive date before using a reading.'});
    await c.expand();
    await c.tap('24 hours','Open the Period menu.');
    await captureChoice(c,'air-period','Station history periods');
    await c.tap('7 days','Choose 7 days.');
    await c.capture('air-daily','Daily means','#[data-testid="chart-bar-6"]:last-child',{check:checkBars(7)});
    await c.tap('@chart-bar-2','Tap the third day to colour the charted station on the map.');
    // UIKitWeb maps RN selected buttons to the corresponding pressed state.
    await c.capture('air-day','Selected daily reading','#[data-testid="chart-bar-2"][aria-pressed=true]',{check:checkBars(7)});
    await c.tap('7 days','Open the Period menu again.');
    await c.tap('30 days','Choose 30 days.');
    await c.capture('air-month','Thirty days of station readings','@chart-bar-29',{check:checkBars(30)});
  });
  flow('air-stations','mode-air','Map tools',mapBar('air'),async c=>{
    await c.tap(mapBar('air'),'Tap the '+routeTitle('air')+' heading.');
    await c.tap('@open-air','Choose Station history.');
    await c.expand();
    await c.tap('@choose-first','Open the Station list.');
    await c.capture('air-stations','Air quality station search','?Find station',{at:'@pick-4'});
  });
  tool('drought','drought','Basin history','@drought-range',async({tap,capture,expand})=>{
    await expand();
    await tap('@drought-range','Tap the date range.');
    await capture('drought-period','Drought reporting period','?From · YYYY-MM-DD');
  });
  tool('canue','canue','Monthly air quality','@canue-catalogue',async({tap,capture,expand})=>{
    await expand();
    await tap('@canue-catalogue','Open the CANUE catalogue.');
    await capture('canue-catalogue','CANUE catalogue','CANUE catalogue',{wait:1200});
  });
  flow('canue-grid','mode-canue','Map tools',mapBar('canue'),async c=>{
    const heading=mapBar('canue');
    async function open(){
      if(!await c.loc('@open-canue').isVisible())await c.tap(heading,'Tap the CANUE heading.');
      await c.tap('@open-canue','Open Monthly air quality.');
      await c.see('@canue-catalogue');
      await c.expand();
      if(!await c.loc('@canue-grid').isVisible())await c.tap('@canue-catalogue','Open the CANUE catalogue.');
      await c.see('@canue-grid');
    }
    await open();
    const toggle='#[data-testid="canue-grid"]';
    await c.see(toggle+'[aria-checked=false]');
    await c.tap('@canue-grid','Turn on Show 1 km grid cells.');
    await c.see(toggle+'[aria-checked=true]');
    await c.p.waitForFunction(()=>window.previewCamera()?.zoom>=4.99);
    await c.capture('canue-grid','CANUE grid display',toggle+'[aria-checked=true]');
    await c.tap('!Close','Close Monthly air quality.');
    await c.gone('@canue-grid');
    // The tool is nested. Closing it leaves the full-height results sheet
    // over the map, even though the 1 km layer is already loaded.
    await c.see('@open-canue');
    await c.tap('!Close','Close the CANUE results to expose the grid.');
    await c.gone('@open-canue');
    await c.p.waitForFunction(()=>!!window.previewGridPoint(),null,{timeout:185000,polling:700});
    const hit=await c.p.evaluate(()=>window.previewGridPoint());
    assert(hit?.layer);
    console.log('CANUE visible grid cell',hit);
    c.handoff('A grid reading depends on the current tiles and the map viewport.');
    c.step('Tap a visible grid cell on the map.');
    await c.point(hit.x,hit.y);
    const label=/CANUE · 1 km grid cell · 2023/;
    await c.see(label);
    await c.capture('canue-reading','Air quality in one grid cell',label,{check:async()=>{
      assert.match(await c.body(),/2023 · [\d.,]+\s*µg\/m/);
    }});
    await c.tap('!Close','Close the cell detail.');
    await c.gone(label);
    await open();
    await c.see(toggle+'[aria-checked=true]');
    await c.tap('@canue-grid','Turn off the grid.');
    await c.see(toggle+'[aria-checked=false]');
  });
  tool('census','census','Compare areas','@choose-second',async c=>{
    const {tap,capture,expand,see}=c;
    await expand();
    await tap('@choose-second','Select Choose to compare.');
    await see('@pick-0');
    await tap('@pick-0','Choose the first alternative area.');
    await capture('census-pair','Two census areas','@choose-second',{at:'@choose-second'});
    await tap('@census-variables','Open the variables browser.');
    await capture('census-catalogue','Census variables','?Search by name or vector ID',{at:'?Search by name or vector ID'});
    await sheetChoices(c,'census-variables');
  });
  tool('crime','crime','Report trends','@range-start',async c=>{
    await c.backTo('tool','Results','@open-crime');
  });
  flow('park-details','tool','Map tools','@choose-first',async({tap,capture,expand})=>{
    await expand();
    await tap('@choose-first','Tap the selected park, trail or amenity.');
    await capture('park-pick','Park and trail search','@pick-0');
  });
}

// The data cards are separate from the map, its key and its tools. Follow
// the first real result for each remaining profile from featureDetails.ts.
// Match the selected title before and after returning to the results list.
function featureDetails(flow){
  for(const [mode,id,title] of [
    ['transit','transit','Stop or route information'],
    ['ev','ev','Charging station information'],
    ['air','air','Air station reading'],
    ['heatShade','heat','Heat and shade site'],
    ['flood','flood','River station readings'],
    ['drought','drought','Basin report archive'],
    ['monitoring','monitoring','Monitoring site visits'],
    ['canue','canue','Monthly air quality by area'],
    ['openLitterMap','litter','Items reported at a location'],
    ['census','census','Population and housing'],
    ['crime','crime','Incident report'],
    ['walkability','walk','Community walking infrastructure'],
    ['network','network','Cell site information'],
    ['icbc','icbc','Crash location records'],
    ['wars','wars','Wildlife collision report'],
    ['index','index','Index score for one area'],
    ['density','density','Density measures for one area'],
    ['correlate','correlate','Paired measurements for one area'],
  ]){
    flow('feature-'+id,'mode-'+mode,'Map records',mapBar(mode),async c=>{
      await c.tap(mapBar(mode),'Tap the '+routeTitle(mode)+' heading.');
      await c.see('@result-0');
      const original=(await c.loc('@result-0').innerText()).trim();
      const name=original.split('\n')[0].trim();
      await c.tap('@result-0','Open the first result.');
      await c.gone('@result-0');
      await c.see('@save-map');
      await c.expand();
      const note=['transit','ev','air','flood','drought','monitoring'].includes(mode)
        ? 'This is a captured example. Check current conditions with the provider.' : undefined;
      await c.capture('record-'+id,title,'@save-map',{note,check:async()=>{
        if(!name||!(await c.body()).includes(name))throw Error('Record does not match the selected result.');
      }});
      await c.backTo('detail','Results','@result-0');
      if((await c.loc('@result-0').innerText()).trim()!==original)throw Error('The first result changed on return.');
    });
  }
  flow('feature-parcelmap','mode-parcelmap','Map records',mapBar('parcelmap'),async c=>{
    // The initial Prince George view places the road at (110,434). Aim
    // inside the large parcel below it, once the camera and PMTiles settle.
    const x=169,y=501;
    await c.p.waitForFunction(({x,y})=>
      document.elementFromPoint(x,y)?.matches('.maplibregl-canvas')&&
      window.readPreviewMaps().some(m=>m.ready&&m.quiet>800)&&
      window.readPreviewMaps(true).some(m=>m.ready&&m.overlays>0),
      {x,y},{timeout:95000,polling:400});
    await c.point(x,y);
    c.step('Tap the large green parcel below and left of the map centre.');
    await c.see(/^Parcel /);
    await c.see('@save-map');
    await c.expand();
    await c.capture('record-parcelmap','Parcel information','@save-map',{note:'Parcel boundaries are shown for research only.'});
    await c.tap('!Close','Close the parcel details.');
    await c.gone('@save-map');
  });
}

// Adapt the phone's native scale-options, map-scale and map-view-switch
// Maestro scenarios to this portrait viewport and the web map controls.
function navigation(flow){
  flow('tab-drag','explore','Tabs','@current-explore',async c=>{
    await c.see('@map-scale');
    c.handoff('Keep a finger down while moving between the tabs.');
    c.step('Press Explore and slide towards Saved without lifting your finger.');
    await c.p.mouse.move(66,824);
    await c.p.mouse.down();
    try{
      await c.p.mouse.move(247,824,{steps:14});
      await c.capture('tab-drag','Glass tab selector during a drag','#[data-control="UITabBar"][data-dragging="true"] [data-testid="tab-saved"][data-active="true"]');
    }finally{
      await c.p.mouse.up();
    }
    await c.see('@current-saved');
    await c.pan(247,824,156,824);
    await c.see('@current-maps');
  });
  flow('map-tabs','explore','Tabs','@map-tabs-expanded',async c=>{
    await c.see('@map-scale');
    await c.pan(140,379,190,506);
    c.step('Drag the centre of the map down and slightly to the right.');
    await c.capture('compact-tabs','Compact map tabs','@map-tabs-compact');
    await c.tap('@current-explore','Tap the Explore tab to expand it.');
    await c.see('@map-tabs-expanded');
  });
  flow('map-information','explore','Map panels','@map-scale',async c=>{
    await c.tap('!Map information','Open Map information in the upper right.');
    const content=c.p.locator('dialog.pg-credits');
    await c.see(content.getByRole('link',{name:/OpenStreetMap/}));
    await c.capture('map-information','Map credits',content.getByRole('link',{name:/OpenStreetMap/}),{check:async()=>{
      if(!/OpenStreetMap/.test(await content.innerText()))throw Error('Map credits are still loading');
    }});
    await c.point(200,600);
    c.step('Tap the map to close it.');
    await c.gone(content);
  });
  flow('map-scale','explore','Map panels','@map-scale',async c=>{
    await c.tap('@map-scale','Tap the scale in the lower left.');
    await captureOverlay(c,'map-scale','Scale units and design','Alternating blocks');
    await c.tap('Imperial','Choose Imperial.');
    await c.gone('Alternating blocks');
    await c.see('#[data-testid="map-scale"][aria-label*=" ft"],[data-testid="map-scale"][aria-label*=" mi"]');
    await c.tap('@map-scale','Open the scale again.');
    await c.tap('Alternating blocks','Choose Alternating blocks.');
    await c.gone('Imperial');
    await c.tap('@map-scale','Open the scale once more.');
    await c.tap('Metric and imperial','Choose Metric and imperial.');
    await c.gone('Imperial');
    await c.capture('scale-dual','Dual units and block scale','#[data-testid="map-scale"][aria-label*=" · "]');
  });
  flow('food-hazard','mode-food','Map tools',mapBar('food'),async c=>{
    await c.tap('@open-legend','Open the Food Safety legend.');
    await c.tap('Show hazard ratings','Choose Show hazard ratings.');
    await c.tap('!Close','Close Map legend.');
    await c.capture('hazard-view','Hazard ratings','#[data-testid="open-legend"][aria-label*="Hazard" i]');
    await c.tap('@toggle-legend','Expand the legend.');
    await c.capture('hazard-labels','Hazard rating groups','!Collapse legend');
  });
  flow('map-photo','add','Field','@add-photo',async c=>{
    await c.tap('@add-photo','Choose Photo.');
    await c.gone('@add-photo');
    await c.capture('photo-placement','Choose a photo position',/Tap the map to place your photo/);
    await c.point(188,378);
    c.step('Tap the centre of the map.');
    await c.capture('photo-record','Photo record','Choose photo',{at:'Choose photo',note:'The camera and photo library require a device.'});
  });
}

// Per-map legends expose the controls for each dataset, independently of
// the menu under the Layers button on the right.
export function legendFlows(flow) {
  const retryCarriers='Carrier tiles unavailable · Retry';
  const unpublished=/Individual carrier maps haven.t been published/;
  async function carrierStatus(c){
    const available=c.loc('@carrier-layers');
    const retry=c.loc(retryCarriers);
    const final=available.or(retry).or(c.loc(unpublished)).first();
    await c.see(final);
    if(await retry.isVisible()){
      const restore=c.checkpoint();
      await c.tap(retryCarriers,'Retry individual carrier coverage.');
      await c.see(final);
      restore();
    }
    if(await available.isVisible())return;
    if(await retry.isVisible())return 'Individual carrier tiles were unavailable after a retry. The combined CRTC coverage and ISED site filters are available.';
    await c.see(unpublished);
    return 'Individual carrier maps are unpublished in this dataset. The combined CRTC coverage and ISED site filters are available.';
  }
  function key(mode,id,title,target,after){
    flow('key-'+id,'mode-'+mode,'Layer controls',mapBar(mode),async c=>{
      await c.tap('@open-legend','Open the map key under '+routeTitle(mode)+'.');
      await c.see('Map legend');
      await c.expand();
      await c.see(target);
      const note=mode==='network'?await carrierStatus(c):undefined;
      c.step('Scroll to '+title+'.');
      await c.capture('key-'+id,title,target,{at:target,note});
      if(after)await after(c,note);
    });
  }
  key('explorer','explorer','Additional online layers','Additional online layers',async c=>{
    await c.tap('Filter by date','Open Filter by date.');
    await c.capture('key-dates','Explorer date range','?From · YYYY-MM-DD',{at:'?From · YYYY-MM-DD'});
    await c.tap('@explorer-heatmap','Enable Point density heatmap.');
    await c.tap('!Close','Close Map legend.');
    await c.gone('Map legend');
    await c.capture('key-density-map','Explorer heatmap',mapBar('explorer'),{wait:800});
  });
  key('food','food','Inspection timeline','@food-month',async c=>{
    await c.tap('@food-changes','Open Filter by rating change.');
    await captureChoice(c,'key-food-changes','Rating change options');
  });
  key('transit','transit','Stop filters','@transit-stop-filter',async c=>{
    await c.tap('@transit-one-route','Open Show one route.');
    await captureChoice(c,'key-transit-routes','Transit routes');
  });
  key('air','air','Air quality corrections','Station density heatmap',async c=>{
    await c.tap('Chart','Open Chart from the map legend.');
    await c.see('@choose-first');
    await c.see('@chart-bar-23');
    // The Results route opens the same chart with a different return target.
    await c.capture('key-air-chart','Station history with return to legend','!Legend',{
      note:'Check the archive date before using a reading.'
    });
    await c.backTo('tool','Legend','Station density heatmap');
  });
  key('heatShade','heat','Satellite temperature','@surface-temperature',async c=>{
    if(await c.loc('@surface-temperature').getAttribute('aria-checked')==='false')
      await c.tap('@surface-temperature','Turn on Daytime surface temperature.');
    await c.capture('key-period','Temperature period and opacity','@surface-period',{at:'@surface-period'});
  });
  key('flood','flood','BC River Forecast Centre','@flood-mode');
  key('monitoring','monitoring','Latest field visit','@monitoring-visits');
  key('openLitterMap','litter','OpenLitterMap','@litter-category');
  key('crime','crime','Property crime density','@crime-heat');
  key('walkability','walk','Mobility Index','@walkability-grid',async c=>{
    if(await c.loc('@walkability-grid').getAttribute('aria-checked')==='false')
      await c.tap('@walkability-grid','Turn on 30 m Mobility Index.');
    await c.tap('@walkability-preset','Open Study preset.');
    await captureChoice(c,'key-walk-presets','Mobility study presets');
  });
  key('network','network','CRTC coverage','@coverage-5G',async(c,note)=>{
    await c.see('@coverage-LTE');
    await c.see('@network-province');
    const restore=c.checkpoint();
    if(await c.loc('@carrier-layers').isVisible()){
      await c.tap('@carrier-layers','Open carrier layers.');
      const carrier=c.p.locator('[data-testid^="carrier-group-"]').first();
      await c.capture('key-carriers','Carrier groups',carrier,{at:carrier});
      await c.tap('@carrier-layers','Close carrier layers.');
      restore();
    }
    c.step('Scroll down to Cell sites.');
    await c.capture('key-network-sites','Cell site filters','@network-technology',{at:'@network-technology',note});
    for(const [key,title] of [
      ['province','Province or territory'],['technology','Technology'],['band','Spectrum band'],
      ['siteType','Site type'],['structure','Structure']
    ]){
      const close=c.checkpoint();
      await c.tap('@network-'+key,'Open '+title+'.');
      await captureChoice(c,'network-'+key.toLowerCase(),'Cell sites · '+title,{dismiss:true});
      close();
    }
  });
  key('icbc','icbc','ICBC crash locations','@icbc-dataset');
  key('wars','wars','Wildlife collisions','@wars-species',async c=>{
    const annual=/Annual reports/;
    await c.see(annual);
    c.step('Continue down to the annual chart.');
    await c.capture('key-wars-history','Wildlife reports by year',annual,{at:annual});
  });
  flow('wars-chart','mode-wars','Layer controls',mapBar('wars'),async c=>{
    await c.tap('@open-legend','Open the wildlife collision map key.');
    await c.see('Map legend');
    await c.expand();
    await c.see('@wars-year');
    const counts=async()=>(await c.body()).match(/[\d,]+ reports · [\d,]+ animals/)?.[0];
    const previous=await counts();
    assert(previous);
    const cursor='input[data-testid="chart-timeline"]';
    const months=c.p.locator(cursor+'[max="11"]');
    const years='#'+cursor+':not([max="11"])';
    await c.see(years);
    assert.equal(await c.p.locator(cursor).count(),2);
    const month=await months.inputValue(),initial=Number(await c.loc(years).inputValue());
    const key=await c.loc('@wars-year').innerText();
    assert.match(key,/All years/);
    await c.center(years);
    c.step('Scroll to Annual reports.');
    await c.press(years,'ArrowLeft');
    c.step('Move the annual slider one year to the left.');
    await c.p.waitForFunction(()=>/\b\d{4}\b/.test(document.querySelector('[data-testid=wars-year]')?.innerText));
    const year=(await c.loc('@wars-year').innerText()).match(/\b\d{4}\b/)[0];
    assert.equal(Number(await c.loc(years).inputValue()),initial-1);
    assert.equal(await months.inputValue(),month);
    const at=await counts();
    assert(at&&previous!==at);
    console.log('Wildlife reports',previous,'→',year,at);
    await c.capture('wars-chart','Year selected in the annual chart',years,{at:'Annual reports',
      note:'The Year picker follows the annual chart. The month slider stays in place.'});
    await c.capture('wars-counts','Counts for the selected year','@wars-year',{at:'@wars-year'});
    await c.tap('@wars-year','Open Year.');
    await c.tap(c.p.getByRole('menuitemradio',{name:'All years',exact:true}),'Restore All years.');
    await c.gone('#[role="menuitemradio"]');
    assert.equal(await c.loc('@wars-year').innerText(),key);
    assert.equal(await counts(),previous);
  });
  key('assessment','assessment','Zoning amendments','@assessment-amendments',async c=>{
    await c.tap('@assessment-amendments','Turn on Zoning amendments.');
    await c.capture('key-adoption-year','Amendments by year','@amendment-year',{at:'@amendment-year'});
  });
  key('bcer','bcer','Well filters','@bcer-area');
  function inspect(mode,id,title,target,after){
    flow('inspect-'+id,'mode-'+mode,'Map records',mapBar(mode),async c=>{
      await c.tap(mapBar(mode),'Tap the '+routeTitle(mode)+' heading.');
      await c.tap('@result-0','Open the first result.');
      await c.see(target);
      await c.expand();
      await c.capture('inspect-'+id,title,target,{at:target});
      if(after)await after(c);
    });
  }
  inspect('water','water','Water system records','@water-notices',async c=>{
    await c.tap('@water-notices','Choose Dated notices.');
    const records=/^Dated notices · \d/;
    await c.capture('inspect-notices','Water notices',records,{at:records,note:'These records are a snapshot. Check with the issuer for current notices.'});
  });
  inspect('bcer','bcer','Well site details','@bcer-record',async c=>{
    await c.tap('@bcer-record','Open the linked well record.');
    await c.see('@bcer-record-tab',30000);
    await c.capture('inspect-well','Well record','@bcer-record-tab',{at:'@bcer-record-tab'});
  });
  inspect('assessment','assessment','Property history','@parcel-zoning',async c=>{
    await c.tap('@parcel-zoning','Open City zoning and bylaws.');
    await c.see('@parcel-dates',34000);
    await c.capture('inspect-zoning','City zoning and bylaws','@parcel-dates',{at:'@parcel-dates'});
    await c.tap('@parcel-dates','Open the date comparison.');
    await c.capture('inspect-dates','Parcel and zoning dates','@parcel-from',{at:'@parcel-from'});
  });
  inspect('remediation','remediation','Remediation record','@site-note');
  for (const [mode,item,title] of [
    ['index','@edit-model','Index weights'],
    ['density','Highest densities','Density ranking'],
    ['correlate','@swap-measures','Measures and association']
  ]){
    flow('lab-'+mode,'mode-'+mode,'Map labs',mapBar(mode),async c=>{
      await c.tap(mapBar(mode),'Tap the '+routeTitle(mode)+' heading.');
      await c.see(item,25000);
      await c.expand();
      c.step('Scroll to the model controls.');
      const x=mode==='correlate'?(await c.loc('!Horizontal measure').innerText()).trim():null;
      const y=mode==='correlate'?(await c.loc('!Vertical measure').innerText()).trim():null;
      const axes=(first,second)=>({'Horizontal measure':first,'Vertical measure':second});
      await c.capture('lab-'+mode,title,item,{at:item,values:x?axes(x,y):undefined});
      if(mode==='index'){
        await c.tap(item,'Choose Edit model.');
        await c.capture('lab-weights','Factor editor','@model-factor',{at:'@model-factor'});
      }
      if(mode==='correlate'){
        if(!x||!y||x===y)throw Error('Expected two distinct measures.');
        await c.tap(item,'Swap the plotted measures.');
        await c.capture('lab-swapped','Reversed axes',item,{at:item,values:axes(y,x)});
      }
    });
  }
}
