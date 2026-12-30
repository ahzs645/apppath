// Reads computed CSS into the few values the painter needs. The strings which
// repeat across elements (shadows, gradients) are parsed once.
import { parseColor } from './graphics.js';

const px = (value) => parseFloat(value) || 0;
function memo(parse) {
  const cache = new Map();
  return (text) => {
    let value = cache.get(text);
    if (value === undefined) {
      if (cache.size > 1000) cache.clear();
      cache.set(text, (value = parse(text)));
    }
    return value;
  };
}
// Splits at the top level only, so a comma inside rgb() stays.
export function split(text, separator = ',') {
  const parts = [];
  let depth = 0,
    start = 0,
    quote = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (!depth && ch === separator) {
      if (separator !== ' ' || i > start) parts.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  if (start < text.length) parts.push(text.slice(start).trim());
  return parts;
}

export const parseShadows = memo((text) => {
  if (!text || text === 'none') return [];
  return split(text).map((shadow) => {
    const color = shadow.match(/^(?:[a-z-]+\([^)]*\)|#\w+|[a-z]+)/i)[0];
    const [x = 0, y = 0, blur = 0, spread = 0] = (
      shadow.slice(color.length).match(/-?[\d.]+(?:e-?\d+)?px/g) || []
    ).map(parseFloat);
    return { color: parseColor(color), x, y, blur, spread, inset: /\binset\b/.test(shadow) };
  });
});

const isColor = (text) => /^(#|rgb|hsl|color|ok|lab|lch|transparent|white|black|currentcolor)/i.test(text);
function parseStops(parts) {
  const stops = [];
  for (const part of parts) {
    const words = split(part, ' ');
    const color = words.find(isColor);
    if (!color) continue; // An interpolation hint. None are used.
    const at = words.filter((word) => word !== color);
    if (!at.length) stops.push({ color: parseColor(color), at: null });
    for (const position of at) stops.push({ color: parseColor(color), at: position });
  }
  return stops;
}
export const parseImage = memo((text) => {
  if (!text || text === 'none') return null;
  const url = text.match(/^url\((["']?)([\s\S]*)\1\)$/);
  if (url) return { kind: 'url', url: url[2].replace(/\\(["'()\\])/g, '$1') };
  const gradient = text.match(/^(repeating-)?(linear|radial|conic)-gradient\(([\s\S]*)\)$/);
  if (!gradient) return null;
  const parts = split(gradient[3]);
  const first = isColor(parts[0]) ? '' : parts.shift();
  return { kind: gradient[2], repeating: !!gradient[1], shape: first, stops: parseStops(parts) };
});

// A length, a percentage or the sum of both, which is how CSS serialises
// `right 4px` or calc().
export function resolve(text, whole) {
  if (!text || text === 'auto') return NaN;
  if (text.startsWith('calc(')) {
    let total = 0;
    for (const [, sign, number, unit] of text.slice(5, -1).matchAll(/([+-]?)\s*(-?[\d.]+(?:e-?\d+)?)(px|%)/g))
      total += (sign === '-' ? -1 : 1) * number * (unit === '%' ? whole / 100 : 1);
    return total;
  }
  const number = parseFloat(text);
  return text.endsWith('%') ? (number * whole) / 100 : number;
}

export const parseFilter = memo((text) => {
  if (!text || text === 'none') return null;
  const list = [];
  for (const part of split(text, ' ')) {
    const match = part.match(/^([a-z-]+)\(([\s\S]*)\)$/);
    if (!match) continue;
    const [, name, value] = match;
    if (name === 'blur') {
      if (px(value)) list.push({ name, value: px(value) });
    } else if (name === 'drop-shadow') list.push({ name, shadow: parseShadows(value)[0] });
    else if (name !== 'url') {
      const amount = value.endsWith('%') ? parseFloat(value) / 100 : parseFloat(value);
      if (name === 'hue-rotate' || name === 'opacity' ? amount !== (name === 'opacity' ? 1 : 0) : true)
        list.push({ name, value: amount });
    }
  }
  return list.length ? list : null;
});

const layers = (image, size, position, repeat, clip, origin, composite) => {
  const images = split(image).map(parseImage);
  if (!images.some(Boolean)) return null;
  const sizes = split(size),
    positions = split(position),
    repeats = split(repeat);
  const clips = split(clip),
    origins = split(origin),
    composites = split(composite || 'add');
  return images.map((value, i) => ({
    image: value,
    size: sizes[i % sizes.length].split(/ (?![^(]*\))/),
    position: positions[i % positions.length].split(/ (?![^(]*\))/),
    repeat: repeats[i % repeats.length],
    clip: clips[i % clips.length],
    origin: origins[i % origins.length],
    composite: composites[i % composites.length],
  }));
};

// The upper left 2 × 2 of translate, rotate, scale and transform together.
function linear(css) {
  const { transform, rotate, scale } = css;
  if (transform === 'none' && (rotate === 'none' || !rotate) && (scale === 'none' || !scale)) return null;
  let m = [1, 0, 0, 1];
  if (transform !== 'none') {
    const v = transform
      .slice(transform.indexOf('(') + 1, -1)
      .split(',')
      .map(Number);
    m = transform.startsWith('matrix3d') ? [v[0], v[1], v[4], v[5]] : v.slice(0, 4);
  }
  if (scale && scale !== 'none') {
    const [x, y = x] = scale.split(' ').map(Number);
    m = [m[0] * x, m[1] * y, m[2] * x, m[3] * y];
  }
  if (rotate && rotate !== 'none') {
    const angle = (parseFloat(rotate) * Math.PI) / 180,
      c = Math.cos(angle),
      s = Math.sin(angle);
    m = [c * m[0] - s * m[1], s * m[0] + c * m[1], c * m[2] - s * m[3], s * m[2] + c * m[3]];
  }
  return m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1 ? null : m;
}

const sides = ['Top', 'Right', 'Bottom', 'Left'];
const corners = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'];
export function readStyle(css, page) {
  const s = { display: css.display };
  if (s.display === 'none') return s;
  s.visible = css.visibility === 'visible';
  s.position = css.position;
  s.z = css.zIndex === 'auto' ? null : +css.zIndex;
  // The page is transparent only so that its canvas shows instead.
  s.opacity = page ? 1 : +css.opacity;
  s.linear = linear(css);
  s.filter = parseFilter(css.filter);
  s.backdrop = parseFilter(css.backdropFilter || css.webkitBackdropFilter);
  s.blend = css.mixBlendMode === 'normal' ? null : css.mixBlendMode;
  s.clipPath = css.clipPath === 'none' ? null : css.clipPath;
  s.clipped = css.clip && css.clip !== 'auto';
  const mask = css.maskImage || css.webkitMaskImage;
  s.mask =
    !page && mask && mask !== 'none'
      ? layers(
          mask,
          css.maskSize,
          css.maskPosition,
          css.maskRepeat,
          css.maskClip || 'border-box',
          css.maskOrigin || 'border-box',
          css.maskComposite,
        )
      : null;
  // Two opaque layers which merely fill the box hide nothing.
  s.stacks =
    s.z !== null ||
    s.opacity < 1 ||
    !!(s.filter || s.backdrop || s.blend || s.clipPath || s.mask) ||
    s.position === 'fixed' ||
    s.position === 'sticky' ||
    css.isolation === 'isolate' ||
    css.transform !== 'none' ||
    (css.translate && css.translate !== 'none') ||
    !!s.linear ||
    /transform|opacity|filter/.test(css.willChange);
  s.clipX = css.overflowX !== 'visible';
  s.clipY = css.overflowY !== 'visible';
  s.radii = corners.map((corner) => css['border' + corner + 'Radius']);
  if (s.radii.every((radius) => radius === '0px')) s.radii = null;
  const background = parseColor(css.backgroundColor);
  s.background = background[3] ? background : null;
  s.images =
    css.backgroundImage === 'none'
      ? null
      : layers(
          css.backgroundImage,
          css.backgroundSize,
          css.backgroundPosition,
          css.backgroundRepeat,
          css.backgroundClip,
          css.backgroundOrigin,
        );
  s.backgroundClip = css.backgroundClip;
  s.border = sides.map((side) => px(css['border' + side + 'Width']));
  if (s.border.some(Boolean)) {
    s.borderColor = sides.map((side) => parseColor(css['border' + side + 'Color']));
    s.borderStyle = sides.map((side) => css['border' + side + 'Style']);
  } else s.border = null;
  s.shadows = parseShadows(css.boxShadow);
  s.outline =
    css.outlineStyle === 'none' || !px(css.outlineWidth)
      ? null
      : {
          width: css.outlineStyle === 'auto' ? Math.max(2, px(css.outlineWidth)) : px(css.outlineWidth),
          offset: px(css.outlineOffset),
          color: parseColor(css.outlineColor),
        };
  s.css = css;
  return s;
}

// Only elements with text of their own need these.
export function readText(css) {
  const tabular = /tabular-nums/.test(css.fontVariantNumeric);
  const color = parseColor(css.webkitTextFillColor || css.color);
  return {
    tail: css.textRendering === 'geometricprecision' ? 'g' : '',
    font: css.fontStyle + ' ' + css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily,
    size: px(css.fontSize),
    spacing: css.letterSpacing === 'normal' ? 0 : px(css.letterSpacing),
    tabular,
    color,
    transform: css.textTransform,
    space: css.whiteSpaceCollapse || (/^pre/.test(css.whiteSpace) ? 'preserve' : 'collapse'),
    shadows: parseShadows(css.textShadow),
    line:
      css.textDecorationLine === 'none'
        ? null
        : { kind: css.textDecorationLine, color: parseColor(css.textDecorationColor) },
    align: css.textAlign,
    rtl: css.direction === 'rtl',
  };
}
export { px };
