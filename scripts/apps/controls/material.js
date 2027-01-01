import {mapBacking,sampleBackdrop} from './backdrop.js';
import { appendGlassOptics } from './glass-optics.js';
// Keep live DOM, canvas and WebGL imagery in the compositor. Red and green
// encode inward offsets, blue a sharpness mask. Refraction is composited
// after frosting so sharp detail survives along the curved shoulder.
const materialHosts =
  '[data-ios-material], [data-testid="glass"], [data-testid="glass-clear"], [data-testid="glass-tabs"]';
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
function svg(name, props) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(props)) node.setAttribute(key, value);
  return node;
}

// A bar that changes its width a pixel at a time, such as the scale of a map, would
// need a new picture for each. One for every eight pixels is stretched to fit.
const pictures = new Map();
function optics(width, height, radius, kind) {
  const drawn = width > 48 && kind !== 'lens' ? Math.round(width / 8) * 8 : width;
  const key = [drawn, height, radius, kind].join('-');
  let picture = pictures.get(key);
  if (!picture) {
    picture = drawOptics(drawn, height, radius, kind);
    pictures.set(key, picture);
    if (pictures.size > 96) pictures.delete(pictures.keys().next().value);
  }
  return drawn === width ? picture : { ...picture, width, preserveAspectRatio: 'none' };
}
function drawOptics(width, height, radius, kind) {
  const sheet = kind === 'sheet';
  const lens = kind === 'lens';
  // Sheets only need a displacement field along the rounded top edge.
  const rows = sheet ? Math.ceil(radius * 2) : height;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = rows;
  const ctx = canvas.getContext('2d');
  const pixels = ctx.createImageData(width, rows);
  const edge = Math.min(radius, lens ? 19 : sheet ? 9 : 11);
  const power = Math.min(16, radius * (lens ? 0.46 : 0.38));
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < width; x++) {
      const u = x + 0.5 - width / 2;
      const v = sheet ? y + 0.5 - rows : y + 0.5 - height / 2;
      const dx = Math.abs(u) - width / 2 + radius;
      const dy = sheet ? radius - y - 0.5 : Math.abs(v) - height / 2 + radius;
      const sx = Math.max(0, dx),
        sy = Math.max(0, dy);
      const distance = Math.hypot(sx, sy);
      const inside = radius - distance - Math.min(0, Math.max(dx, dy));
      const t = clamp(inside / edge, 0, 1);
      // A steep rounded shoulder followed by a flatter field. While held,
      // the selector also magnifies the scene through its central aperture.
      const bend = power * Math.sin(Math.PI * Math.sqrt(t)) * (1 - t);
      const nx = Math.sign(u) * (distance ? sx / distance : Number(dx > dy));
      const ny = Math.sign(v) * (distance ? sy / distance : Number(dy >= dx));
      const zoom = lens ? 0.115 * t : 0;
      const feather = sheet ? Math.min(1, (rows - y) / radius) : 1;
      const i = (y * width + x) * 4;
      pixels.data[i] = 128 - 8 * (nx * bend + u * zoom);
      pixels.data[i + 1] = 128 - 8 * (ny * bend + v * zoom);
      // Preserve the curved end reflections without projecting sharp
      // text into the long horizontal edges of a navigation bar.
      const rim = kind === 'bar' ? 0.12 + 0.58 * Math.abs(nx) : 0.72;
      const detail = lens ? 0.4 + 0.38 * (1 - t) ** 2 : rim * feather * (1 - t) ** 2.7;
      pixels.data[i + 2] = 255 * detail;
      pixels.data[i + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return { href: canvas.toDataURL(), x: 0, y: 0, width, height: rows };
}

// The veil over a blurred backdrop. Its opacity runs from `intercept` over
// black by `slope` to white, which raises the tint under high-contrast
// backgrounds so large areas of solid colour do not bleach the icons.
// The floor picker and desktop keyboard have one flat tint.
export function materialTone(kind, dark, surface) {
  if (surface === 'keyboard')
    return { rgb: dark ? [0.149, 0.153, 0.169] : [0.863, 0.871, 0.89], slope: 0, intercept: dark ? 0.91 : 0.89 };
  if (surface === 'floor')
    return { rgb: dark ? [0.137, 0.137, 0.149] : [1, 1, 1], slope: 0, intercept: dark ? 0.72 : 0.64 };
  const tones = {
    regular: dark ? [0.65, 0.9] : [0.88, 0.56],
    bar: dark ? [0.58, 0.89] : [0.935, 0.79],
    sheet: dark ? [0.64, 0.86] : [0.86, 0.38],
    floating: dark ? [0.44,0.54] : [0.65,0.42],
    map: dark ? [0.65,0.87] : [0.89,0.49],
    clear: [0.08, 0.08],
    // Only blurs and bends. The colour comes from the page, as `--ios-tint`.
    bare: [0, 0],
    lens: dark ? [0.46, 0.67] : [0.53, 0.3],
  };
  const [intercept, white] = tones[surface] || tones[kind] || tones.regular;
  const darkTint = surface==='floating'?[.36,.36,.369]
    : surface==='map'||kind==='sheet'||kind==='regular'?[.255,.255,.272]:[.085,.085,.095];
  return { rgb: dark ? darkTint : [.986,.986,.99], slope: white - intercept, intercept };
}

// Canvas mode draws the same material with Skia, from these values.
const drawn = new WeakMap();
export const drawnMaterial = (el) => drawn.get(el);

function makeFilter(id, width, height, radius, kind, blur, dark, surface) {
  const filter = svg('filter', {
    id,
    x: 0,
    y: 0,
    width: '100%',
    height: '100%',
    'color-interpolation-filters': 'sRGB',
  });
  // The floor picker and desktop keyboard diffuse the entire backdrop.
  // A sharp rim here would project pieces of map labels into the keys.
  if(surface==='floor'||surface==='keyboard'){
    const keyboard=surface==='keyboard';
    const tint=keyboard ? (dark?'#26272b':'#dcdee3') : (dark?'#232326':'#fff');
    const opacity=keyboard ? (dark ? .91 : .89) : (dark ? .72 : .64);
    filter.append(
      svg('feGaussianBlur',{in:'SourceGraphic',stdDeviation:blur,edgeMode:'duplicate',result:'soft'}),
      svg('feFlood',{'flood-color':tint,'flood-opacity':opacity,result:'tint'}),
      svg('feComposite',{in:'tint',in2:'soft',operator:'over'}),
    );
    return filter;
  }
  const { rgb: [r, g, b], slope, intercept } = materialTone(kind, dark, surface);
  filter.append(
    svg('feImage', { ...optics(width, height, radius, kind), result: 'field' }),
    svg('feDisplacementMap', {
      in: 'SourceGraphic',
      in2: 'field',
      xChannelSelector: 'R',
      yChannelSelector: 'G',
      scale: 32,
      result: 'bent',
    }),
    svg('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: blur, edgeMode: 'duplicate', result: 'soft' }),
    svg('feColorMatrix', {
      in: 'soft',
      values: [
        '0 0 0 0 ' + r,
        '0 0 0 0 ' + g,
        '0 0 0 0 ' + b,
        [slope * 0.2126, slope * 0.7152, slope * 0.0722, 0, intercept].join(' '),
      ].join(' '),
      result: 'tint',
    }),
    svg('feComposite', { in: 'tint', in2: 'soft', operator: 'over', result: 'body' }),
    svg('feColorMatrix', {
      in: 'field',
      values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0',
      result: 'rim',
    }),
    svg('feGaussianBlur', {
      in: 'bent',
      stdDeviation: kind === 'lens' ? 0.86 : 0.42,
      edgeMode: 'duplicate',
      result: 'smooth',
    }),
    svg('feComposite', { in: 'smooth', in2: 'rim', operator: 'in', result: 'detail' }),
    svg('feComposite', { in: 'detail', in2: 'body', operator: 'over' }),
  );
  appendGlassOptics(filter, svg, { width, height, radius, kind, surface, dark });
  return filter;
}

let installed;
// Standalone previews call this once when the phone's document is ready.
export function installMaterials({ skia = false } = {}) {
  if (installed) return installed;
  const root = document.body;
  const defs = svg('svg', { 'aria-hidden': 'true', width: 0, height: 0, focusable: 'false' });
  defs.style.cssText = 'position:fixed;inset:0;pointer-events:none';
  root.append(defs);
  const reduced = matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active)');
  const dark = matchMedia('(prefers-color-scheme: dark)');
  // Some engines accept URL syntax without resolving SVG filters on a
  // backdrop. WebKit can instead run the same filter on a regular canvas.
  // This works with both desktop and mobile WebKit platform identifiers.
  const filters = !!window.chrome && CSS.supports('backdrop-filter', 'blur(1px) url("#test")');
  const software = !skia && !filters && /AppleWebKit/.test(navigator.userAgent) &&
    !/Chrom(e|ium)\//.test(navigator.userAgent) && CSS.supports('filter', 'url("#test")');
  const samplers = new Map();
  // Some WebKit ports leave individual labels legible through a native
  // backdrop blur. Reuse the single MapLibre copy on the desktop preview.
  const hosts = software && document.documentElement.dataset.device==='pgmaps'
    ? materialHosts+', .ap-keyboard' : materialHosts;
  let backing;
  function sampleMap(el){
    // The live ride is presented over MapLibre. Keep WebKit's native
    // backdrop blur so this sheet samples the foreground game instead.
    if(el.matches('.pg-sheet[data-ios-ride]'))return false;
    if(el.matches('.pg-platter,.pg-sheet,.pg-credits > [data-ios-material="sheet"],.ap-popover[data-ios-surface="floor"],.ap-keyboard'))return true;
    return el.matches('[data-testid="glass"],[data-testid="glass-clear"]') &&
      el.dataset.iosTinted!=='true' && !el.closest('.pg-sheet') &&
      !!el.closest('#mobile');
  }
  const active = new Map();
  const pool = new Map();
  function release(el) {
    const key = active.get(el);
    if (!key) return;
    const entry = pool.get(key) || { uses: 0 };
    samplers.get(el)?.();
    samplers.delete(el);
    if (--entry.uses === 0) {
      entry.filter?.remove();
      pool.delete(key);
    }
    active.set(el, null);
    el.style.removeProperty('--ios-lens');
    delete el.dataset.iosSampled;
    drawn.delete(el);
  }
  function apply(el) {
    if (!active.has(el)) return;
    const map=software&&sampleMap(el);
    if (reduced.matches || (!skia && !filters && !map && !(software && el.matches('.ap-tabs')))) return release(el);
    const css = getComputedStyle(el);
    const requested =
      el.dataset.iosMaterial ||
      { 'glass-clear': 'clear', 'glass-tabs': 'bar' }[el.dataset.testid] ||
      'regular';
    const kind = ['bar', 'clear', 'sheet', 'lens'].includes(requested) ? requested : 'regular';
    const width = el.offsetWidth,
      height = el.offsetHeight;
    const radius = Math.round(Math.min(parseFloat(css.borderTopLeftRadius), width / 2, height / 2));
    // Long picker menus can be taller than the expanded map legend. Allow
    // narrow lists to use the same texture budget, including after resize.
    const compact = height <= 210 || (height <= 420 && width <= 600) ||
      (height <= 900 && width * height <= 600 * 420 && el.matches('.ap-choice-list'));
    if (!(radius >= 5) || !width || !height || width > 1200 || (!compact && kind !== 'sheet'))
      return release(el);
    const isDark = css.getPropertyValue('--ios-dark').trim() === '1';
    const frost = clamp(parseFloat(css.getPropertyValue('--ios-frost')) || 0, 0, 26);
    const surface=el.classList.contains('ap-keyboard') ? 'keyboard' :
      el.dataset.iosSurface || (kind==='sheet' && el.closest('[data-floating=true]') ? 'floating' : kind);
    const key = [width, kind === 'sheet' ? 0 : height, radius, kind, frost, +isDark,surface].join('-');
    if (active.get(el) === key){
      if(map)backing?.schedule();
      return;
    }
    release(el);
    if (skia) {
      active.set(el, key);
      drawn.set(el, { kind, radius, frost, dark: isDark, surface, tone: materialTone(kind, isDark, surface) });
      el.style.setProperty('--ios-lens', 'opacity(1)');
      el.dataset.iosSampled = 'true';
      return;
    }
    let entry = pool.get(key);
    if (!entry) {
      // Excess controls keep the CSS material. Detached and resized views
      // give up their filters so long browsing sessions stay bounded.
      if (pool.size >= 48) return;
      const filter = makeFilter('apppath-glass-' + key, width, height, radius, kind, frost, isDark,surface);
      defs.append(filter);
      entry = { filter, uses: 0 };
      pool.set(key, entry);
    }
    entry.uses++;
    active.set(el, key);
    if(software){
      if(map)backing??=mapBacking();
      samplers.set(el,sampleBackdrop(el,entry.filter,isDark,map?backing:undefined));
      return;
    }
    el.style.setProperty('--ios-lens', 'url("#' + entry.filter.id + '")');
    el.dataset.iosSampled = 'true';
  }
  const resize = new ResizeObserver((entries) => {
    for (const { target } of entries) apply(target);
  });
  function attach(el) {
    if (active.has(el)) return;
    active.set(el, null);
    resize.observe(el);
  }
  function visit(el, callback) {
    if (el.nodeType !== Node.ELEMENT_NODE || el === defs) return;
    if (el.matches(hosts)) callback(el);
    el.querySelectorAll(hosts).forEach(callback);
  }
  function detach(el) {
    resize.unobserve(el);
    release(el);
    active.delete(el);
  }
  function update() {
    for (const el of active.keys()) apply(el);
  }
  const observer = new MutationObserver((changes) => {
    for (const change of changes) {
      const el = change.target;
      if (el === defs) continue;
      if (change.type === 'attributes') {
        if (active.has(el) && !el.matches(hosts)) detach(el);
        visit(el, (node) => (active.has(node) ? apply(node) : attach(node)));
      } else {
        for (const child of change.removedNodes) if (!child.isConnected) visit(child, detach);
        for (const child of change.addedNodes) if (child.isConnected) visit(child, attach);
      }
    }
  });
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['data-appearance', 'data-ios-material', 'data-ios-density', 'data-ios-surface','data-floating','data-testid'],
  });
  visit(root, attach);
  dark.addEventListener('change', update);
  reduced.addEventListener('change', update);

  // Follow contact without taking capture from the app's gestures.
  let pressed, pointer, lens;
  function contact(event) {
    if (!event.isPrimary || reduced.matches) return;
    if (event.type === 'pointerdown') {
      if (event.button !== 0) return;
      releaseTouch();
      const target = event.target.closest?.(hosts);
      if (!target) return;
      // Some renderers put the moving selector inside their bar. Open
      // a clear aperture through its backdrop while the finger is down.
      if (target.dataset.iosMaterial === 'bar') lens = target.querySelector('[data-ios-material="lens"]');
      if (!lens && target.dataset.iosInteractive !== 'true') return;
      pointer = event.pointerId;
      pressed = target;
      if (lens) pressed.dataset.iosAperture = 'true';
      else pressed.dataset.iosPressed = 'true';
    }
    if (event.pointerId !== pointer || !pressed) return;
    const rect = pressed.getBoundingClientRect();
    const x = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    if (lens) {
      const width = pressed.clientWidth,
        slot = lens.offsetWidth;
      const inset = (width - lens.parentElement.clientWidth) / 2;
      const offset = clamp(width * x - inset - slot / 2, 0, width - 2 * inset - slot);
      pressed.style.setProperty('--ios-slot', slot + 'px');
      pressed.style.setProperty('--ios-offset', offset + 'px');
      pressed.style.setProperty('--ios-cap', lens.offsetHeight + 'px');
      pressed.style.setProperty('--ios-inset', inset + 'px');
    } else {
      pressed.style.setProperty('--ios-x', x * 100 + '%');
      pressed.style.setProperty(
        '--ios-y',
        clamp((100 * (event.clientY - rect.top)) / rect.height, 0, 100) + '%',
      );
    }
  }
  function releaseTouch(event) {
    // A pointer down can move keyboard focus and blur another control.
    if (event?.type === 'blur' && event.target !== window) return;
    if (event?.pointerId != null && event.pointerId !== pointer) return;
    if (pressed) {
      delete pressed.dataset.iosPressed;
      delete pressed.dataset.iosAperture;
    }
    pressed = pointer = lens = undefined;
  }
  const events = {
    pointerdown: contact,
    pointermove: contact,
    pointerup: releaseTouch,
    pointercancel: releaseTouch,
    blur: releaseTouch,
  };
  for (const [name, handler] of Object.entries(events))
    window.addEventListener(name, handler, { capture: true, passive: true });

  installed = () => {
    for (const [name, handler] of Object.entries(events)) window.removeEventListener(name, handler, true);
    reduced.removeEventListener('change', update);
    dark.removeEventListener('change', update);
    observer.disconnect();
    resize.disconnect();
    releaseTouch();
    for (const el of active.keys()) release(el);
    backing?.stop();
    active.clear();
    defs.remove();
    installed = undefined;
  };
  return installed;
}
