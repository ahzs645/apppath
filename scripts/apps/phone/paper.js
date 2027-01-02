// The rules of the wallpapers: what one is made of, and the colours of its gradients.
// A wallpaper is a pair: a picture for the lock screen, its clock, and what the home
// screen does with it. posters.jsx lets you change them.

const partsOf = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const hexOf = (parts) =>
  '#' +
  parts
    .map((n) =>
      Math.max(0, Math.min(255, Math.round(n)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
/** Hue from 0 to 360, and how strong and how light it is, from 0 to 1. */
export function hslOf(hex) {
  const [r, g, b] = partsOf(hex).map((n) => n / 255);
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
  const [range, light] = [most - least, (most + least) / 2];
  if (!range) return [0, 0, light];
  const sixth =
    most === r ? ((g - b) / range + 6) % 6 : most === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return [sixth * 60, range / (1 - Math.abs(2 * light - 1)), light];
}
export function hexOfHsl([hue, strength, light]) {
  const [s, l] = [strength, light].map((n) => Math.max(0, Math.min(1, n)));
  const reach = s * Math.min(l, 1 - l);
  const part = (n) => {
    const k = (n + (((hue % 360) + 360) % 360) / 30) % 12;
    return 255 * (l - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return hexOf([part(0), part(8), part(4)]);
}
export const mix = (from, to, part) => {
  const [a, b] = [partsOf(from), partsOf(to)];
  return hexOf(a.map((n, i) => n + (b[i] - n) * part));
};

// OKLCH: how light a colour looks, how strong it is, and its hue. Björn Ottosson's figures.
const toLight = (n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4);
const fromLight = (n) => (n <= 0.0031308 ? n * 12.92 : 1.055 * n ** (1 / 2.4) - 0.055);
function lchOf(hex) {
  const [r, g, b] = partsOf(hex).map((n) => toLight(n / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const red = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const yellow = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    Math.hypot(red, yellow),
    (Math.atan2(yellow, red) * 180) / Math.PI,
  ];
}
function hexOfLch([light, strength, hue]) {
  const red = strength * Math.cos((hue * Math.PI) / 180);
  const yellow = strength * Math.sin((hue * Math.PI) / 180);
  const at = Math.max(0, Math.min(1, light));
  const l = (at + 0.3963377774 * red + 0.2158037573 * yellow) ** 3;
  const m = (at - 0.1055613458 * red - 0.0638541728 * yellow) ** 3;
  const s = (at - 0.0894841775 * red - 1.291485548 * yellow) ** 3;
  return hexOf(
    [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ].map((n) => 255 * fromLight(Math.max(0, n))),
  );
}
/**
 * What each treatment does at the top and at the bottom: more or less light, times as
 * strong, and degrees of hue. Fitted to a blue and an orange wallpaper of iOS 27.2 in
 * the Simulator. Apple's own rule is not known.
 */
// prettier-ignore
const ends = {
  vibrant: [[0.03, 0.92, -40], [-0.01, 1.1, 27]],
  tone: [[0.055, 0.72, 0], [-0.27, 1.2, 1]],
  deep: [[-0.27, 1.3, 42], [-0.41, 1.2, -6]],
  vapour: [[-0.21, 0.42, 93], [-0.02, 0.39, 57]],
  bright: [[0.095, 0.63, 60], [-0.13, 1.8, -10]],
};
/** The styles that each kind of picture can have, the usual one first. */
export const styles = {
  colour: {
    vibrant: 'Vibrant',
    tone: 'Tone',
    deep: 'Deep',
    vapour: 'Vapour',
    bright: 'Bright',
    solid: 'Solid',
  },
  emoji: {
    medium: 'Medium Grid',
    small: 'Small Grid',
    large: 'Large Grid',
    rings: 'Rings',
    spiral: 'Spiral',
  },
  scene: { natural: 'Natural', mono: 'Black & White' },
  photo: { natural: 'Natural', mono: 'Black & White' },
};
/** The next style to one side, or the same one at the end. */
export function styleBeside({ kind, style }, way) {
  const all = Object.keys(styles[kind]);
  return all[all.indexOf(style ?? all[0]) + way] ?? style ?? all[0];
}
export function endsOf(colour, style) {
  if (!ends[style]) return [colour, colour];
  const [light, strength, hue] = lchOf(colour);
  return ends[style].map(([more, times, turn]) => hexOfLch([light + more, strength * times, hue + turn]));
}
export function gradientOf(colour, style) {
  const [top, bottom] = endsOf(colour, style);
  return `linear-gradient(${top}, ${colour} 27%, ${colour} 45%, ${bottom})`;
}
/** A swatch made lighter, down to white at 0, or stronger, up to 1. */
export function shade(colour, level) {
  if (level <= 0.5) return mix('#ffffff', colour, level * 2);
  const [h, s, l] = hslOf(colour);
  return mix(colour, hexOfHsl([h, s ? 1 : 0, l * 0.62]), level * 2 - 1);
}

// prettier-ignore
export const swatches = [
  ['#52d6fc', 'Sky blue'], ['#74a7ff', 'Blue'], ['#b18cfe', 'Violet'], ['#d357fe', 'Purple'], ['#ee719e', 'Pink'], ['#ff8e81', 'Red'],
  ['#ffa57d', 'Coral'], ['#ffc678', 'Orange'], ['#ffd977', 'Amber'], ['#fff994', 'Yellow'], ['#e9f28f', 'Lime'], ['#b1dd8b', 'Green'],
  ['#b1c3aa', 'Grey green'], ['#9eb7bd', 'Grey blue'], ['#b8a7b7', 'Mauve'], ['#b9b2a7', 'Sand'], ['#ffffff', 'White'], ['#000000', 'Black'],
];
/** Colours for the clock. The first goes with the wallpaper. */
// prettier-ignore
export const clockColours = [
  ['auto', 'With the wallpaper'], ['#ffffff', 'White'], ['#91e5fd', 'Cyan'], ['#b4cfff', 'Blue'], ['#dccbff', 'Lilac'], ['#e496fe', 'Purple'],
  ['#ffa3b8', 'Pink'], ['#ffe1b7', 'Peach'], ['#ffebb7', 'Amber'], ['#fffdd4', 'Yellow'], ['#f4f9c8', 'Lime'], ['#d2ebbc', 'Green'],
];
/** Free or already installed letters. Apple's clock faces are not here. */
export const clockFonts = {
  system: ['var(--app-font, system-ui)', 'Usual'],
  rounded: ['ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Varela Round", system-ui', 'Rounded'],
  serif: ['ui-serif, "New York", Georgia, "Noto Serif", serif', 'Serif'],
  slab: ['Rockwell, "Roboto Slab", "Courier Prime", "American Typewriter", serif', 'Slab'],
  mono: ['ui-monospace, "SF Mono", Menlo, "Roboto Mono", monospace', 'Monospaced'],
};
export const usualClock = { font: 'system', weight: 600, colour: 'auto', solid: false };
/** The letters of the clock on a wallpaper, as a style. */
export function clockStyle({ art, clock }) {
  const own = { ...usualClock, ...clock };
  const base = baseOf(art);
  let colour = own.colour;
  // A light tint of the colour behind it, nearer to the yellow, cyan or magenta beside it,
  // as on iOS. It is dark where that colour is nearly white.
  if (colour === 'auto') {
    const [h, s, l] = base ? hslOf(base) : [0, 0, 0];
    const bright = Math.round((h - 60) / 120) * 120 + 60;
    const way = Math.max(-22, Math.min(22, bright - h));
    colour = !s || l < 0.03 ? '#ffffff' : hexOfHsl([h + way, s * 0.95, l > 0.89 ? 0.3 : 0.84]);
    if (base && !s && l > 0.89) colour = '#3a3a3c';
  }
  return {
    fontFamily: (clockFonts[own.font] || clockFonts.system)[0],
    fontWeight: own.weight,
    color: own.solid ? colour : `color-mix(in srgb, ${colour} 90%, transparent)`,
  };
}

/** The one colour that a picture is made on, if it has one. */
export const baseOf = (art) => (['colour', 'emoji'].includes(art.kind) ? art.colour : undefined);
/** Whether white letters would be lost on it. */
export const isLight = (art) => hslOf(baseOf(art) || '#000000')[2] > 0.8;
export const keyOf = (art) => [art.kind, art.scene ?? art.photo ?? art.emoji, art.colour, art.style].join();
/** The picture of the home screen. */
export function homeArt({ art, home }) {
  if (home?.kind === 'colour') return { kind: 'colour', colour: home.colour, style: 'solid' };
  if (home?.kind === 'gradient') return { kind: 'colour', colour: home.colour, style: 'vibrant' };
  if (home?.kind === 'photo' && home.photo) return { kind: 'photo', photo: home.photo };
  return art;
}
/** Only a picture can be out of focus. One colour has nothing to blur. */
export const canBlur = (paper) => homeArt(paper).kind !== 'colour';

const named = (id, art) => ({ id, art, clock: usualClock, home: { kind: 'pair', blur: false } });
export const newPaper = (art) => named(crypto.randomUUID(), art);
export const usualPapers = () => [named('first', { kind: 'scene', scene: 'dusk' })];
/** What an older visit saved as one name: a scene, or "photo:" and its id. */
export const fromName = (name) => [
  named(
    'first',
    name.startsWith('photo:') ? { kind: 'photo', photo: name.slice(6) } : { kind: 'scene', scene: name },
  ),
];
export const paperOf = ({ papers, paper }) => papers.find(({ id }) => id === paper) || papers[0];
/** With a changed or new wallpaper, which is then the one in use. */
export const withPaper = ({ papers }, next) => ({
  papers: papers.some(({ id }) => id === next.id)
    ? papers.map((one) => (one.id === next.id ? next : one))
    : [...papers, next],
  paper: next.id,
});
/** One stays, whatever is deleted. The one before it comes in its place. */
export function withoutPaper(state, id) {
  const { papers } = state;
  if (papers.length < 2) return { papers, paper: paperOf(state).id };
  const at = papers.findIndex((one) => one.id === id);
  const left = papers.filter((one) => one.id !== id);
  const now = paperOf(state).id;
  return { papers: left, paper: now === id ? left[Math.max(0, at - 1)].id : now };
}

export const kindNames = { scene: 'Collections', photo: 'Photos', colour: 'Colour', emoji: 'Emoji' };
/** What the gallery offers, beside your photos. */
export const offers = {
  emoji: [
    ['😀', '#f2cd2c', 'medium'],
    ['🐝☁️', '#d5f4fd', 'medium'],
    ['🐠🐡🪸', '#3ea7c4', 'small'],
    ['🌸🌼', '#e86fa0', 'rings'],
    ['🍋🍉', '#a8dd7f', 'spiral'],
  ].map(([emoji, colour, style]) => ({ kind: 'emoji', emoji, colour, style })),
  colour: [
    ['#74a7ff', 'bright'],
    ['#52d6fc', 'tone'],
    ['#74a7ff', 'vibrant'],
    ['#d357fe', 'deep'],
    ['#ffa57d', 'vibrant'],
    ['#b1dd8b', 'vapour'],
    ['#000000', 'solid'],
  ].map(([colour, style]) => ({ kind: 'colour', colour, style })),
};
