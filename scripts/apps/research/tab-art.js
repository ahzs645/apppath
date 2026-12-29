// SwiftAnywhere emits a glass capsule, selection, then the icon and label for
// each tab. Adapt only that group, in the canvas where it was originally drawn.
// Swift still owns the tabs, navigation stacks, accent, modal and keyboard.
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

function tabGroup(list, device) {
  const ops = list?.ops;
  if (!ops?.length) return;
  const start = ops.findLastIndex(
    (op) => op.op === 'glass' && op.rect[3] === 62 && Math.abs(op.rect[1] + 83 - device.height) < 1,
  );
  if (start < 0) return;
  const active = ops[start + 1]?.path?.capsule;
  if (!active || active[3] !== 54) return;
  const items = [];
  let end = start + 2;
  while (ops[end]?.op === 'image' && ops[end + 1]?.op === 'text') {
    const icon = ops[end],
      title = ops[end + 1];
    if (Math.abs(icon.y + icon.h / 2 - device.height + 59) > 2) break;
    items.push({ icon, title, center: icon.x + icon.w / 2 });
    end += 2;
  }
  // Leave an unfamiliar tab layout to the original renderer.
  if (items.length !== 5) return;
  const selected = items.findIndex((item) => Math.abs(item.center - active[0] - active[2] / 2) < 1);
  if (selected < 0) return;
  // The 360 x 783 Chats capture is the 402 x 874 frame at 0.8955 scale.
  // Its outer capsule is 332 x 57 px and its inner capsule is 50 px high.
  // At 440 points both App Store references use a 20-point outside
  // margin and a 12-point inset to the leading edge of each row.
  const wide = device.width >= 414 && device.height > device.width;
  const width = Math.min(520, device.width - (wide ? 40 : 32));
  const inset = wide ? 12 : 4;
  const left = (device.width - width) / 2;
  const top = device.height - 84;
  const slot = (width - 2*inset) / items.length;
  return { start, end, items, selected, left, top, width, slot, inset };
}

// Clip a moving hole in the bar so the lifted lens samples the actual cards
// through its own optics. The keyboard and system chrome are drawn afterwards.
function aperture(device, [x, y, w, h]) {
  const r = h / 2;
  const outside = `M0 0H${device.width}V${device.height}H0Z`;
  const d = outside + `M${x + r} ${y}h${w - h}a${r} ${r} 0 0 1 0 ${h}h${h - w}a${r} ${r} 0 0 1 0 ${-h}Z`;
  return { op: 'clip', path: { d }, evenOdd: true };
}

function drawTabs(host, list, bar, position, held) {
  const { start, end, left, top, width, slot, selected, items, inset } = bar;
  const dark = host.scheme === 'dark';
  const plate = list.ops[start];
  const ops = list.ops.slice(0, start);
  const x = left + inset + (position + 0.5) * slot;
  const scale = held ? 1.15 : 1;
  const lensWidth=(slot+(inset===12?14:0))*scale;
  const height = held ? Math.min(68, lensWidth) : inset===12?54:56;
  const lens = [x - lensWidth / 2, top + 32 - height / 2, lensWidth, height];
  const rect = [left, top, width, 64];
  const fill = (capsule, paint) => ({ op: 'fill', path: { capsule }, paint });
  const solid = host.opt.reduceTransparency;
  // A list continues underneath the floating bar. Fade its last few points
  // so card names never compete with the home indicator. Leave full-bleed
  // previews without scrolling text (the camera) unobscured.
  if (ops.some((op) => op.op === 'text' && op.y >= top)) {
    const rgb = dark ? '0,0,0' : '255,255,255';
    const stops = [
      [0, 0],
      [0.12, 0.35],
      [0.82, 0.75],
      [0.9, 1],
    ].map(([a, y]) => ['rgba(' + rgb + ',' + a + ')', y]);
    ops.push({
      op: 'fill',
      path: { rect: [0, top + 30, host.device.width, 54] },
      paint: { linear: { x0: 0, x1: 0, y0: top + 30, y1: top + 84, stops, space: 'srgb' } },
    });
  }
  // Match the near-white face and subdued ink over a list. The center
  // samples a soft backdrop, the edges retain a sharper refracted image.
  const glass = {
    ...plate.g,
    ia: -26,
    ih: 14,
    fill: [0.3, 0, 0.77, 19],
    fs: 0.75,
    face: dark ? [0.05, 0.8, 1.3, 0.09, 0.09, 0.105, 0.76] : [0.42, 1.01, 1.5, 1, 1, 1, 0.74],
    ml: 0.94,
    kcb: dark ? 0.19 : -0.08,
    shadow: { o: 0.21, r: 17, fa: 0.29, ox: 0, oy: 4 },
    ring:{...plate.g.ring,o:.014},
  };
  if (held && !solid) ops.push({ op: 'save' }, aperture(host.device, lens));
  ops.push(solid ? fill(rect, dark ? '#232326' : '#f6f6f8') : { ...plate, rect, r: 32, g: glass });
  if (held && !solid) {
    ops.push(
      { op: 'restore' },
      {
        ...plate,
        rect: lens,
        r: height / 2,
        g: {
          ...plate.g,
          ia: -18,
          ih: 13,
          fs: 0.55,
          shadow: { o: 0.48, r: 5, fa: 0.38, ox: 0, oy: 4 },
          face: dark ? plate.g.face : [0.5, 1.02, 1.2, 1, 1, 1, 0.39],
        },
      },
    );
  } else {
    ops.push(fill(lens, dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.075)'));
  }
  const tint = items[selected].title.paint;
  items.forEach(({ icon, title, center }, i) => {
    const to = left + inset + slot * (i + 0.5);
    const current = i === Math.round(position);
    const color = current ? tint : dark ? '#f8f8fa' : '#1c191e';
    const size = held && current ? 1.12 : 0.97;
    const w = icon.w * size,
      h = icon.h * size;
    ops.push(
      { ...icon, x: to - w / 2, y: top + (inset===12?25:24) - h / 2, w, h, tint: color },
      { ...title, x: title.x + to - center + (!current && inset===12 ? title.lines[0].w*.01 : 0),
        y: top + (inset===12 ? 40 : 41), paint: color,
        font: current || inset!==12 ? title.font : title.font.replace(/^600 10px /,'500 10px ') },
    );
  });
  ops.push(...list.ops.slice(end));
  return { ...list, ops };
}

export function installTabGlass(host,navigation) {
  const send = host.send.bind(host);
  const render = host.renderer.render.bind(host.renderer);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const reducedMotion = () => reduce.matches || host.opt.reduceMotion;
  // Avoid a software WebGL upload for every frame of a gesture. A quiet
  // period also covers inertial scrolling and the presentation animation.
  let refineTimer;
  function moving(){
    if(host.renderer.glassGL || host.opt.reduceTransparency)return;
    host.renderer.movingGlass=true;
    clearTimeout(refineTimer);
    refineTimer=setTimeout(()=>{
      host.renderer.movingGlass=false;
      host.requestRedraw();
    },260);
  }
  let bar, drag, settle;
  let targets=[],press;
  const keyboard = () => host.keyboard?.visible || host.keyboard?.shownHeight() > 0;
  const position = (x) => clamp((x - bar.left - bar.inset) / bar.slot - 0.5, 0, bar.items.length - 1);

  function paint(list, options){
    if(host.opt.reduceTransparency){
      const paint=host.scheme==='dark'?'#2c2c2e':'#ffffff';
      list={...list,ops:list.ops.map(op=>op.op==='glass'?
        {op:'fill',path:{rect:op.rect,r:op.r??Math.min(...op.rect.slice(2))/2},paint}:op)};
    }
    return render(list, options);
  }
  function renderAdapted(list, options) {
    if(navigation){
      const result=navigation(list,host.device);
      list=result.list;
      targets=result.targets;
    }
    const group = tabGroup(list, host.device);
    // The app may paint a sheet or menu above the tab group. Do not
    // intercept input there, even when the sheet has a clear background.
    if (!group || group.end !== list.ops.length || keyboard()) {
      bar = drag = settle = null;
      return paint(group ? drawTabs(host, list, group, group.selected, false) : list, options);
    }
    bar = group;
    let index = drag?.index ?? bar.selected;
    if (reducedMotion() || (settle && Math.abs(settle.from-index)<.002)) settle = null;
    if (settle && !drag) {
      const t = Math.min(1, (performance.now() - settle.time) / 250);
      index += (settle.from - index) * (1 - t) ** 3;
      if (t < 1) host.requestRedraw();
      else settle = null;
    }
    return paint(drawTabs(host, list, bar, index, !!drag && !reducedMotion()), options);
  }
  host.renderer.render = (list, options) => {
    // Start the quiet period after completing the current draw. Long
    // software frames can otherwise outrun their own refinement timer.
    if(!host.renderer.movingGlass)return renderAdapted(list,options);
    clearTimeout(refineTimer);
    try{return renderAdapted(list,options)}
    finally{moving()}
  };

  // The host has already captured the pointer, applied canvas zoom and
  // offered the touch to its software keyboard. Deliver one normal tap at
  // the original Swift hit target only when the user releases inside.
  host.send = (event) => {
    if(['pointer','wheel','key','text'].includes(event.type))moving();
    // Keep a moving pointer attached to its original Swift target for
    // the whole gesture, including the cancel that can follow a drag.
    if(event.type==='lifecycle' && event.phase!=='active')press=null;
    if(navigation && event.type==='pointer'){
      if(event.phase==='down'&&!keyboard()&&!press){
        const hit=targets.find(t=>event.x>=t.x && event.x<t.x+t.w && event.y>=t.y && event.y<t.y+t.h);
        if(hit)press={id:event.id,dx:hit.tx-event.x,dy:hit.ty-event.y};
      }
      if(press && press.id===event.id){
        const {dx,dy}=press;
        if(event.phase==='up'||event.phase==='cancel')press=null;
        return send({...event,x:event.x+dx,y:event.y+dy});
      }
    }
    if (event.type === 'lifecycle' && event.phase !== 'active' && drag) {
      drag = null;
      host.requestRedraw();
    }
    if (event.type !== 'pointer' || !bar || keyboard()) return send(event);
    const { phase, id, x, y } = event;
    const cy = bar.top + 32;
    if (phase === 'down' && !drag) {
      const dx = x - clamp(x, bar.left + 32, bar.left + bar.width - 32);
      if (Math.hypot(dx, y - cy) > 32) return send(event);
      drag = { id, index: position(x) };
      settle = null;
    } else if (drag?.id !== id) {
      return send(event);
    } else if (phase === 'move') {
      drag.index = position(x);
    } else {
      const target = Math.round(position(x));
      const commit =
        phase === 'up' && Math.abs(y - cy) <= 72 && x >= bar.left - 32 && x <= bar.left + bar.width + 32;
      if (!reducedMotion()) settle = { time: performance.now(), from: drag.index };
      drag = null;
      if (commit) {
        const tap = { ...event, x: bar.items[target].center, y: cy };
        send({ ...tap, phase: 'down' });
        send({ ...tap, phase: 'up' });
      }
    }
    host.requestRedraw();
  };
  if(host.list)host.redraw();
}
