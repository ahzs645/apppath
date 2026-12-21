// A two-channel displacement field bends just the outer 7px of a rounded rectangle.
// Browsers without SVG backdrop filters keep the blur and edge highlights.
export function installLenses() {
  if (
    !CSS.supports('backdrop-filter', 'url("#lens") blur(1px)') ||
    matchMedia('(prefers-reduced-transparency: reduce)').matches
  )
    return;
  const ns = 'http://www.w3.org/2000/svg';
  const defs = document.createElementNS(ns, 'svg');
  defs.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
  defs.setAttribute('aria-hidden', 'true');
  document.body.append(defs);
  const filters = new Map();
  function add(w, h, r) {
    const id = 'lens-' + [w, h, r].join('-');
    if (filters.has(id)) return id;
    if (filters.size >= 32) return;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d'),
      pixels = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const dx = x + 0.5 - w / 2,
          dy = y + 0.5 - h / 2;
        const a = Math.abs(dx) - w / 2 + r,
          b = Math.abs(dy) - h / 2 + r;
        const l = Math.hypot(Math.max(0, a), Math.max(0, b));
        const depth = r - l - Math.min(Math.max(a, b), 0);
        const bend = depth >= 0 && depth < 7 ? Math.sin(Math.PI * Math.sqrt(depth / 7)) : 0;
        const i = (y * w + x) * 4;
        pixels.data[i] = 128 - 120 * bend * Math.sign(dx) * (l ? Math.max(0, a) / l : Number(a > b));
        pixels.data[i + 1] = 128 - 120 * bend * Math.sign(dy) * (l ? Math.max(0, b) / l : Number(b >= a));
        pixels.data[i + 3] = 255;
      }
    ctx.putImageData(pixels, 0, 0);
    const filter = document.createElementNS(ns, 'filter');
    filter.id = id;
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    filter.innerHTML =
      '<feImage x="0" y="0" width="' +
      w +
      '" height="' +
      h +
      '" href="' +
      canvas.toDataURL() +
      '" result="normal"/><feDisplacementMap in="SourceGraphic" in2="normal" xChannelSelector="R" yChannelSelector="G" scale="10"/>';
    defs.append(filter);
    filters.set(id, filter);
    return id;
  }
  const seen = new WeakSet();
  const observer = new ResizeObserver((entries) => {
    for (const { target: e } of entries) {
      const w = e.offsetWidth,
        h = e.offsetHeight,
        r = Math.floor(Math.min(parseFloat(getComputedStyle(e).borderRadius), w / 2, h / 2));
      if (!w || !h || w > 480 || h > 160 || !(r >= 8)) {
        e.style.removeProperty('--lens');
        continue;
      }
      const id = add(w, h, r);
      if (id) e.style.setProperty('--lens', 'url("#' + id + '")');
    }
  });
  const attach = () =>
    document.querySelectorAll('[data-testid^="glass"]').forEach((e) => {
      if (!seen.has(e)) {
        seen.add(e);
        observer.observe(e);
      }
    });
  new MutationObserver(attach).observe(document.getElementById('mobile'), { childList: true, subtree: true });
  attach();
}
