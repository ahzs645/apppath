import contains from '@turf/boolean-point-in-polygon';
import RBush from 'rbush';

// Some city layers export Esri multipart polygons as a single GeoJSON
// Polygon. MapLibre GL JS interprets *every* ring after the first as a hole,
// even when it represents another island. Recover the containment tree at
// the adapter boundary. Never change the source geometry or feature IDs.
function extent(ring,index) {
  if(!Array.isArray(ring) || ring.length<4) return null;
  const first=ring[0],last=ring.at(-1);
  if(!first || first[0]!==last?.[0] || first[1]!==last?.[1])return null;
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for (const point of ring) {
    if(!Number.isFinite(point?.[0]) || !Number.isFinite(point?.[1]))return null;
    const [x,y]=point;
    minX=Math.min(minX,x);
    minY=Math.min(minY,y);
    maxX=Math.max(maxX,x);
    maxY=Math.max(maxY,y);
  }
  // Planar containment is ambiguous across the antimeridian.
  if(maxX-minX>180 || maxX===minX || maxY===minY)return null;
  return {minX,minY,maxX,maxY,ring,index,area:(maxX-minX)*(maxY-minY)};
}
function surrounds(outer,inner) {
  if(outer.minX>inner.minX || outer.minY>inner.minY ||
     outer.maxX<inner.maxX || outer.maxY<inner.maxY || outer.area<=inner.area)return false;
  return contains(inner.ring[0],{type:'Polygon',coordinates:[outer.ring]});
}
function parts(rings) {
  if(!Array.isArray(rings) || rings.length<2)return null;
  const boxes=rings.map(extent);
  if(boxes.includes(null))return null;
  if(boxes.slice(1).every(b=>surrounds(boxes[0],b)))return null;
  // Sort parents before children, preserving the input order among peers.
  // Index the rings so island-heavy shoreline layers stay tractable.
  const tree=new RBush();
  const islands=[];
  for(const box of boxes.sort((a,b)=>b.area-a.area || a.index-b.index)){
    let parent;
    for(const outer of tree.search(box)){
      if((!parent || outer.area<parent.area) && surrounds(outer,box))parent=outer;
    }
    if(parent?.polygon){
      parent.polygon.push(box.ring);
    } else {
      box.polygon=[box.ring];
      islands.push(box);
    }
    tree.insert(box);
  }
  return islands.sort((a,b)=>a.index-b.index).map(box=>box.polygon);
}

function replace(items,fn) {
  let changed;
  items?.forEach((before,i)=>{
    const after=fn(before);
    if(after!==before){
      changed??=items.slice();
      changed[i]=after;
    }
  });
  return changed;
}

export function normalizePolygons(data) {
  switch (data?.type){
    case 'FeatureCollection':
    case 'GeometryCollection':{
      const field=data.type==='FeatureCollection'?'features':'geometries';
      const items=replace(data[field],normalizePolygons);
      return items?{...data,[field]:items}:data;
    }
    case 'Feature':{
      const geometry=normalizePolygons(data.geometry);
      return geometry===data.geometry?data:{...data,geometry};
    }
    case 'Polygon':{
      const coordinates=parts(data.coordinates);
      if(!coordinates)return data;
      return coordinates.length===1?{...data,coordinates:coordinates[0]}:{...data,type:'MultiPolygon',coordinates};
    }
    case 'MultiPolygon':{
      const before=data.coordinates;
      if(!Array.isArray(before))return data;
      const children=before.map(parts);
      if(!children.some(Boolean))return data;
      return {...data,coordinates:before.flatMap((part,i)=>children[i]||[part])};
    }
    default:return data;
  }
}
