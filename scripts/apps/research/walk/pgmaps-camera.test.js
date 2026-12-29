import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {compileFunction} from 'node:vm';
import {fileURLToPath} from 'node:url';
import {buildSync} from 'esbuild';
import {applyGestures,cameraOptions,initialCamera} from '../../pgmaps/camera.js';

// Run the actual MapLibre Mercator camera and the RN bounds adapter without
// a GPU or network. Only zero-duration moves are needed for this check.
const root=new URL('../../',import.meta.url);
const build=buildSync({
  stdin:{resolveDir:fileURLToPath(root),contents:`
    export {fitCameraBounds} from './maps.jsx';
    export {Camera} from './node_modules/maplibre-gl/src/ui/camera.ts';
    export {MercatorTransform} from './node_modules/maplibre-gl/src/geo/projection/mercator_transform.ts';
    export {MercatorCameraHelper} from './node_modules/maplibre-gl/src/geo/projection/mercator_camera_helper.ts';
    export {LngLat} from './node_modules/maplibre-gl/src/geo/lng_lat.ts';
  `},
  bundle:true,write:false,platform:'node',format:'cjs',external:['react','react-native-web','pmtiles','react-dom'],define:{PEACH:'false'}
});
const adapter={exports:{}};
compileFunction(build.outputFiles[0].text,['exports','module','require','window','matchMedia'])(
  adapter.exports,adapter,createRequire(root),{},()=>({matches:false})
);
const {fitCameraBounds,Camera,MercatorTransform,MercatorCameraHelper,LngLat}=adapter.exports;

function camera(width=402,height=874){
  const transform=new MercatorTransform();
  transform.setMaxZoom(22);
  transform.resize(width,height);
  return new Camera(transform,new MercatorCameraHelper(),{});
}

const campus=[-122.8163,53.88855,-122.8111,53.8949];
const floor=Object.freeze({top:207,bottom:226,left:26,right:26});
const point=(map,x,y)=>map.transform.locationToScreenPoint(new LngLat(x,y));
const close=(actual,expected)=>assert(Math.abs(actual-expected)<.01,actual+' ≠ '+expected);

test('campus bounds after a padded floor ease use all 441 available pixels',()=>{
  const map=camera();
  map.easeTo({zoom:15.54,center:[-122.8137,53.8917],pitch:42,padding:floor,duration:0});
  const options=Object.freeze({padding:floor,duration:0,pitch:0});
  const before=map.cameraForBounds(campus,options).zoom;
  let moves=0;
  map.on('movestart',()=>moves++);
  fitCameraBounds(map,campus,options);
  const [w,s,e,n]=campus;
  close(point(map,w,n).y,floor.top);
  close(point(map,e,s).y,874-floor.bottom);
  close(map.getPitch(),0);
  assert(map.getZoom()>14.5&&map.getZoom()<15.1);
  assert(map.getZoom()-before>5);
  assert.deepEqual(map.getPadding(),floor);
  assert.equal(moves,1);
});

test('additional padding is applied once on each side without accumulating',()=>{
  const map=camera();
  map.jumpTo({zoom:12,center:[-122.8,53.89],padding:{top:65,bottom:40,left:10,right:30}});
  const requested={top:100,bottom:135,left:60,right:46};
  const corners=[[campus[0],campus[1]],[campus[2],campus[3]]];
  for(let i=0;i<2;i++){
    fitCameraBounds(map,corners,{padding:requested,duration:0});
    const nw=point(map,campus[0],campus[3]),se=point(map,campus[2],campus[1]);
    // The width limits this fit. Spare vertical room should be split
    // evenly between the requested top and bottom insets.
    close(nw.x,requested.left);
    close(se.x,402-requested.right);
    assert(nw.y>=requested.top&&se.y<=874-requested.bottom);
    close(nw.y+se.y,874+requested.top-requested.bottom);
  }
});

test('rotating a padded floor to landscape can fit the campus in a single move',()=>{
  for(const linear of [false,true]){
    const map=camera();
    map.jumpTo({zoom:15.54,center:[-122.8137,53.8917],pitch:42,padding:floor});
    map.transform.resize(874,402);
    const padding=Object.freeze({top:80,bottom:90,left:30,right:30});
    const options=Object.freeze({padding,linear,duration:0,pitch:0});
    let starts=0,ends=0;
    map.on('movestart',()=>starts++);
    map.on('moveend',()=>ends++);
    fitCameraBounds(map,campus,options);
    assert.equal(starts,1);
    assert.equal(ends,1);
    assert.deepEqual(map.getPadding(),{...floor,top:80,bottom:90});
    assert.equal(map.getPitch(),0);
    const [w,s,e,n]=campus;
    close(point(map,w,n).y,80);
    close(point(map,e,s).y,312);
    const zoom=map.getZoom();
    fitCameraBounds(map,campus,options);
    close(map.getZoom(),zoom);
    close(point(map,w,n).y,80);
    close(point(map,e,s).y,312);
  }
});

test('an old side panel and a new right inset cannot consume the portrait width',()=>{
  const map=camera(874,402);
  map.jumpTo({zoom:14,padding:{left:350,right:10,top:40,bottom:35}});
  map.transform.resize(402,874);
  // The old and new insets each fit alone. Taking the larger edge on
  // both sides leaves no width for the camera.
  fitCameraBounds(map,campus,{padding:{left:30,right:52},duration:0});
  assert.deepEqual(map.getPadding(),{left:30,right:52,top:40,bottom:35});
  const [w,s,e,n]=campus;
  close(point(map,w,n).x,30);
  close(point(map,e,s).x,350);
});

test('a repaired fit keeps animation, bearing and offset options on its one transition',()=>{
  for(const linear of [false,true]){
    const map=camera();
    map.jumpTo({padding:floor});
    map.transform.resize(874,402);
    const options=Object.freeze({padding:40,linear,duration:380,bearing:20,maxZoom:13,offset:[-3,7]});
    const moves=[];
    map.flyTo=move=>moves.push(['fly',move]);
    map.easeTo=move=>moves.push(['ease',move]);
    fitCameraBounds(map,campus,options);
    assert.equal(moves.length,1);
    const [method,move]=moves[0];
    assert.equal(method,linear?'ease':'fly');
    assert.deepEqual(move.padding,{...floor,top:40,bottom:40});
    assert.equal(move.zoom,13);
    assert.equal(move.duration,380);
    assert.equal(move.bearing,20);
    assert.deepEqual(move.offset,[-3,7]);
    assert.deepEqual(map.getPadding(),floor);
  }
});

test('oversized requests clip proportionally and an omitted inset clears a blocked axis',()=>{
  const map=camera(874,402);
  fitCameraBounds(map,campus,{padding:{top:200,bottom:400},duration:0});
  const {top,bottom}=map.getPadding();
  close(top+bottom,401);
  close(bottom/top,2);
  assert(Number.isFinite(map.getZoom()));
  map.transform.resize(874,360);
  fitCameraBounds(map,campus,{duration:0});
  assert.deepEqual(map.getPadding(),{top:0,bottom:0,left:0,right:0});
  const [w,s,e,n]=campus;
  close(point(map,w,n).y,0);
  close(point(map,e,s).y,360);
});

test('numeric and partial padding keep larger retained edges and all unrelated options',()=>{
  const area=[-123,53,-122,54];
  const map={
    getPadding:()=>({left:65,top:40,bottom:12,right:10}),
    fitBounds:(box,options)=>({box,options})
  };
  const common={linear:true,bearing:20,maxZoom:15,offset:[-3,7],duration:0};
  for(const [value,want] of [
    [40,{left:0,top:0,bottom:28,right:30}],
    [{top:60,right:4},{left:0,top:20,bottom:0,right:0}]
  ]){
    const {box,options}=fitCameraBounds(map,area,Object.freeze({...common,padding:value}));
    assert.deepEqual(box,[[-123,53],[-122,54]]);
    assert.deepEqual(options,{...common,padding:want});
  }
  assert.equal(fitCameraBounds(map,area,common).options,common);
  assert.equal(fitCameraBounds(undefined,area,common),undefined);
});

test('ordinary 440 × 956 listing fits match MapLibre itself when there is no retained padding',()=>{
  const area=[-122.736,53.916,-122.720,53.927];
  const reference=camera(440,956),app=camera(440,956);
  for(const padding of [undefined,0,60,{left:40,top:148,bottom:203,right:52}]){
    const options={duration:0,...(padding===undefined?{}:{padding})};
    reference.fitBounds(area,options);
    fitCameraBounds(app,area,options);
    close(app.getZoom(),reference.getZoom());
    close(app.getCenter().lng,reference.getCenter().lng);
    close(app.getCenter().lat,reference.getCenter().lat);
    assert.deepEqual(app.getPadding(),reference.getPadding());
  }
});


test('Field and mini map constructor fits leave room for the controls on first paint',()=>{
  const initial=Object.freeze({bounds:campus,padding:floor,zoom:undefined,bearing:undefined});
  const options=initialCamera(initial);
  assert(!('padding' in options));
  assert(!('zoom' in options));
  assert.deepEqual(options.fitBoundsOptions,{padding:floor});
  const map=camera();
  // GL JS 5.15 applies constructor bounds with fitBoundsOptions and duration zero.
  map.fitBounds(options.bounds,{...options.fitBoundsOptions,duration:0});
  close(point(map,campus[0],campus[3]).y,floor.top);
  close(point(map,campus[2],campus[1]).y,874-floor.bottom);
});

test('RN linear location updates stay linear and omit undefined camera properties',()=>{
  const options=cameraOptions(Object.freeze({easing:'linear',bearing:0,pitch:undefined,duration:160}));
  assert.equal(options.easing(.32),.32);
  assert.equal(options.bearing,0);
  assert(!('pitch' in options));
  for (const easing of ['ease','fly']) assert.deepEqual(cameraOptions({easing,duration:0}),{duration:0});
});

test('ski limits constrain the centre without cropping the initial hill overview',()=>{
  const options=initialCamera({zoom:12,center:[-122.814,53.89]},
    {minZoom:11,maxZoom:19,maxBounds:campus},LngLat);
  assert.equal(options.minZoom,11);
  assert.equal(options.maxZoom,19);
  assert(!('maxBounds' in options));
  const map=camera();
  map.transformCameraUpdate=options.transformCameraUpdate;
  map.jumpTo(options);
  close(map.getZoom(),12);
  assert(point(map,campus[0],campus[1]).x>0);
  map.jumpTo({center:[-125,58]});
  assert.deepEqual(map.getCenter().toArray(),[campus[0],campus[3]]);
  close(map.getZoom(),12);
  map.easeTo({center:[-118,47],duration:0});
  assert.deepEqual(map.getCenter().toArray(),[campus[2],campus[1]]);
});

test('flat ski maps and download framing restrict rotation without disabling pinch zoom',()=>{
  const state={};
  const handler=key=>({
    enable:()=>{state[key]=true;},disable:()=>{state[key]=false;},
    enableRotation:()=>{state[key]=true;},disableRotation:()=>{state[key]=false;}
  });
  const map={touchPitch:handler('pitch'),touchZoomRotate:handler('pinch'),keyboard:handler('keys'),dragRotate:handler('drag')};
  map.touchZoomRotate.disable=()=>assert.fail('pinch zoom must stay enabled');
  map.keyboard.disable=()=>assert.fail('keyboard pan must stay enabled');
  applyGestures(map,{touchPitch:false,touchRotate:false});
  assert.deepEqual(state,{pitch:false,pinch:false,keys:false,drag:false});
  applyGestures(map,{});
  assert.deepEqual(state,{pitch:true,pinch:true,keys:true,drag:true});
});
