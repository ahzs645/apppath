import assert from 'node:assert/strict';

// The built-in demoScene has a 1 km square grid starting 500 m west
// of (0, 0). TerrainPlan uses a 500-unit SVG with north at the top.
// Check both representations of the same point, including after zoom.
export function checkSamplePlan(actual,{u,v,hidden=false,zoom=1}){
  const {x,y,lat,lng,scale,selected,estimated,zoomOutDisabled,zoomInDisabled}=actual;
  const metresPerDegree=6371008.8*Math.PI/180;
  const near=(got,want,tolerance,label)=>assert(Number.isFinite(got)&&Math.abs(got-want)<=tolerance,
    label+' expected '+want+', got '+got);
  // Phone taps are rounded to CSS pixels. Five metres is under two
  // pixels on this sample. The map labels round to five decimal places.
  near(lat*metresPerDegree,(1-v)*1000,5,'Northing');
  near(lng*metresPerDegree,(u-.5)*1000,5,'Easting');
  near(x,zoom===1?u*500:250,2.5,'Map marker x');
  near(y,zoom===1?v*500:250,2.5,'Map marker y');
  assert.equal(scale,(1/zoom).toFixed(1)+' km wide');
  assert.equal(selected,!hidden,'3D marker projection');
  assert.equal(estimated,!hidden,'Ground visibility');
  assert.equal(zoomOutDisabled,zoom===1);
  assert.equal(zoomInDisabled,zoom===32);
}

export async function walkTerrainPlan(c,frame){
  const plan=frame.getByRole('img',{name:'Offline terrain map'});
  const status=frame.getByRole('status');
  const marker=frame.getByLabel('Selected ground');
  const button=name=>frame.getByRole('button',{name,exact:true});
  const plus=button('Zoom in on terrain'),minus=button('Zoom out of terrain');
  // Test actual touch routing. An SVG painted above the zoom controls
  // can leave them in the accessibility tree but intercept every tap.
  async function touch(node,step,u=.5,v=.5){
    await c.see(node);
    const box=await node.boundingBox();
    assert(box,'Missing terrain control');
    const x=Math.round(box.x+box.width*u),y=Math.round(box.y+box.height*v);
    const reachable=await c.p.evaluate(({x,y})=>
      document.elementFromPoint(x,y)?.matches('iframe[data-widget="SceneDOM"]'),{x,y});
    assert(reachable,'Terrain tap outside SceneDOM');
    assert(await node.evaluate((el,[u,v])=>{
      const r=el.getBoundingClientRect();
      return !el.disabled&&el.contains(document.elementFromPoint(r.left+r.width*u,r.top+r.height*v));
    },[u,v]),'Terrain target is covered or disabled');
    await c.point(x,y);
    c.step(step);
    await c.pause();
  }
  async function inspect(expected){
    const label=await status.innerText();
    const coordinates=label.match(/Map point\s+(-?\d+\.\d{5}), (-?\d+\.\d{5}) · (Estimated ground|Hidden, outside the frame or missing terrain)/);
    assert(coordinates,'Missing map point in '+label);
    const [x,y]=await plan.locator('circle[r="8"]').evaluate(el=>['cx','cy'].map(k=>Number(el.getAttribute(k))));
    const sample={
      x,y,lat:Number(coordinates[1]),lng:Number(coordinates[2]),estimated:coordinates[3]==='Estimated ground',
      scale:await plan.getByText(/km wide/).textContent(),selected:await marker.isVisible(),
      zoomOutDisabled:await minus.isDisabled(),zoomInDisabled:await plus.isDisabled()
    };
    checkSamplePlan(sample,expected);
    return sample;
  }
  async function capture(id,title,expected){
    await c.capture(id,title,plan,{scene:plan,check:async state=>{
      state.terrainPlan=await inspect(expected);
    }});
  }
  await c.see(plan);
  assert(await plus.evaluate(el=>getComputedStyle(el.parentElement).position==='absolute'),
    'Missing SceneDOM map control styles');
  assert(!await c.p.evaluate(()=>[...document.querySelectorAll('style[data-widget]')].some(
    style=>style.textContent.includes('.map-pane-controls'))),'SceneDOM styles leaked into the map host');
  await c.center(plan,false);
  c.handoff('Use the offline map inside the 3D sample.');
  c.step('Scroll inside the preview to the offline terrain map.');
  const point={u:.5,v:.84};
  await touch(plan,'Tap the map directly above the blue camera, about one sixth of the way up.',point.u,point.v);
  await capture('field-plan','Find a terrain point on the map',point);
  await touch(plus,'Zoom in on the selected ground point.');
  await capture('field-plan-zoom','Terrain map at 500 metres wide',{...point,zoom:2});
  await touch(minus,'Zoom back out to the full kilometre.');
  await inspect(point);
  const outside={u:.8,v:.84,hidden:true};
  await touch(plan,'Tap to the right of the camera’s view, just above the zoom buttons.',outside.u,outside.v);
  await capture('field-plan-hidden','Map point outside the camera view',outside);
  await touch(button('Hide map'),'Hide the terrain map.');
  await c.gone(plan);
  await c.see(button('Terrain map'));
}
