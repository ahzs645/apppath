import {captureChoice,captureOverlay} from './pgmaps-choices.js';
import assert from 'node:assert/strict';

export default function outdoors(flow){
  const group='Layers and planning';
  for(const [key,page,target] of [['data','data','@data-coverage'],['basemap','download','@basemap-area']]) {
    flow('area-'+key,page,'Saved items',target,async c=>{
      const kind=key==='data'?'Data coverage':'Basemap area';
      await c.tap(target,'Open '+kind+'.');
      await captureChoice(c,key+'-extent',kind+' choices');
      if(key==='data'){
        await c.tap('Named boundary','Choose Named boundary.');
        await c.see('@download-boundary');
        await c.tap('@download-boundary','Open Boundary type.');
        await captureChoice(c,'coverage-boundaries','Coverage by named region');
      }else{
        await c.tap('Corridor along a line','Choose Corridor along a line.');
        await c.capture('coverage-corridor','Basemap corridor','@draw-corridor',{at:'@corridor-width'});
        await c.tap('@corridor-width','Open Corridor width.');
        await captureChoice(c,'coverage-width','Corridor widths');
      }
    });
  }
  flow('regional-tools','layers',group,'@regional-options',async c=>{
    await c.tap('@regional-options','Choose Show BC layers.');
    c.startFrom('regional');
    c.step('Scroll to the bottom of the BC layer list.');
    await c.capture('regional-drawing','Outdoor drawing tools','Trace a route',{at:'Trace a route'});
    await c.tap('Measure an area','Choose Measure an area.');
    await c.capture('regional-area','Measure a region','@save-survey');
  });
  flow('imagery-feeds','layers',group,'@dated-imagery',async c=>{
    await c.tap('@dated-imagery','Enable Historical and daily imagery.');
    c.startFrom('imagery');
    await c.tap('@imagery-source','Open Imagery source.');
    await captureChoice(c,'imagery-feeds','Imagery sources');
  });
  flow('weather-fields','layers',group,'@forecast-toggle',async c=>{
    await c.tap('@forecast-toggle','Turn on Forecast layer.');
    c.startFrom('forecast');
    const note='The field list and attribution are local. The map, times and legend require an MSC GeoMet connection.';
    const restore=c.checkpoint();
    await c.tap('@forecast-layer','Open Forecast field.');
    await captureChoice(c,'forecast-fields','Forecast fields',{dismiss:true,note});
    restore();
    // Source attribution is a local view even when GeoMet is unavailable.
    await c.expand();
    await c.center('!Forecast source');
    await c.tap('!Forecast source','Open Forecast source below the layer legend.');
    await captureOverlay(c,'forecast-source','Forecast data and licence','MSC GeoMet (ECCC)','popover',note);
  });
  for(const key of ['blocks','road']){
    const blocks=key==='blocks';
    const kind=blocks?'corner':'peg';
    const section=blocks?'Blocks':'Road';
    flow('survey-'+key,'forestry',group,'@forestry-tool',async c=>{
      await c.tap(section,'Open '+section+'.');
      await c.see('@forestry-place',30000);
      c.startFrom(key);
      // Position the crosshair with real map gestures. No simulated location,
      // imported field pack, generated GPS track or published project data.
      const point=c.loc('@forestry-place');
      await c.tap(point,'Tap Add '+kind+'.');
      await c.see('Remove last '+kind);
      await c.capture('forestry-'+key,'First '+kind+' in '+section,'Remove last '+kind);
      for(const [x,y] of (blocks?[[96,242],[184,323]]:[[91,245]])){
        await c.center(point);
        const start=await point.innerText();
        const canvas=c.p.locator('.maplibregl-canvas').first();
        const receives=await canvas.evaluate(el=>{
          const target=document.elementFromPoint(184,242);
          return el===target || el.parentElement.contains(target);
        });
        assert(receives,'The crosshair area is covered by the sheet');
        await c.pan(184,242,x,y);
        await c.p.waitForFunction(old=>document.querySelector('[data-testid=forestry-place]')?.innerText!==old,start);
        await c.pause(620);
        await c.tap(point,'Pan the map '+(x===184?'down':'left')+' and add another '+kind+'.');
      }
      if(blocks){
        await c.capture('forestry-proposal','Proposed block','@forestry-finish-block',{at:'@forestry-finish-block'});
        await c.tap('@forestry-finish-block','Choose Finish block.');
        await c.capture('forestry-schedule','Harvest schedule','Compare schedules',{at:'Compare schedules'});
      }else{
        await c.capture('forestry-road-length','Fitted road alignment',/fitted length/,{at:/fitted length/});
        await c.tap('!Check type','Open Check type in Field checks.');
        await captureChoice(c,'forestry-check','Field check types');
      }
    });
  }
}
