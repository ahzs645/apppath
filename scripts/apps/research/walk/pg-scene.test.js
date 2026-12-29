import assert from 'node:assert/strict';
import {test} from 'node:test';
import {checkSamplePlan} from './pg-scene.js';

const point={u:.5,v:.84};
const full={x:250,y:420,lat:.00144,lng:0,estimated:true,selected:true,scale:'1.0 km wide',
  zoomOutDisabled:true,zoomInDisabled:false};

test('the overview checks position against both demo coordinates and the marker',()=>{
  checkSamplePlan(full,point);
  checkSamplePlan({...full,x:249,y:421,lng:-.00002,lat:.00142},point);
  for(const invalid of [{lat:-.00144},{lng:.00009},{x:280},{y:80},{selected:false},{zoomOutDisabled:false}]){
    assert.throws(()=>checkSamplePlan({...full,...invalid},point));
  }
});

test('zoom centres the selection without changing the geographic point',()=>{
  const zoom={...full,y:250,scale:'0.5 km wide',zoomOutDisabled:false};
  checkSamplePlan(zoom,{...point,zoom:2});
  for(const invalid of [{y:420},{lat:.0045},{scale:full.scale},{zoomOutDisabled:true}]){
    assert.throws(()=>checkSamplePlan({...zoom,...invalid},{...point,zoom:2}));
  }
});

test('a point to the east retains its plan marker but loses the 3D projection',()=>{
  const outside={...point,u:.8,hidden:true};
  const east={...full,x:400,lng:.00270,estimated:false,selected:false};
  checkSamplePlan(east,outside);
  assert.throws(()=>checkSamplePlan({...east,estimated:true},outside));
  assert.throws(()=>checkSamplePlan({...east,selected:true},outside));
});
