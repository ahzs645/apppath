import assert from 'node:assert/strict';
import {captureChoice,captureOverlay} from './pgmaps-choices.js';
const campus='UNBC campus';
const hill='Ski Hills';

// A zero water volume alone can be present while the terrain loads.
// Wait for a real elevation interval and the end of the pending state.
export async function waitForTerrain(c){
  const height=c.loc(/^[-\d,]+ m – [-\d,]+ m$/);
  const failed=c.loc(/Could not load terrain/);
  for(let attempt=0;attempt<2;attempt++){
    // WebGL may need several minutes under concurrent software rendering.
    // A visible shell is not enough. Still require a complete elevation range.
    await c.see(height.or(failed).first(),260000);
    if(!await failed.isVisible())break;
    if(attempt)throw Error('Terrain still unavailable after a retry');
    const restore=c.checkpoint();
    await c.tap('Retry','Retry loading the terrain.');
    await c.gone(failed);
    restore();
  }
  await c.gone('Loading terrain…',98000);
  const range=(await height.innerText()).trim();
  const [minimum,maximum]=range.split(' – ').map(v=>Number(v.replace(/,| m/g,'')));
  assert(Number.isFinite(minimum)&&Number.isFinite(maximum)&&maximum>minimum,'Missing elevation interval');
  await c.see('0 m³');
  console.log('TERRAIN',range);
  if(await c.loc('Map detail unavailable.').isVisible())return 'Elevation loaded. Additional street detail was unavailable.';
}

export default function places(flow){
  function indoor(key,run){
    flow('campus-'+key,'open-unbc',campus,'@indoor-legend',async c=>{
      await c.see('#iframe[data-widget="IndoorDOM"]');
      await c.p.waitForFunction(()=>!/Opening (UNBC|floor)/.test(document.body.innerText));
      await run(c);
    });
  }
  indoor('floors',async c=>{
    await c.tap('@indoor-floor','Tap Floor 1.');
    await captureOverlay(c,'campus-floors','Choose a floor','@indoor-floor-campus');
    await c.tap('@indoor-floor-campus','Choose Campus outdoors.');
    await c.capture('campus-outdoors','Campus outdoors','Campus',{wait:1900,check:({maps})=>{
      const map=maps.at(-1);
      // Double-counting the previous floor's camera padding once produced
      // a city-wide map even though the Campus button already looked right.
      assert(map?.zoom>14&&map.zoom<16&&map.overlays>0,'The outdoor map must frame UNBC');
      console.log('CAMPUS',map.zoom,'zoom,',map.overlays,'overlay features');
    }});
  });
  indoor('angle',async c=>{
    const angle = await c.loc('@indoor-angle').getAttribute('aria-label');
    await c.tap('@indoor-angle','Tap '+angle+'.');
    await c.p.waitForFunction(old=>document.querySelector('[data-testid=indoor-angle]')?.ariaLabel!==old,angle);
    await c.capture('campus-angle','Alternate floor view','@indoor-angle',{wait:1850});
  });
  indoor('search',async c=>{
    await c.tap('!Find a place','Open Find a place.');
    c.startFrom('unbc-search');
    await c.fill('?Room, office, person or locker','library','Enter library.');
    await c.blur('?Room, office, person or locker');
    await c.capture('campus-results','Room and path matches','Rooms and paths',{wait:1300});
  });
  indoor('route',async c=>{
    await c.tap('!Directions','Open Directions.');
    c.startFrom('unbc-directions');
    await c.tap('@indoor-example-1','Choose the outdoor walking example.');
    await c.capture('campus-outdoor-route','Outdoor walking route','Start');
    await c.tap('Steps','Open Steps.');
    await c.capture('campus-elevation','Ground elevation profile','Outdoor walk');
  });
  indoor('renderer',async c=>{
    // useCampus.enterLevel leaves facility unset on Floor 1. IndoorDOM
    // switches its visitor on inside the same frame for main floors.
    const drawing=c.p.frameLocator('iframe[data-widget="IndoorDOM"]')
      .locator('canvas.floor-canvas + div canvas').first();
    assert(!await drawing.isVisible(),'Visitor already enabled on the campus map');
    await c.tap('!Map information','Open Map information.');
    c.startFrom('unbc-info');
    await c.see('Use separate floor drawing');
    await c.tap('@indoor-renderer','Tap Use separate floor drawing.');
    await c.gone('@indoor-renderer');
    await c.see(drawing,125000);
    const size=await drawing.evaluate(el=>[el.width,el.height]);
    assert(size[0]>=300&&size[1]>=580,'Drawing canvas is too small');
    await c.capture('campus-renderer','Separate floor drawing','@indoor-floor',{wait:2600,scene:drawing});
    await c.tap('!Map information','Reopen Map information.');
    await c.see('Showing the separate floor drawing');
    await c.capture('campus-drawing-info','Floor drawing options','Use campus map',{at:'@indoor-renderer'});
    await c.tap('@indoor-renderer','Return to the campus map.');
    await c.gone('@indoor-renderer');
    await c.gone(drawing,125000);
    await c.see('@indoor-floor');
  });
  indoor('credits',async c=>{
    await c.tap('!Map information','Open Map information.');
    c.startFrom('unbc-info');
    await c.center('@indoor-basemap-credits');
    c.step('Scroll to Campus sources.');
    await c.capture('campus-sources','Campus data sources','@indoor-basemap-credits');
    await c.tap('@indoor-basemap-credits','Open Basemap credits.');
    const credits=c.p.locator('dialog.pg-credits[open]');
    await c.see(credits);
    await c.gone('@indoor-basemap-credits');
    await c.see(credits.getByRole('link',{name:/OpenStreetMap/}));
    await c.capture('campus-credits','Campus basemap credits',credits.getByRole('link',{name:/OpenStreetMap/}),{check:async()=>{
      assert.match(await credits.innerText(),/OpenStreetMap/);
    }});
    await c.point(200,600);
    c.step('Tap the map to close it.');
    await c.gone(credits);
    await c.see('@indoor-legend');
  });
  indoor('slopes',async c=>{
    await c.tap('!Map information','Open Map information.');
    c.startFrom('unbc-info');
    await c.tap('@indoor-slopes','Turn on Colour paths by slope.');
    await c.see(/Estimated from LidarBC ground heights/,36000);
    await c.capture('campus-slopes','Outdoor path slopes','#[data-testid="indoor-slopes"][aria-checked=true]',{at:'@indoor-slopes'});
    await c.tap('!Close','Close the information panel.');
    await c.gone('@indoor-slopes');
    await c.tap('@indoor-legend','Expand Legend.');
    await c.capture('campus-key','Campus legend','@indoor-legend');
  });
  function ski(name,run) {
    flow('ski-'+name,'open-ski-hills',hill,'Revelstoke Mountain Resort',run);
  }
  ski('legend',async c=>{
    await c.tap('@ski-legend','Expand the ski map legend.');
    await c.capture('ski-key','Run and lift symbols','@ski-legend');
  });
  ski('ride',async c=>{
    await c.tap('@ski-ride','Tap Free ride.');
    // The packaged terrain, embedded renderer and native controls become
    // ready separately. The pause button appears after the first frame.
    const error=c.p.getByText('Try again',{exact:true});
    const controls=c.loc('!Pause ride');
    await c.see(controls.or(error).first(),320000);
    assert(!await error.isVisible(),'Free ride could not load its terrain');
    const scene=c.p.frameLocator('iframe[data-widget=SkiRide]');
    // Read the canvas in its own document. A cross-frame boundingBox
    // requires another compositor pass for each ancestor while riding.
    const canvas=scene.locator('canvas:visible').first();
    await c.capture('ski-ride','Free ride',controls,{wait:950,check:async()=>{
      const size=await canvas.evaluate(el=>({
        width:el.clientWidth,height:el.clientHeight,buffer:el.width*el.height,
      }),null,{timeout:180000});
      assert(size.width>260 && size.height>380 && size.buffer>0,'The terrain canvas is not filling the viewer');
    }});
    await c.tap('!Pause ride','Tap Pause ride.');
    await c.capture('ski-paused','Ride paused','@ride-resume');
    const paused=c.checkpoint();
    await c.tap('Best times','Choose Best times.');
    await c.capture('ski-times','Best times for each run','Hide best times',{at:'Hide best times'});
    await c.tap('Hide best times','Collapse the leaderboard.');
    await c.gone('Hide best times');
    paused();
    await c.tap('@ride-resume','Resume the ride.');
    await c.tap('!Ride options and map credits','Choose Ride options and map credits.');
    await c.capture('ski-ride-options','Ride options','Ride options');
    await c.tap('How to ride','Open How to ride.');
    await c.see(/Steer with your left thumb/);
    await c.capture('ski-controls','Free ride controls','Hide controls',{at:'Hide controls'});
  });
  ski('planner',async c=>{
    await c.tap('!Map options and credits','Open Map options and credits.');
    c.startFrom('ski-options');
    await c.tap('@ski-plan','Choose Plan a route.');
    c.startFrom('ski-route');
    await c.see('@ski-swap',40000);
    const start=c.p.locator('[data-testid^="ski-route-"]').first();
    await c.tap(start,'Open the starting point menu.');
    await c.see(/Pick on the map/);
    await captureChoice(c,'ski-start','Route starting points');
    await c.tap(/Pick on the map/,'Choose Pick on the map.');
    await c.capture('ski-place','Place a ski route start','Back to route');
  });
  ski('terrain',async c=>{
    await c.tap('!Map options and credits','Open Map options and credits.');
    c.startFrom('ski-options');
    await c.expand();
    await c.see('@ski-analysis',30000);
    c.step('Scroll down to Terrain.');
    await c.capture('ski-terrain','Terrain analysis','@ski-analysis',{at:'@ski-analysis'});
    await c.tap('@ski-analysis','Open Terrain overlay.');
    await c.see('Custom filter');
    await captureChoice(c,'ski-overlays','Terrain overlays',{dismiss:true});
  });
  ski('profile',async c=>{
    await c.tap('!Find runs and lifts','Open Find runs and lifts.');
    c.startFrom('ski-runs');
    const result=c.dialog.locator('[data-testid^="ski-"]').first();
    await c.tap(result,'Choose the first result.');
    await c.capture('ski-selection','Selected run or lift','@ski-details');
    await c.tap('@ski-details','Tap the selected trail card.');
    await c.see('@ski-profile');
    await c.expand();
    await c.capture('ski-profile','Trail profile and connections','@ski-profile',{at:'@ski-profile'});
  });
  for(const [id,label,title,marker] of [
    ['gallery','Gallery','Landscapes','@cloud-place-0'],
    ['settings','Map settings','Map detail','Use feet']
  ]){
    flow('cloud-'+id,'open-cloudburst','Cloudburst','@cloud-drain',async c=>{
      const note=await waitForTerrain(c);
      await c.tap('!'+label,'Open '+label+'.');
      await c.capture('cloud-'+id,title,marker,{wait:900,note,check:async()=>{
        const front=await c.p.locator('.pg-sheet:visible').last().evaluate(sheet=>{
          const {left,top,width,height}=sheet.getBoundingClientRect();
          return sheet.contains(document.elementFromPoint(left+width/2,top+height/2));
        });
        assert(front,'Cloudburst sheet mounted behind the terrain viewer');
      }});
      if(id==='settings'){
        await c.see('#[role=switch][aria-label="Animate water"][aria-checked=false]');
        await c.tap('!Use feet','Turn on Use feet.');
        await c.capture('cloud-feet','Elevation in feet','#[role=switch][aria-label="Use feet"][aria-checked=true]',{note});
        await c.tap('!Use feet','Return to metres.');
      }else{
        const search='?Gallery, lat/lon or Cloudburst link';
        await c.fill(search,'Manoa','Search Gallery for Manoa.');
        await c.blur(search);
        await c.gone('@cloud-place-1');
        await c.capture('cloud-destination','Landscape search','Mānoa Valley',{note});
      }
      await c.key('Escape');
      await c.gone(marker);
      await c.see('@cloud-drain');
      assert(await c.loc('!'+label).isVisible(),'Escape closed Cloudburst');
    });
  }
}
