import assert from 'node:assert/strict';
import test from 'node:test';
import inside from '@turf/boolean-point-in-polygon';
import { normalizePolygons } from './pgmaps/polygons.js';

const box=(x,y,w,h=w)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]];
const polygon=(...coordinates)=>({type:'Polygon',coordinates});

test('islands, holes and original attributes survive a multipart city boundary',()=>{
  const a=box(10,10,8),b=box(25,5,5),c=box(6,8,2);
  const hole=box(26,6,3).reverse(),islet=box(27,7,1);
  const old={type:'Feature',id:7,properties:{title:'Park'},geometry:polygon(a,b,c,hole,islet)};
  const oldPoint={type:'Feature',properties:{},geometry:{type:'Point',coordinates:[10,10]}};
  const input={type:'FeatureCollection',features:[old,oldPoint]};
  const original=structuredClone(input);
  const result=normalizePolygons(input);
  const feature=result.features[0];
  assert.deepEqual(input,original);
  assert.equal(feature.id,7);
  assert.equal(feature.properties,old.properties);
  assert.equal(result.features[1],oldPoint);
  assert.deepEqual(feature.geometry,{type:'MultiPolygon',coordinates:[[a],[b,hole],[c],[islet]]});
  for(const [x,y,want] of [[20,11,false],[11,12,true],[26.4,7,false],[27.5,7.5,true],[6.5,9,true],[25.2,8,true]]){
    assert.equal(inside([x,y],feature),want);
  }
  assert.equal(normalizePolygons(result),result);
});

test('valid polygons, holes, polar data and URLs keep their original identity',()=>{
  const land=polygon(box(-120,43,5),box(-119,44,2).reverse());
  const inputs=[land,{type:'GeometryCollection',geometries:[land]},
    {type:'MultiPolygon',coordinates:[land.coordinates,polygon(box(56,34,1)).coordinates]},
    polygon(box(-178,3,356,5),box(-179,-1,2)), polygon([],box(4,3,2)),
    {type:'Feature',geometry:null},'local/parks.geojson',null,undefined];
  for(const item of inputs)assert.equal(normalizePolygons(item),item);
});

test('outside rings inside the same bounding box and nested collections',()=>{
  const a=[[0,0],[5,0],[5,1],[1,1],[1,5],[0,5],[0,0]],b=box(2,2,1),c=box(3,9,2);
  const g={type:'GeometryCollection',geometries:[{type:'MultiPolygon',coordinates:[[a,b],[c]]}]};
  assert.deepEqual(normalizePolygons(g).geometries[0].coordinates,[[a],[b],[c]]);
  assert.deepEqual(normalizePolygons(polygon(box(3.4,9.4,1),c)).coordinates,[c,box(3.4,9.4,1)]);
});
