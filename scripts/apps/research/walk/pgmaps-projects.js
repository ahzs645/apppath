import {captureChoice,captureOverlay} from './pgmaps-choices.js';
import assert from 'node:assert/strict';

export default function projects(flow){
  // The project reader, map-only mode, and full screen viewers have
  // different controls even when they share the same route.
  flow('chapter-list','project-example-prague','Stories','@story-tab-1',async c=>{
    // Prague is already an article, so the menu intentionally omits the
    // switch to continuous reading. Exercise one of its seven chapters.
    await c.tap('@story-chapters','Open the title menu.');
    const next='2 · Urban patterns of Prague';
    const menu=await captureOverlay(c,'chapter-list','Prague chapter menu',next,'actions');
    assert.equal(menu.items.filter(title=>/^\d+ · /.test(title)).length,7);
    await c.tap(next,'Choose the second chapter.');
    await c.gone('#dialog[open] .ap-action-list');
    await c.see('#[data-testid=story-tab-1]:is([aria-selected=true],[aria-pressed=true])');
    await c.see(/But even urban patterns do not exist in/);
  });
  flow('chapter-continuous','project-example-comparison','Stories','@story-legend',async c=>{
    await c.tap('@story-chapters','Open the title menu.');
    await captureOverlay(c,'chapter-layout','Boundary comparison reading options','Continuous reading','actions');
    await c.tap('Continuous reading','Choose Continuous reading.');
    await c.gone('Continuous reading');
    await c.see('@story-tab-0');
    await c.see('@story-article');
    await c.capture('chapter-read','Continuous reading','@story-chapter-1',{wait:740});
    await c.tap('@story-chapters','Open the title menu again.');
    await c.tap('Original layout','Return to Original layout.');
    await c.gone('#dialog[open] .ap-action-list');
    await c.see('@story-legend');
  });
  flow('chapter-image','project-example-prague','Stories','@story-tab-1',async c=>{
    await c.tap('@story-tab-1','Choose Urban patterns of Prague.');
    await c.see(/But even urban patterns do not exist in/);
    const figure=c.p.locator('[data-testid="story-chapter-1"] [aria-label^="Expand image · "]').first();
    await c.see(figure);
    c.step('Scroll to the first illustration in the chapter.');
    await c.capture('chapter-figure','Prague chapter illustration',figure,{at:figure,wait:600,check:async()=>{
      assert(await figure.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      }),'The illustration is obscured');
    }});
    await c.tap(figure,'Tap Expand image.');
    await c.see('Image');
    const modal='[role=dialog][aria-modal=true]';
    await c.p.waitForFunction(selector=>{
      const host=document.querySelector(selector);
      const image=host?.querySelector('img');
      const frame=host?.querySelector('iframe[data-widget=StoryDOM]');
      return image?.complete&&image.naturalWidth>0||frame?.contentDocument?.querySelector('svg')!=null;
    },modal,{timeout:50000});
    await c.capture('chapter-expanded','Full-screen chapter illustration','Image',{wait:620,check:async()=>{
      assert(await c.loc('#'+modal).evaluate(el=>el.contains(document.elementFromPoint(innerWidth/2,innerHeight/2))));
    }});
    await c.key('Escape');
    await c.gone('Image');
    await c.see(figure);
  });
  flow('chapter-tools','project-example-comparison','Stories','@story-legend',async c=>{
    await c.tap('@story-legend','Open Legend on the map.');
    await c.capture('chapter-legend','Boundary legend','#[data-testid="story-legend"][aria-expanded="true"]');
    await c.tap('@story-legend','Close the legend.');
    await c.tap('@story-tools','Tap Map tools beside the title.');
    await c.capture('chapter-tools','Chapter map tools','Map tools');
    await c.expand();
    c.step('Scroll to the layer controls.');
    await c.capture('chapter-layers','Layer controls in a story','@chapter-layer-0',{at:'@chapter-layer-0'});
    await c.tap('@project-text','Choose Read project text.');
    await c.capture('chapter-narrative','Project text and chapter choices','Hide project text',{at:'Hide project text'});
    await c.tap('@boundary-level','Open the choices under Reference boundaries.');
    await captureChoice(c,'chapter-boundaries','Story reference boundaries');
  });
  flow('chapter-compare','project-example-prague','Stories','@story-tab-3',async c=>{
    await c.tap('@story-tab-3','Select the fourth chapter.');
    c.startFrom('project-example-prague&chapter=4');
    await c.tap('@story-mode','Choose Full map.');
    await c.see('!Story');
    const divider=c.loc('@comparison-divider');
    await c.see(divider,34000);
    const before=await divider.getAttribute('aria-valuenow');
    await c.press(divider,'ArrowLeft');
    c.step('Move the comparison handle to the left.');
    await c.capture('chapter-compare','Full-screen comparison',divider,{check:async()=>{
      assert(before!==null && Number(await divider.getAttribute('aria-valuenow'))<Number(before));
    }});
    await c.press(divider,'ArrowRight');
    await c.pause();
    assert.equal(await divider.getAttribute('aria-valuenow'),before);
    await c.tap('#[aria-haspopup=dialog][aria-label="Map information"]','Open Map information above the comparison.');
    await captureOverlay(c,'chapter-sources','Comparison map sources','#dialog[open] .ap-popover-content');
    await c.key('Escape');
    await c.gone('#dialog[open] .ap-popover');
  });
  flow('flight','project-flight-paths','Stories','Flat map',async c=>{
    const restore=c.checkpoint();
    await c.tap('!Departure airport','Open Departure airport below the globe.');
    await captureChoice(c,'flight-departure','Departure airports',{dismiss:true});
    restore();
    await c.tap('!Destination','Open Destination below the globe.');
    const choice='To · Dubai (DXB)';
    await captureChoice(c,'flight-options','Airport picker');
    await c.tap(choice,'Select Dubai (DXB).');
    await c.capture('flight-route','One flight on the globe',/ → .+ km$/,{wait:700});
    await c.center('!Route animation');
    c.step('Scroll to Appearance.');
    await c.capture('flight-theme','Flight appearance','!Route animation');
    await c.tap('!Labels','Open the Labels menu.');
    await captureChoice(c,'flight-labels','Label options');
  });
  flow('flight-display','project-flight-paths','Stories','Flat map',async c=>{
    await c.tap('Flat map','Choose Flat map under Projection.');
    await c.see(/Drag to pan\./);
    await c.capture('flight-flat','Flight paths on a flat map','#[aria-label="Projection"] button:nth-of-type(2)[aria-pressed=true]',{wait:800});
    await c.tap('Display settings','Scroll down and open Display settings.');
    await c.capture('flight-display','Route and land colours','!Route colour',{at:'!Land colour'});
    for(const [label,id,title] of [
      ['Route colour','route','Route colours'],['Land colour','land','Land colours'],['Route animation','animation','Route animations']
    ]){
      const restore=c.checkpoint();
      await c.tap('!'+label,'Open '+label+'.');
      await captureChoice(c,'flight-'+id+'-options',title,{dismiss:true});
      // The globe lives in a React Native Web Modal that listens on keyup.
      // Escape in a nested menu should close just that menu.
      await c.pause();
      assert(await c.loc('!'+label).isVisible(),'Escape dismissed the globe with '+label);
      assert(await c.loc('!'+label).evaluate(el=>document.activeElement===el),'Lost '+label+' focus');
      restore();
    }
    // The next, independent Escape still needs to reach the Modal.
    await c.press('!Route animation','Escape');
    await c.gone('!Route animation',15000);
    await c.see('Explore 3D globe',15000);
  });
  flow('hubs','project-iea-data-centres','Research','413 hub records · 62 markets',async c=>{
    const field='#input[placeholder*="Search hubs"]';
    await c.fill(field,'US','Search hubs for US.');
    await c.blur(field);
    await c.capture('hubs-us','US data centre records','143 hub records · 1 market');
    await c.fill(field,'','Clear the search.');
    await c.blur(field);
    await c.see('413 hub records · 62 markets');
    await c.tap('All hub status','Open All hub status.');
    await c.capture('hubs-status','Hub categories','@category-greater2026');
    const label=await c.loc('@category-greater2026').getAttribute('aria-label');
    await c.tap('@category-greater2026','Choose '+(label || 'the 2026 category')+'.');
    await c.capture('hubs-selected','2026 hub category','109 hub records · 34 markets');
    await c.tap('Clear categories','Clear categories.');
    await c.see('413 hub records · 62 markets');
  });
  flow('ecolens','project-ecolens','Research','All regions',async c=>{
    await c.expand();
    await c.tap('All regions','Tap All regions.');
    const category=c.p.locator('[data-testid^="category-"]').first();
    await c.capture('ecolens-filter','Climate story regions',category);
    const label=await category.getAttribute('aria-label');
    await c.tap(category,'Select '+(label||'the first region')+'.');
    await c.capture('ecolens-selected','Regional stories','Clear categories');
  });
  modelTools(flow);
  researchTools(flow);
}

function modelTools(flow){
  flow('model-offline','project-heat-shade-priority','Index Lab','@edit-model',async c=>{
    await c.expand();
    c.step('Scroll down to the offline options.');
    await c.capture('project-offline','Project download choices','@keep-projects',{at:'@keep-project-map'});
    // The prepare() actions open the configuration sheet. Never tap
    // Download, which is a separate action inside the configuration.
    await c.tap('@keep-project-map','Tap Save this map and guide offline to see the preview.');
    await c.capture('project-map-preview','Map and guide preview','@area-name',{note:'Preview only. No download starts.'});
    await c.tap('!Close','Close the preview.');
    await c.gone('@area-name');
    await c.tap('@keep-projects','Open the project guide preview.');
    await c.capture('project-guide-preview','Guide preview','@area-name',{note:'Preview only. No download starts.'});
  });
  flow('model-strip','project-heat-shade-priority','Index Lab','@edit-model',async c=>{
    await c.press('#.pg-handle','Home');
    c.step('Pull the sheet down to the compact project bar.');
    await c.capture('model-strip','Map with compact project bar','@expand-project');
    await c.tap('@expand-project','Tap the compact bar to reopen the project.');
    await c.see('@edit-model');
    await c.expand();
    await c.capture('model-overview','Full project overview','@edit-model',{wait:680});
  });
  function lab(id,run,slug='heat-shade-priority'){
    flow('model-'+id,'project-'+slug,'Index Lab','@edit-model',async c=>{
      await c.tap('@edit-model','Tap Edit model.');
      await c.see('Close editor');
      await run(c);
    });
  }
  lab('controls',async c=>{
    await c.capture('model-editor','Heat relief model','@model-factor');
    await c.tap('@coverage-filter','Include areas below the coverage threshold.');
    await c.capture('model-coverage','Coverage filter enabled','#[data-testid="coverage-filter"][aria-checked="true"]');
    await c.tap('@model-boundary','Open Boundary system.');
    await c.capture('model-boundary','Available boundary systems','Close boundary systems',{at:'@model-boundary'});
    await c.tap('@model-boundary','Close the boundary list.');
    await c.tap('@model-study','Open Study area.');
    await c.capture('model-study','Study area selection','@study-area-0',{at:'?Find by name or code'});
  });
  lab('extent',async c=>{
    const scope=async()=>c.loc('@model-study').innerText();
    const old=await scope();
    assert.match(old,/All\s+\d/);
    await c.tap('@model-study','Open Study area.');
    await c.see('@study-in-view');
    const selected=()=>c.p.locator('[data-testid^="study-area-"][aria-checked=true]').count();
    assert.equal(await selected(),0);
    const camera=await c.p.evaluate(()=>window.previewCamera());
    assert(camera?.bounds?.length===2);
    await c.tap('@study-in-view','Choose Select areas in map view.');
    await c.p.waitForFunction(()=>/Apply selection\s*·\s*[1-9]/.test(document.body.innerText));
    const count=Number((await c.loc('@apply-study').innerText()).replace(/[^0-9]/g,''));
    assert(count>=await selected()&&count<=Number(old.match(/[\d,]+(?=\D*$)/)[0].replaceAll(',','')));
    console.log('Study selection',count,'areas at',JSON.stringify(camera.bounds));
    await c.capture('model-in-view','Study areas inside the map','@apply-study',{at:'@apply-study'});
    await c.tap('Show more areas','Choose Show more areas.');
    await c.see('@study-area-17');
    await c.capture('model-more-areas','Additional study areas','@study-area-17',{at:'@study-area-13'});
    await c.tap('Cancel selection','Cancel the selection.');
    await c.gone('@apply-study');
    assert.equal(await scope(),old);
    await c.tap('@model-study','Reopen Study area.');
    await c.see('@apply-study');
    assert.equal(await selected(),0);
    assert.match(await c.loc('@apply-study').innerText(),/·\s*0\b/);
  });
  lab('factors',async c=>{
    await c.center('@model-factor');
    c.step('Scroll to Factor.');
    await c.capture('model-weights','Factor weights','@factor-weight');
    await c.tap('@model-factor','Open the factor list.');
    await captureChoice(c,'model-factors','Model factors');
  });
  lab('recipe',async c=>{
    await c.tap('@switch-formula','Turn on Use weighted sum.');
    await c.tap('@model-recipe','Choose Create a metric.');
    await c.capture('model-recipe','Metric recipe','Close recipe editor',{at:'@model-recipe'});
    await c.tap('@recipe-source','Open the metric source choices.');
    await captureChoice(c,'model-source','Metric sources');
  });
  lab('sensitivity',async c=>{
    await c.tap('@model-sensitivity','Scroll down to Test sensitivity and tap it.');
    await c.see('Run again',46000);
    await c.capture('model-sensitivity','Sensitivity analysis',/First place held in/,{at:/First place held in/});
  });
  lab('climate',async c=>{
    await c.capture('model-climate','Climate health formula','@switch-formula',{at:'@switch-formula'});
    await c.tap('@switch-formula','Turn on Use weighted sum.');
    await c.capture('model-formula','Alternate formula','@model-factor',{at:'@model-factor'});
  },'score-example-climate-heat-pg');
}

function researchTools(flow){
  function research(key,project,marker,run) {
    flow('research-'+key,'project-'+project,'Research',marker,run);
  }
  research('atlas','prince-george-census','Datasets',async c=>{
    await c.tap('Datasets','Choose Datasets above the four maps.');
    await c.capture('atlas-datasets','Census datasets','Select up to 16 datasets');
    await c.tap('Cancel','Tap Cancel.');
    await c.gone('Select up to 16 datasets');
    await c.tap('Table','Choose Table.');
    await c.capture('atlas-grid','Census area table','@table-row-0');
    const row=(await c.loc('@table-row-0').innerText()).trim();
    await c.tap('@table-row-0','Tap the first row to pin it on all four maps.');
    await c.gone('@table-row-0');
    await c.capture('atlas-pin','Pinned census area','Datasets',{check:async()=>{
      assert((await c.body()).includes(row.replace(/^DA /,'')));
    }});
    // LinkedAtlas hides the decorative arrow caption from accessibility.
    // Record the actual named button, including the selected area's value.
    const expand=c.p.getByRole('button',{name:/^Expand Household income, /});
    const collapse=c.p.getByRole('button',{name:/^Collapse Household income, /});
    await c.tap(expand,'Tap Household income to enlarge that map.');
    await c.capture('atlas-income','Single indicator map',collapse);
    await c.tap('+','Zoom in once.');
    await c.capture('atlas-zoom','Zoomed census area',collapse);
  });
  research('timeline','nechako-watershed-research-portal','Show timeline',async c=>{
    await c.tap('Show timeline','Open Show timeline.');
    await c.capture('publications-over-time','Research timeline','Hide timeline',{at:'Hide timeline'});
    await c.tap('!Playback speed','Open Playback speed.');
    await captureChoice(c,'publications-speed','Timeline speed',{dismiss:true});
    await c.tap('Hide timeline','Close the timeline.');
    await c.expand();
    await c.tap('All resource types','Open All resource types.');
    await c.capture('publications-types','Research resource types',c.p.locator('[data-testid^="category-"]').first());
  });
  research('locations','nechako-watershed-research-portal','Show timeline',async c=>{
    await c.expand();
    const first=c.p.locator('[data-testid^=location-][aria-label^="Focus "]').first();
    await c.see(first);
    c.step('Scroll to the ranked research locations.');
    await c.capture('research-locations','Research locations',first,{at:first});
    await c.tap(first,'Focus the first listed location.');
    const info='#[aria-haspopup=dialog][aria-label^="Publication types in "]';
    await c.see(info);
    await c.capture('research-selected','Publications at one location',info,{at:info});
    await c.tap(info,'Open Publication types beside the selected location.');
    await captureOverlay(c,'publication-types','Breakdown by publication type','#dialog[open] .ap-popover-content');
    await c.key('Escape');
    await c.gone('#dialog[open] .ap-popover');
  });
  research('facility','msp','All fiscal years',async c=>{
    await c.expand();
    await c.tap('All fiscal years','Choose All fiscal years.');
    const periods=c.p.getByText(/^20\d\d\/20\d\d$/);
    await c.capture('facility-years','Fiscal years',periods.first());
    const period=await periods.first().innerText();
    await c.tap(periods.first(),'Select '+period+'.');
    await c.fill('?Facility, city, address','Prince George','Search facilities for Prince George.');
    await c.blur('?Facility, city, address');
    await c.capture('facility-list','Facilities by fiscal year',/MSP facilit(y|ies)/,{wait:1000});
  });
  research('specialists','wait-times','ER wait times',async c=>{
    await c.expand();
    await c.center('!Map view');
    await c.tap('!Map view','Open Map view beside ER wait times.');
    await captureChoice(c,'wait-views','Hospital and specialist maps');
    await c.tap('Surgery specialists','Choose Surgery specialists.');
    await c.see(/B.C. surgery wait snapshot/,150000);
    const search='?Facility, specialist or procedure';
    await c.capture('specialist-report','Specialist wait times',search,{at:search,note:'These published figures are a historical snapshot.'});
  });
  research('score','climate-vulnerability','Show score',async c=>{
    await c.tap('Show score','Open Input variable under Explore.');
    await captureChoice(c,'climate-inputs','Vulnerability inputs',{dismiss:true});
    await c.fill('?Postal area or name','V0A','Search postal areas for V0A.');
    await c.blur('?Postal area or name');
    await c.capture('climate-postal','One postal area','V0A · Invermere',{wait:1100});
  });
  research('area-table','bcts-operating-areas-lidar','@area-table',async c=>{
    await c.expand();
    c.step('Scroll to Table and exports in the operating area controls.');
    await c.capture('area-tools','Operating area tools','@area-table',{at:'@area-table'});
    await c.tap('@area-table','Open Table and exports.');
    await c.see('?Search table');
    await c.capture('area-table','Operating area table','@table-row-0',{check:async()=>{
      assert(await c.loc('@table-row-0').evaluate(el=>{
        const r=el.getBoundingClientRect();
        return !!el.closest('[role=dialog][aria-modal=true]')&&
          el.contains(document.elementFromPoint(Math.min(innerWidth-20,r.left+r.width/2),r.top+r.height/2));
      }),'The full-screen table is obscured');
    }});
    await c.tap('!Table options','Open Table options.');
    await captureOverlay(c,'area-table-menu','Operating area table options','Share CSV','actions');
    await c.key('Escape');
    await c.gone('#dialog[open] .ap-action-list');
    await c.see('@table-row-0');
    await c.key('Escape');
    await c.gone('@table-row-0');
    await c.see('@area-table');
  });
  research('lidar','bcts-operating-areas-lidar','All business areas',async c=>{
    await c.expand();
    await c.tap('!Map view','Open the Map view picker.');
    await captureChoice(c,'lidar-views','LiDAR measures',{dismiss:true});
    await c.tap('All field teams','Tap All field teams.');
    await captureChoice(c,'lidar-teams','LiDAR field teams');
  });
  research('project','transit-equity-project','Transit gap score',async c=>{
    await c.expand();
    await c.tap('@project-resources','Scroll down to Project notes and sources and open it.');
    await c.capture('transit-resources','Project notes and sources','Hide project notes and sources',{at:'@project-resources'});
    await c.tap('@project-text','Open the project guide.');
    await c.capture('transit-guide','Transit equity guide','Hide project text',{at:'Hide project text'});
  });
}
