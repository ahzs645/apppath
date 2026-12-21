import { Paint } from '../../.runtimes/lab-web-sim/web/paint.ts';
const buttons = [...document.querySelectorAll('button')];
const canvas = document.querySelector('canvas');
let material = 'original',
  radius = 23;
window.setPaintStyle = (style, r) => {
  material = style;
  radius = r;
  draw();
};
function draw(pressed) {
  const paint = new Paint(canvas, { width: 402, height: 874, px: 804, py: 1748, scale: 2 });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f5f7fa';
  ctx.fillRect(0, 0, 402, 874);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(16, 478, 370, 280, 28);
  ctx.clip();
  const gradient = ctx.createLinearGradient(16, 478, 386, 758);
  ['#5856d6', '#007aff', '#32ade6', '#00c7be'].forEach((c, i) => gradient.addColorStop(i / 3, c));
  ctx.fillStyle = gradient;
  ctx.fillRect(16, 478, 370, 280);
  for (const [x, y, r, color] of [
    [91, 562, 75, '#ffffff38'],
    [333, 696, 95, '#ff2d5573'],
  ]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();
  for (const b of buttons)
    paint.glass(b.offsetLeft, b.offsetTop, b.offsetWidth, b.offsetHeight, radius, false, 1, {
      style: material === 'original' ? b.dataset.style || 'regular' : material,
      tint: b.dataset.tint,
      interactive: true,
      pressed: pressed === b,
    });
}
let copies = 1,
  saved = false,
  taps = 0;
buttons.forEach((b, index) => {
  b.onpointerdown = () => draw(b);
  b.onclick = () => {
    if (index < 2) {
      copies = Math.max(0, copies + (index === 0 ? -1 : 1));
      document.querySelector('#count').textContent = 'Copies: ' + copies + ' · $' + 42 * copies;
    } else if (index === 2) {
      saved = !saved;
      b.textContent = saved ? 'Remove stop' : 'Save stop';
      document.querySelector('#stop').textContent = 'Stop 180053' + (saved ? ' saved' : '');
    } else document.querySelector('#taps').textContent = 'Button taps: ' + ++taps;
  };
});
for (const event of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(event, () => draw());
draw();
