// Only run the local ARM64 program built from Records.m. No upload surface.
import { loadOil } from '../../.runtimes/lab-web-sim/runtime/ios/oil.mjs';
import { Views } from '../../.runtimes/lab-web-sim/runtime/ios/views.mjs';
import { iosUIKit } from '../../.runtimes/lab-web-sim/web/ios-uikit.ts';
import { Paint } from '../../.runtimes/lab-web-sim/web/paint.ts';
const display = { width: 402, height: 874, scale: 2, px: 804, py: 1748, top: 59, bottom: 34 };
const root = document.querySelector('main');
const canvas = document.createElement('canvas');
const bytes = async (name) => new Uint8Array(await (await fetch(name)).arrayBuffer());
const [oil, binary, engine] = await Promise.all([
  bytes('ios.wasm').then(loadOil),
  bytes('Records.bin'),
  window.MUnicorn(),
]);
const bundle = 'local.apppath.records';
const guest = new Views(engine, binary, { oil, display, bundle });
guest.launch(bundle);
guest.advance();
function draw() {
  const paint = new Paint(canvas, display);
  const ctx = paint.ctx;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, 402, 874);
  const gradient = ctx.createLinearGradient(16, 478, 386, 701);
  gradient.addColorStop(0, '#9589ff');
  gradient.addColorStop(1, '#0cd5de');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.roundRect(16, 478, 370, 223, 26);
  ctx.fill();
  // The guest owns text, geometry, target/action and state. Decorate its buttons in Web Sim's painter.
  const tree = guest.tree.map((page) => ({
    ...page,
    background: 'rgba(0,0,0,0)',
    elements: page.elements.map((node) =>
      node.kind === 'button'
        ? {
            ...node,
            glassShape: 'capsule',
            glass: true,
            glassStyle: 'regular',
            glassTint: node.text === 'Prominent action' ? '#ff9911' : undefined,
          }
        : node,
    ),
  }));
  iosUIKit({
    paint,
    scene: { tree, colors: guest.colors },
    dark: false,
    activate: (id) => {
      guest.activate(id);
      draw();
    },
  });
  root.replaceChildren(canvas);
  for (const item of [
    ...tree[0].elements
      .filter((n) => n.kind !== 'button' && n.text)
      .map((n) => ({ ...n.bounds, label: n.text })),
    ...paint.controls,
  ]) {
    const el = document.createElement(item.perform ? 'button' : 'span');
    Object.assign(el.style, {
      left: item.x + 'px',
      top: item.y + 'px',
      width: item.width + 'px',
      height: item.height + 'px',
    });
    el.textContent = item.label;
    if (item.perform) el.onclick = item.perform;
    root.append(el);
  }
}
draw();
