// This helper runs inside SwiftAnywhere's glass module in the local review.
// The renderer owns the backdrop, lens geometry, blur, lighting and shadow.
// During a drag on an unaccelerated display, evaluate the same optics once
// per point. Only this glass layer is sampled at that density. In particular,
// the full-size text, icons and hit regions don't change during interaction.
function gestureGlass(renderer,ctx,op,root,background,makePaint,m){
  if(!renderer.movingGlass || renderer.glassGL || !op.rect ||
     Math.abs(m.b)>1e-6 || Math.abs(m.c)>1e-6 || Math.min(m.a,m.d)<1.5)return false;
  const pitch=Math.min(3,Math.round(Math.min(m.a,m.d)));
  const [x,y,width,height]=op.rect;
  const g=op.g||{};
  const extra=Math.max(3,
    g.shadow?Math.abs(g.shadow.oy||0)+2.5*(g.shadow.r||0):0,
    g.ring?(g.ring.off||0)+3*(g.ring.r||0):0
  )+Math.max(6,Math.abs(g.oa||0),Math.abs(g.bleed?.a||0));
  const l=Math.max(0,Math.floor((m.a*(x-extra)+m.e)/pitch)*pitch);
  const t=Math.max(0,Math.floor((m.d*(y-extra)+m.f)/pitch)*pitch);
  const r=Math.min(root.canvas.width,m.a*(x+width+extra)+m.e);
  const b=Math.min(root.canvas.height,m.d*(y+height+extra)+m.f);
  const w=Math.ceil((r-l)/pitch),h=Math.ceil((b-t)/pitch);
  if(w<=0||h<=0)return true;
  const pool=renderer.tmpPool;
  const backdrop=renderer._surface(pool,w,h);
  const filtered=renderer._surface(pool,w,h);
  try{
    backdrop.ctx.imageSmoothingEnabled=true;
    backdrop.ctx.drawImage(root.canvas,l,t,w*pitch,h*pitch,0,0,w,h);
    const reduced=Object.create(renderer);
    reduced.canvas=backdrop.canvas;
    reduced.glassGL=null;
    reduced.movingGlass=false;
    reduced.glassCache=renderer.gestureCache??=new Map();
    filtered.ctx.setTransform(m.a/pitch,0,0,m.d/pitch,(m.e-l)/pitch,(m.f-t)/pitch);
    if(!drawGlass(reduced,filtered.ctx,op,backdrop.ctx,background,makePaint))return false;
    ctx.save();
    ctx.setTransform(1,0,0,1,0,0);
    ctx.shadowColor='transparent';
    ctx.filter='none';
    ctx.imageSmoothingEnabled=true;
    ctx.drawImage(filtered.canvas,l,t,w*pitch,h*pitch);
    ctx.restore();
    renderer.gestureDraws=(renderer.gestureDraws||0)+1;
    return true;
  }finally{
    pool.push(backdrop,filtered);
  }
}
