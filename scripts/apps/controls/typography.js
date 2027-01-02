// The mobile host and the Swift player ship in separate bundles. Keep one
// face set per document and finish loading it before Swift measures text.
const key = Symbol.for('apppath.mobile.typography');
const system = '-apple-system, BlinkMacSystemFont, system-ui, sans-serif';
const numeric = '"AppPath UI Digits"';
const variable = 'var(--app-font, ' + system + ')';

// The WOFF2 faces include optical sizes and pair kerning, but no CoreText
// tracking table. Interpolate between text and display sizes. The 15, 17
// and 28pt values were checked against the captured 2x UI, including the
// same word in both the navigation bar and the large heading.
const tracking = [
  [10, 0.12],
  [11, 0.06],
  [12, 0],
  [13, -0.08],
  [14, -0.15],
  [15, -0.23],
  [16, -0.32],
  [17, -0.43],
  [19, -0.49],
  [20, -0.45],
  [22, -0.26],
  [24, 0.07],
  [28, 0.32],
  [34, 0.4],
  [48, 0.3],
  [96, 0],
];

// Mean advance deltas in px per glyph for Inter's standard variable face,
// at regular and bold, measured over 26 labels from the apps and reference.
const interAdjustment = [
  [10, -0.04, 0.14],
  [14, -0.05, 0.19],
  [17, 0.06, 0.31],
  [19, 0.05, 0.32],
  [24, -0.66, -0.32],
  [28, -0.8, -0.45],
  [32, -0.62, -0.32],
  [40, -0.77, -0.4],
];

function sample(rows, size, column = 1) {
  if (size <= rows[0][0]) return rows[0][column];
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1],
      b = rows[i];
    if (size <= b[0]) return a[column] + ((b[column] - a[column]) * (size - a[0])) / (b[0] - a[0]);
  }
  return rows[rows.length - 1][column];
}

export function letterSpacing(size, weight = 400) {
  const face = window[key]?.face;
  if (face === 'native' || face === 'system') return 0;
  let amount = sample(tracking, size);
  if (face === 'inter') {
    const regular = sample(interAdjustment, size);
    const bold = sample(interAdjustment, size, 2);
    amount += regular + (bold - regular) * Math.max(0, Math.min(1, (weight - 400) / 300));
  }
  return Math.round(amount * 1000) / 1000;
}

/** Other letters than the phone's own, such as those of a pack. Without a file, the phone's own again. */
export async function useLetters(file, apple) {
  const state = window[key];
  if (!state) return;
  await state.ready;
  state.usual ??= { face: state.face, family: state.family };
  const face = file && (await new FontFace('AppPath Letters', file, { weight: '1 1000' }).load());
  if (state.letters) document.fonts.delete(state.letters);
  state.fonts = state.fonts.filter((one) => one !== state.letters);
  state.letters = face;
  if (face) {
    document.fonts.add(face);
    state.fonts.push(face);
  }
  // Apple's file needs the spaces of CoreText. Another font is as its maker drew it.
  Object.assign(
    state,
    face ? { face: apple ? 'sf-pro' : 'system', family: '"AppPath Letters", ' + system } : state.usual,
  );
  const page = document.documentElement;
  page.style.setProperty('--app-font', state.family);
  page.style.setProperty('--app-text-spacing', letterSpacing(17) + 'px');
  page.dataset.appFont = face ? 'pack' : state.face;
}

export function labelStyle(style, flatten, scale = 1) {
  const state = window[key];
  if (!state) return style;
  const flat = flatten(style) || {};
  if (flat.fontFamily && flat.fontFamily !== 'System') return style;
  const size = flat.fontSize;
  const type = { fontFamily: variable };
  // An unstyled nested Text inherits from its parent. Explicit spacing and
  // heights from the app win, including a deliberate zero.
  if (Number.isFinite(size)) {
    const weight = flat.fontWeight === 'bold' ? 700 : Number(flat.fontWeight) || 400;
    if (flat.letterSpacing == null) type.letterSpacing = letterSpacing(size, weight) * scale;
    else if (scale !== 1 && Number.isFinite(flat.letterSpacing)) type.letterSpacing = flat.letterSpacing * scale;
    if (scale !== 1) type.fontSize = size * scale;
    if (flat.lineHeight == null && state.face !== 'system') {
      // SF Pro's ascent + descent is 2444/2048 em. UILabel rounds the
      // resulting line to a device pixel in the two-times phone frame.
      type.lineHeight = Math.ceil(size * (2444 / 2048) * 2) / 2;
    }
  }
  return [style, type];
}

export function labelContext(canvas, css) {
  const ctx = canvas.getContext('2d');
  const state = window[key];
  if (!state) return ctx;
  const label = {
    digits: css.fontVariantNumeric?.includes('tabular-nums'),
    // Chromium serializes an explicit 0px as "normal". Preserve the DOM's
    // zero advance adjustment when measuring and drawing this label.
    spacing: css.letterSpacing === 'normal' ? 0 : parseFloat(css.letterSpacing),
    italic: css.fontStyle === 'italic',
    size: parseFloat(css.fontSize),
    weight: Number(css.fontWeight),
    family: css.fontFamily,
  };
  state.labels.set(ctx, label);
  // The Swift bridge synchronously measures the same label with its shared
  // scratch context, then draws with this one. Keep explicit tracking and
  // tabular numerals identical across those calls. A layout that returns
  // early (e.g. a long paragraph) may not issue a paint.
  state.activeLabel = label;
  queueMicrotask(() => {
    if (state.activeLabel === label) state.activeLabel = null;
  });
  return ctx;
}

// UIKitWeb's DisplayListEncoder encodes a font as CSS followed by optional
// |tracking|t<digitRatio>. Preserve its tabular fallback for native fonts.
// A loaded OpenType face can use true tabular glyphs even in Canvas2D.
const systemFont =
  /^(italic )?(\d+) ([\d.]+)px -apple-system, BlinkMacSystemFont, system-ui, 'Segoe UI', Roboto, sans-serif(?:\|(-?[\d.]+)(\|t[\d.]+)?)?$/;
function fontFor(state, value, label) {
  const match = systemFont.exec(value);
  if (!match) return value;
  const [, italic, weight, raw, kern, fixed] = match;
  const size = Number(raw);
  const width = label?.weight || Number(weight);
  const space = Number.isFinite(label?.spacing)
    ? (label.spacing * size) / label.size
    : letterSpacing(size, width);
  const spacing = space + (Number(kern) || 0);
  const digits = (fixed || label?.digits) && state.digits;
  let family = label?.family || state.family;
  if (digits) family = numeric + ', ' + family;
  const face = (italic || label?.italic ? 'italic ' : '') + width + ' ' + raw + 'px ' + family;
  return face + '|' + spacing + (!digits && fixed ? fixed : '');
}

// Adapt the measure and paint calls together. This leaves the UIKit layout
// engine, display lists, event routing and browser canvas prototypes intact.
// The optional WebGL painter wraps the 2D painter after Swift starts.
function adaptPainter(state, bridge) {
  if (!bridge?.measure || !bridge?.paint || state.bridges.has(bridge)) return;
  state.bridges.add(bridge);
  const measure = bridge.measure;
  bridge.measure = function (ctx, font, text) {
    const adapted = fontFor(state, font, state.activeLabel);
    if ('textRendering' in ctx) ctx.textRendering = 'geometricPrecision';
    const advance = measure.call(this, ctx, adapted, text);
    if ('letterSpacing' in ctx || adapted === font) return advance;
    return advance + (Number(adapted.split('|')[1]) || 0) * Array.from(text).length;
  };
  const converted = new WeakSet();
  const wrap = (paint) =>
    function (ctx, ops, strings, ...rest) {
      state.activeLabel = null;
      if (!converted.has(strings)) {
        const label = state.labels.get(ctx);
        if ('textRendering' in ctx) ctx.textRendering = 'geometricPrecision';
        strings = strings.map((value) => fontFor(state, value, label));
        converted.add(strings);
      }
      return paint.call(this, ctx, ops, strings, ...rest);
    };
  let paint = wrap(bridge.paint);
  Object.defineProperty(bridge, 'paint', {
    configurable: true,
    enumerable: true,
    get: () => paint,
    set: (next) => {
      paint = wrap(next);
    },
  });
  bridge.forgetMeasurements?.();
}

function attachPainter(state) {
  if (window.__swiftuiweb) return adaptPainter(state, window.__swiftuiweb);
  // PainterScript publishes its API synchronously on the first Swift frame.
  // Install once and yield the property to UIKitWeb's own WebGL installer.
  Object.defineProperty(window, '__swiftuiweb', {
    configurable: true,
    set(bridge) {
      Object.defineProperty(window, '__swiftuiweb', {
        value: bridge,
        writable: true,
        enumerable: true,
        configurable: true,
      });
      adaptPainter(state, bridge);
    },
  });
}

// WebKit on Linux can report Macintosh in the user agent while the system
// font is unavailable. Decide once for both the request and registration.
export function hasAppleSystemFont() {
  return /^(Mac|iP)/.test(navigator.platform) || CSS.supports('font', '-apple-system-body');
}

async function loadFaces(state, { primary, fallback, substitute }) {
  const register = async (family, bytes, features = {}) => {
    if (!bytes || !window.FontFace || !document.fonts) return false;
    try {
      const face = await new FontFace(family, bytes, { weight: '1 1000', ...features }).load();
      document.fonts.add(face);
      state.fonts.push(face);
      return true;
    } catch {
      return false;
    }
  };
  const [grade, boot] = await Promise.all([
    register('AppPath SF Pro', primary),
    register('AppPath SF Pro Boot', fallback),
  ]);
  if (grade || boot) {
    state.face = 'sf-pro';
    state.family = '"AppPath SF Pro", "AppPath SF Pro Boot", ' + system;
  } else if (hasAppleSystemFont()) {
    state.face = 'native';
  } else if (await register('AppPath Inter', substitute, { weight: '100 900' })) {
    state.face = 'inter';
    state.family = '"AppPath Inter", ' + system;
  }
  const face = grade ? primary : state.face === 'inter' ? substitute : null;
  state.digits = await register('AppPath UI Digits', face, { featureSettings: '"tnum" 1' });
  document.documentElement.style.setProperty('--app-font', state.family);
  document.documentElement.dataset.appFont = state.face;
  document.documentElement.style.setProperty('--app-text-spacing', letterSpacing(17) + 'px');
  attachPainter(state);
  return state.face;
}

export function installTypography(options = {}) {
  if (window[key]) return window[key].ready;
  const state = (window[key] = {
    fonts: [],
    face: 'system',
    family: system,
    labels: new WeakMap(),
    bridges: new WeakSet(),
  });
  state.ready = loadFaces(state, options);
  return state.ready;
}

// Only used for the app's own sandboxed Expo DOM documents. Keep widget CSS,
// map labels and web links independent of the outer app's typography.
export function styleWidget(doc) {
  const state = window[key];
  if (!state || !doc?.documentElement) return;
  for (const face of state.fonts) doc.fonts?.add(face);
  doc.documentElement.style.setProperty('--app-font', state.family);
  doc.documentElement.style.fontFamily = variable;
  const style = doc.createElement('style');
  style.textContent = ':where(button,input,textarea,select){font-family:var(--app-font)}';
  doc.head.append(style);
}
