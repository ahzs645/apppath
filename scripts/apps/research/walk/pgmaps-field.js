import {captureChoice,captureOverlay} from './pgmaps-choices.js';
import {walkTerrainPlan} from './pg-scene.js';
import assert from 'node:assert/strict';
const locals='Changes are local to this review session.';
const field='Field';
const notes='Field notes';
const layer='Layers and planning';
export default function fieldFlows(flow){
  flow('entry','record',field,'@field-title',async c=>{
    await c.tap('@point-location','Open the coordinates in Place.');
    await c.capture('coordinates','Point coordinates','@point-latitude',{at:'@point-latitude'});
    await c.tap('No form','Open the Field form picker.');
    await captureChoice(c,'forms-picker','Field form templates');
    await c.tap('Stream crossing · v1','Choose Stream crossing.');
    await c.fill('@answer-crossing','GC-4','Enter GC-4 as the Crossing ID.');
    await c.blur('@answer-crossing');
    await c.capture('crossing-form','Stream crossing form','@answer-width',{at:'@answer-width'});
    await c.tap('!Structure *','Open the Structure menu.');
    await captureChoice(c,'crossing-structure','Crossing structures');
  });
  // Inspect the live template list, including forms which share the same
  // record route. Stream crossing has a separate filled example in entry.
  flow('entry-templates','record',field,'@field-title',async c=>{
    const templates=[
      ['Forestry · v1','forestry','Forestry plot form','@answer-dbh','Condition'],
      ['Inspection · v1','inspection','Asset inspection form','@answer-next','Result *'],
      ['Site visit · v1','site','Site visit measurements','@answer-depth']
    ];
    for(const [name,key,title,marker,choices] of templates){
      const restore=c.checkpoint();
      await c.tap('!Field form','Open Field form.');
      const rows=c.p.locator('dialog[open] [role=menuitemradio]');
      await c.see(rows.first());
      const offered=(await rows.allInnerTexts()).map(text=>text.trim());
      assert.deepEqual(offered.sort(),['No form','Stream crossing · v1',...templates.map(t=>t[0])].sort(),
        'Review the updated list of built-in forms.');
      await c.tap(name,'Choose '+name+'.');
      await c.capture('form-'+key,title,marker,{at:marker});
      if(choices){
        await c.tap('!'+choices,'Open '+choices.replace(/ \*$/,'')+'.');
        await captureChoice(c,'form-'+key+'-options',key==='forestry'?'Tree conditions':'Inspection outcomes',{dismiss:true});
        await c.tap('!Field form','Open Field form again.');
        await c.tap('No form','Return to No form.');
        await c.gone(marker);
        restore();
      }
    }
    // The last template calculates the area from both entries. Never
    // submit the record or request a live GPS fix to fill its other fields.
    await c.fill('@answer-width','12.5','Set Width to 12.5 metres.');
    await c.blur('@answer-width');
    await c.fill('@answer-depth','3','Set Depth to 3 metres.');
    await c.blur('@answer-depth');
    await c.capture('form-site-area','Calculated cross-section','37.5',{at:'37.5',note:'The example uses temporary field values.'});
  });
  flow('field-library','record',field,'@field-title',async c=>{
    const title='Trail junction';
    await c.fill('@field-title',title,'Enter Trail junction as the point title.');
    await c.fill('@note','Meet near the fork.','Add a note.');
    await c.tap('@library-save-pin','Turn on Also save to library.');
    const toggle=c.loc('@library-save-pin');
    assert.equal(await toggle.getAttribute('aria-checked'),'true');
    await c.capture('pin-library','Save a point to the library',toggle,{at:toggle});
    await c.tap('Save','Save the point.');
    await c.gone('@field-title');
    await c.tap('@list','Choose Notes in Field.');
    await c.capture('field-populated','Notes with a saved place',title,{at:title,note:locals});
    await c.tap('@library-open','Choose Library.');
    await c.capture('library-with-pin','Library with a saved point','@library-item-0',{at:'@library-item-0',note:locals});
    await c.tap('@library-item-0','Tap Trail junction.');
    await c.capture('library-point','Edit a library point','@library-item-title',{note:locals,at:'@library-item-title'});
    await c.tap('@library-item-new-list','Create a list from this item.');
    await c.capture('library-list','Saved point in a list','@library-list-item-0',{note:locals});
    await c.tap('@library-list-item-0','Select the item in the list.');
    await c.capture('library-list-item','List order and actions','@library-list-open',{at:'@library-list-open',note:locals});
  });
  flow('field-folders','library',notes,'@library-new-folder',async c=>{
    await c.fill('@library-new-folder-name','Trail survey','Enter Trail survey as the new folder name.');
    await c.tap('@library-new-folder','Create the folder.');
    await c.tap('@library-folder','Open the Folder menu.');
    await c.see('Trail survey');
    await captureChoice(c,'field-folders','Library folders',{note:locals});
  });
  flow('field-list','library',notes,'@library-new-list',async c=>{
    await c.fill('@library-new-list-name','River route','Enter River route as the list name.');
    await c.tap('@library-new-list','Create a list.');
    await c.capture('field-new-list','Empty list editor','@library-list-name',{note:locals,at:'@library-list-name'});
  });
  flow('field-forms','observations',notes,'@field-library',async c=>{
    await c.tap('@field-library','Open Forms and links.');
    await c.capture('field-forms','Form templates and links','@create-form',{at:'@create-form'});
    await c.tap('@create-form','Choose New form.');
    await c.capture('field-designer','Form designer','Define a form',{at:'Edit as text'});
    await c.tap('Edit as text','Choose Edit as text.');
    await c.capture('field-form-text','Text form editor','Edit questions',{at:'Edit questions'});
  });
  flow('field-files','observations',notes,'@project-files',async c=>{
    await c.tap('@project-files','Open project files.');
    await c.capture('field-project','Field project files','@open-project',{at:'@open-project'});
    await c.tap('@project-maps','Expand project maps.');
    await c.capture('field-project-maps','Project basemap options','@add-project-pdf',{at:'@add-project-tiff'});
  });
  flow('field-team','observations',notes,'Team revisions',async c=>{
    await c.tap('Team revisions','Open Team revisions.');
    await c.capture('team-history','Team revisions','Open team history…',{at:'Open team history…',note:'Opening a team history file requires native storage.'});
  });
  flow('field-scene','observations',notes,'@sample-scene',async c=>{
    await c.tap('@sample-scene','Choose Try a 3D sample under Visual Quality.');
    const frame=c.p.frameLocator('iframe[data-widget=SceneDOM]');
    const terrain=frame.getByLabel('Terrain and polygon preview');
    await c.see(terrain,125000);
    await c.capture('field-terrain','3D sample terrain',terrain,{at:'#iframe[data-widget=SceneDOM]',wait:1600,scene:terrain});
    c.handoff('Tap the terrain preview directly.');
    const {x,y,width,height}=await terrain.boundingBox();
    await c.point(Math.floor(x+width/2),Math.floor(y+height/2));
    c.step('Tap the terrain in the middle of the preview.');
    await c.see(frame.getByLabel('Selected ground'));
    await c.capture('field-ground','Selected ground point',frame.getByText('Estimated ground',{exact:false}).first(),{wait:1000,scene:terrain});
    await walkTerrainPlan(c,frame);
    await c.tap('Close 3D preview','Close the preview.');
    await c.gone('#iframe[data-widget=SceneDOM]');
    await c.see('@sample-scene');
  });
  flow('track','measure',field,'@activity-picker',async c=>{
    c.step('Scroll down to Activity.');
    await c.capture('track-activity','Activity and GPS settings','@activity-picker',{at:'@activity-picker'});
    await c.tap('@activity-picker','Open the Activity menu.');
    await captureChoice(c,'track-kinds','Tracking activities');
  });
  flow('track-policy','measure',field,'@fix-policy-picker',async c=>{
    const picker='@fix-policy-picker',summary='@fix-policy-summary';
    async function check(label,accuracy,spacing){
      const explanation='Keeps fixes within '+accuracy+' m, at least '+spacing+' m apart';
      await c.see(c.p.getByTestId('fix-policy-summary').filter({hasText:explanation}));
      assert.equal((await c.loc(picker).innerText()).trim(),label);
    }
    c.step('Scroll down to GPS fixes.');
    await check('Standard',25,5);
    await c.capture('track-policy','GPS fix policy',summary,{at:summary});
    c.step('Continue to the background tracking controls.');
    await c.capture('track-background','Background recording','Background track',{
      at:'Background track',note:'The browser does not record a GPS track.',
      check:async()=>{
        assert.doesNotMatch(await c.body(),/Error:|Unavailable in AppPath|SQLite has not finished/);
        await c.see('Start background track…');
      },
    });
    for(const [label,accuracy,spacing,id] of [
      ['Precise',15,2,'precise'],['Battery saver',40,15,'battery'],['Standard',25,5],
    ]){
      await c.tap(picker,'Open GPS fixes.');
      await c.see(c.p.getByRole('menuitemradio',{name:label,exact:true}));
      await c.tap(label,'Choose '+label+'.');
      await c.gone('#dialog[open] [role=menuitemradio]');
      await check(label,accuracy,spacing);
      if(id)await c.capture('track-'+id,label+' GPS fixes',label,{at:summary,
        note:'The setting applies to a new recording. No location is requested.'});
    }
  });
  flow('field-menu','field',field,'@place-on-map',async c=>{
    await c.tap('!Measurements','Open the ruler menu.');
    await captureOverlay(c,'measure-menu','Measurement actions','Draw a line','actions');
  });
  flow('field-place','add',field,'@add-point',async c=>{
    await c.tap('@add-point','Choose Point.');
    await c.gone('@add-point');
    await c.capture('map-point','Place a point','Cancel');
  });
  for(const [kind,title,points] of [
    ['line','Line',[[108,302],[193,349],[259,328]]],
    ['polygon','Polygon',[[100,334],[171,285],[266,397],[138,434]]],
  ]){
    flow('shape-'+kind,'add',field,'@add-'+kind,async c=>{
      await c.tap('@add-'+kind,'Choose '+title+'.');
      await c.gone('@add-'+kind);
      await c.see('@save-survey');
      await c.pause(1050);
      for(const [x,y] of points){
        await c.point(x,y);
        await c.pause(380);
      }
      c.step('Tap '+points.length+' different points on the map.');
      await c.capture('draw-'+kind,'Draw a '+kind,new RegExp(points.length+' points'));
      if(kind==='polygon'){
        await c.tap('Edit','Choose Edit to select a corner.');
        await c.capture('polygon-vertex','Select a polygon corner','Cycle');
      }
      await c.tap('@save-survey','Tap Next.');
      await c.see('@field-title');
      await c.capture('describe-'+kind,title+' details',title);
    });
  }
  flow('preferences','settings','Settings','Maps layout',async c=>{
    await c.tap('List','Set Maps layout to List.');
    c.handoff('Switch the system appearance to Dark before continuing.');
    await c.p.emulateMedia({colorScheme:'dark'});
    c.step('Switch the system appearance to Dark.');
    await c.p.locator('html[data-appearance=dark]').waitFor({state:'attached'});
    await c.tap(c.p.getByText('Dark',{exact:true}).first(),'Choose Dark under App appearance.');
    await c.capture('dark-mode','Dark appearance','Dark',{note:locals,wait:600});
    await c.tap('@current-maps','Return to the Maps tab.');
    await c.capture('maps-list','List layout in dark mode','@mode-food');
  });
  flow('trip-stages','trip',layer,'@trip-stage',async c=>{
    await c.tap('@trip-stage','Open Planning step.');
    await captureChoice(c,'trip-stage','Planning steps');
  });
  flow('trip-files','trip',layer,'Trip files',async c=>{
    c.step('Scroll down to Trip files.');
    await c.capture('trip-files','Trip files','Import plan or GeoJSON',{at:'Import plan or GeoJSON'});
  });
  flow('trip-activity','trip',layer,'!Activity',async c=>{
    await c.tap('!Activity','Open the Activity picker.');
    await captureChoice(c,'trip-activity','Trip activities');
  });
}
