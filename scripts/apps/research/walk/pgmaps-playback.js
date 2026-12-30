// Build a static list of actions that the local gallery may choose to offer.
// No evaluated input, URLs, or executable script from a link are accepted.
import assert from 'node:assert/strict';

export function selectorKey(value) {
  return typeof value==='string'?value.replace(/:visible\b/g,''):undefined;
}
export async function selectorFor(value,node){
  const direct=selectorKey(value);
  if(direct)return direct;
  // Resolve locator and pattern queries while the matched element exists.
  // Preserve the precise label instead of exporting a regular expression.
  return node.evaluate(el=>{
    const id=el.getAttribute('data-testid');
    if(id)return '@'+id;
    const label=el.getAttribute('aria-label');
    if(label)return '!'+label;
    const hint=el.getAttribute('placeholder');
    if(hint)return '?'+hint;
    const text=el.innerText?.trim().replace(/\s+/g,' ');
    if(text && text.length<180 && !/^[!@?#]/.test(text))return text;
  });
}
const tap=target=>({action:'tap',target});
const fill=(target,value)=>({action:'fill',target,value});
const center=target=>({action:'center',target});
const picker=label=>'#dialog[open] [role=menu][aria-label='+JSON.stringify(label)+'] [role=menuitemradio][aria-checked=true]';
const point=(x,y)=>({action:'point',x,y});
const expand={action:'expand'};
const food='#[aria-label^="Food Safety. "]:not([aria-label*="loading" i])';
const local='This path creates a temporary saved item. Review the steps manually.';
const dynamic='This path depends on a dynamic display or device gesture. Review the steps manually.';

// The first capture pass predates recording of resolved selectors. Keep a
// small, explicit description of the actions taken in that pass so it can
// be reviewed without rewriting the captures. Newer recordings take precedence.
const initial=new Map();
function path(...legs){
  let actions=[];
  for(const [key,marker,additional,manual] of legs){
    actions=actions.concat(additional);
    initial.set('extra-'+key,{actions,marker,...(manual?{manual}:{})});
  }
}
path(
  ['key-explorer','Additional online layers',[tap('@open-legend'),expand,center('Additional online layers')]],
  ['key-dates','?From · YYYY-MM-DD',[tap('Filter by date'),center('?From · YYYY-MM-DD')]],
  ['key-density-map','@open-legend',[tap('@explorer-heatmap'),tap('!Close')]],
);
path(
  ['key-food','@food-month',[tap('@open-legend'),expand,center('@food-month')]],
  ['key-food-changes',picker('Filter by rating change'),[tap('@food-changes')]],
);
path(
  ['expanded-search','@search-layer-Parks',[expand]],
  ['layer-search','@clear-search-layer',[tap('@search-layer-Parks')]],
  ['search-detail','@open-parks',[fill('?Search places and layers','Cottonwood'),tap('@match-place-0')]],
  ['feature-note','@field-title',[tap('@site-note')]],
);
path(
  ['result-order',picker('Sort results'),[expand,tap('@sort-results')]],
  ['result-distance','@result-0',[tap('Nearest to map centre'),center('@result-0')]],
);
path(
  ['table-layers','@all-sources',[tap('@table-source')]],
  ['table-parks','@table-source',[tap('@source-layer-Parks'),tap('Done')]],
  ['table-sorted','@table-row-0',[tap('!Sort by Name')]],
  ['table-detail','@save-map',[tap('@table-row-0')]],
);
path(
  ['food-places','#[aria-label="Food spinner view"] button:nth-of-type(2)[aria-pressed=true]',[tap(food),tap('@open-food-spinner'),tap('Places')]],
  ['food-options','#[aria-label="Food spinner view"] button:nth-of-type(3)[aria-pressed=true]',[tap('Options')]],
  ['tool-food-spinner','!Spin wheel',[tap('Wheel')]],
);
path(
  ['coordinates','@point-latitude',[tap('@point-location'),center('@point-latitude')]],
  ['forms-picker',picker('Field form'),[tap('No form')]],
  ['crossing-form','@answer-width',[tap('Stream crossing · v1'),fill('@answer-crossing','GC-4'),{action:'blur',target:'@answer-crossing'},center('@answer-width')]],
  ['crossing-structure',picker('Structure *'),[tap('!Structure *')]],
);
path(['pin-library','@library-save-pin',[fill('@field-title','Trail junction'),fill('@note','Meet near the fork.'),tap('@library-save-pin'),center('@library-save-pin')]]);
path(
  ['field-forms','@create-form',[tap('@field-library'),center('@create-form')]],
  ['field-designer','Define a form',[tap('@create-form'),center('Edit as text')]],
  ['field-form-text','Edit questions',[tap('Edit as text'),center('Edit questions')]],
);
path(
  ['field-project','@open-project',[tap('@project-files'),center('@open-project')]],
  ['field-project-maps','@add-project-pdf',[tap('@project-maps'),center('@add-project-tiff')]],
);
path(['team-history','Open team history…',[tap('Team revisions'),center('Open team history…')]]);
path(['map-point','Cancel',[tap('@add-point')]]);
path(
  ['draw-line','@save-survey',[tap('@add-line'),point(108,302),point(193,349),point(259,328)]],
  ['describe-line','Line',[tap('@save-survey')]],
);
path(
  ['draw-polygon','@save-survey',[tap('@add-polygon'),point(100,334),point(171,285),point(266,397),point(138,434)]],
  ['polygon-vertex','Cycle',[tap('Edit')]],
  ['describe-polygon','Polygon',[tap('@save-survey')]],
);
path(
  ['chapter-legend','#[data-testid="story-legend"][aria-expanded="true"]',[tap('@story-legend')]],
  ['chapter-tools','Map tools',[tap('@story-legend'),tap('@story-tools')]],
  ['chapter-layers','#[data-testid^="chapter-layer-"]',[expand,center('#[data-testid^="chapter-layer-"]')]],
);
path(
  ['flight-options',picker('Destination'),[tap('!Destination')]],
);
path(
  ['model-editor','@model-factor',[tap('@edit-model')]],
  ['model-coverage','#[data-testid="coverage-filter"][aria-checked="true"]',[tap('@coverage-filter')]],
  ['model-boundary','Close boundary systems',[tap('@model-boundary'),center('@model-boundary')]],
  ['model-study','@study-area-0',[tap('@model-boundary'),tap('@model-study'),center('?Find by name or code')]],
);
path(
  ['campus-floors','@indoor-floor-campus',[tap('@indoor-floor')]],
  ['campus-outdoors','Campus',[tap('@indoor-floor-campus')]],
);
path(['campus-results','Rooms and paths',[fill('?Room, office, person or locker','library')]]);
path(['ski-key','@ski-legend',[tap('@ski-legend')]]);

export function playbackFor(walks,flowList){
  const result={};
  for(const key of flowList.keys()){
    for(const capture of walks[key]?.captures || []){
      const {id,url}=capture.screen;
      let entry=capture.playback || initial.get(id) || {actions:[],manual:dynamic};
      // Save/edit flows are valid coverage, but use them only in the
      // disposable browser context. Keep them out of shortcut playback.
      if(['field-folders','field-list','saved-list'].includes(key) || (key==='field-library'&&id!=='extra-pin-library'))
        entry={actions:[],manual:local};
      if(!entry.marker || !entry.actions.length || entry.manual){
        entry={actions:[],manual:entry.manual||dynamic};
      }else{
        // The phone mounts Explorer before replacing it with the requested
        // map. Match the same heading used by the walk before opening its
        // shared legend button. Otherwise a slow start opens Explorer's key.
        const ready=selectorKey(flowList.get(key).marker);
        const first=entry.actions[0];
        if((first?.target==='@open-legend'||first?.action==='point') && ready?.startsWith('#[aria-label^=')){
          entry={...entry,actions:[center(ready),...entry.actions]};
        }
        if(first?.target==='@story-chapters'&&ready?.startsWith('@story-')){
          entry={...entry,actions:[center(ready),...entry.actions]};
        }
        if(first?.action==='pan')entry={...entry,actions:[center('@map-scale'),...entry.actions]};
        // The original comparison already shows its first chapter.
        // Continuous reading exposes the second chapter below the first.
        if(id==='extra-chapter-read'&&entry.marker==='@story-article'&&
          capture.controls?.includes('story-chapter-1')){
          entry={...entry,marker:'@story-chapter-1'};
        }
        // Measure is available both before selecting a second area and
        // inside the open variable browser. The latter also has a search
        // field verified earlier in the same path.
        if(id==='extra-choices-census-variables-measure'&&entry.marker.startsWith('#dialog')&&
          entry.actions.some(a=>a.target==='?Search by name or vector ID')){
          entry={...entry,marker:'#body:has([placeholder="Search by name or vector ID"]) '+entry.marker.slice(1)};
        }
        // The terrain's accessible label is inside an iframe. Only the
        // original walk reads through that frame. The launcher can verify
        // the mounted widget in the top-level DOM.
        if(id==='extra-field-terrain')entry={...entry,marker:'#iframe[data-widget=SceneDOM]'};
      }
      for(const a of entry.actions){
        assert(['tap','fill','center','expand','point','pan','press','wait','blur'].includes(a.action),id);
        if(['tap','fill','center','press','blur'].includes(a.action))assert(a.target,id+' has no target');
        if(['point','pan'].includes(a.action))assert(a.x>=0&&a.x<402&&a.y>=0&&a.y<874,id);
        if(a.action==='tap')assert(!/^(?:[!@]?(?:delete|remove|share|publish|send|download|export|save)\b|@library-(?:new|item-new|list-new))/i.test(a.target) || ['@save-survey','@download-boundary'].includes(a.target),id+' requires review');
      }
      result[id]={url,...entry};
    }
  }
  return result;
}
