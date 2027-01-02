// Draws a symbol of a pack as SVG, for the phones that are made of web pages. The engine for Swift
// reads the same bytes in `crates/symbols/src/pack.rs`. See PACKS.md.

// How much of the drawings for ultralight, regular and black each weight has.
const mixes = {
  100: [1, 0, 0],
  200: [0.7742, 0.2258, 0],
  300: [0.3333, 0.6667, 0],
  400: [0, 1, 0],
  500: [0, 0.82, 0.18],
  600: [0, 0.682, 0.318],
  700: [0, 0.5, 0.5],
  800: [0, 0.236, 0.764],
  900: [0, 0, 1],
};
// The colours of `multicolor`, in light and dark.
const colors = {
  black: ['#000', '#000'],
  white: ['#fff', '#fff'],
  systemRedColor: ['#ff383c', '#ff4245'],
  systemOrangeColor: ['#ff8d28', '#ff9230'],
  systemYellowColor: ['#fc0', '#ffd600'],
  systemGreenColor: ['#34c759', '#30d158'],
  systemMintColor: ['#00c8b3', '#00dac3'],
  systemTealColor: ['#00c3d0', '#00d2e0'],
  systemCyanColor: ['#00c0e8', '#3cd3fe'],
  systemBlueColor: ['#08f', '#0091ff'],
  systemIndigoColor: ['#6155f5', '#6b5dff'],
  systemPurpleColor: ['#cb30e0', '#db34f2'],
  systemPinkColor: ['#ff2d55', '#ff375f'],
  systemBrownColor: ['#ac7f5e', '#b78a66'],
  systemGrayColor: ['#8e8e93', '#8e8e93'],
};
const levels = [1, 0.5, 0.25];
const ways = { monochrome: 0, hierarchical: 1, palette: 1, multicolor: 2 };
const counts = [2, 2, 4, 6, 0];
const letters = 'MLQCZ';

/** The symbols in the bytes of a pack. */
export function openSymbols(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const words = new TextDecoder();
  const text = (at, length) => words.decode(bytes.subarray(at, at + length));
  if (text(0, 4) !== 'APSP' || bytes[4] !== 1) throw Error('These symbols cannot be read');
  const drawings = bytes[6];
  let at = 13;
  const names = [];
  for (let i = 0; i < bytes[12]; i++) {
    names.push(text(at + 1, bytes[at]));
    at += 1 + bytes[at];
  }
  const rows = new Map();
  for (let i = view.getUint32(8, true); i; i--) {
    const end = at + 1 + bytes[at];
    rows.set(text(at + 1, bytes[at]), [view.getUint32(end, true), view.getUint32(end + 4, true)]);
    at = end + 8;
  }

  function read(name, weight) {
    const [start, length] = rows.get(name);
    const end = start + length;
    const mix =
      drawings === 1 ? [1] : (mixes[Math.min(9, Math.max(1, Math.round(weight / 100))) * 100] ?? mixes[400]);
    const number = (at) => view.getInt16(at, true) / 4096;
    // The width and height of its frame, as each drawing starts with them.
    const frame = Array.from({ length: 2 }, (_, i) =>
      mix.reduce((sum, part, n) => sum + part * number(start + (n * 7 + i) * 2), 0),
    );
    let at = start + drawings * 14;
    const mode = bytes[at++];
    const value = () => {
      let sum = 0;
      for (const part of mix) {
        sum += part * number(at);
        at += 2;
      }
      return Math.round(sum * 1e5) / 1e3;
    };
    function layers() {
      const list = [];
      while (at < end) {
        const op = bytes[at++];
        if (op === 7) break;
        if (op < 5) {
          list.at(-1).path += letters[op] + Array.from({ length: counts[op] }, value).join(' ');
          continue;
        }
        const [flags, level, color] = bytes.subarray(at, at + 3);
        at += 3;
        const layer = { flags, level, color: names[color], path: '' };
        list.push(layer);
        if (op === 6) layer.inside = layers();
      }
      return list;
    }
    return { size: frame.slice(0, 2).map((value) => value * 100), mode, layers: layers() };
  }

  const places = ({ path, inside }, n) =>
    inside?.flatMap((one) => places(one, n)) ??
    (path.match(/-?[\d.]+/g) ?? []).filter((_, i) => i % 2 === n).map(Number);

  return {
    /** A name that is not in it does not exist. */
    complete: !!(bytes[5] & 1),
    has: (name) => rows.has(name),
    names: () => [...rows.keys()],
    /**
     * The symbol with the room around it, as a UIImageView fits it in. `type` is how its layers are painted, as in SwiftUI, and
     * `paints` are the colours of a palette. In a page, each picture needs an `id` of its own.
     */
    svg(name, { color = 'currentColor', paints = [], weight = 400, type, dark = false, id = 'm' } = {}) {
      if (!rows.has(name)) return;
      const { size, mode, layers } = read(name, weight);
      const way = ways[type] ?? (mode === 3 ? 1 : 0);
      const has = ({ flags }, bit) => (flags >> (2 * way)) & bit;
      const own = layers.filter((layer) => has(layer, 3));
      const shape = (layer, paint) => {
        if (!layer.inside) return `<path d="${layer.path}" fill="${paint}"/>`;
        // What is cut out of a part shows what is behind it, which is the other colour of a mask.
        const other = { '#fff': '#000', '#000': '#fff' }[paint];
        return layer.inside.map((one) => shape(one, has(one, 2) ? paint : (other ?? 'none'))).join('');
      };
      const painted = (layer) => {
        if (way === 2) {
          const [name = '', strong = 100] = (layer.color ?? '').split('@');
          return [name[0] === '#' ? name : (colors[name]?.[dark ? 1 : 0] ?? color), strong / 100];
        }
        if (way === 1 && paints.length) return [paints[Math.min(layer.level, paints.length - 1)], 1];
        return [color, way === 1 ? (levels[layer.level] ?? 0.25) : 1];
      };
      const whole = 'x="-100" y="-100" width="500" height="500"';
      let out = '';
      own.forEach((layer, i) => {
        if (!has(layer, 2)) return;
        const [paint, strong] = painted(layer);
        const over = own.slice(i + 1).filter((one) => has(one, 1));
        const faint = strong < 1 ? ` opacity="${strong}"` : '';
        if (!over.length && !layer.inside) {
          out += `<path d="${layer.path}" fill="${paint}"${faint}/>`;
          return;
        }
        const mask = over.map((one) => shape(one, '#000')).join('');
        out +=
          `<mask id="${id}${i}" maskUnits="userSpaceOnUse" ${whole}>${shape(layer, '#fff')}${mask}</mask>` +
          `<rect ${whole} fill="${paint}"${faint} mask="url(#${id}${i})"/>`;
      });
      // A badge can be outside of the frame that a layout sees.
      const [xs, ys] = [0, 1].map((n) => own.flatMap((layer) => places(layer, n)));
      const [left, top] = [Math.min(0, ...xs), Math.min(0, ...ys)];
      const box = [left, top, Math.max(size[0], ...xs) - left, Math.max(size[1], ...ys) - top];
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.map((v) => +v.toFixed(2)).join(' ')}">${out}</svg>`;
    },
  };
}
