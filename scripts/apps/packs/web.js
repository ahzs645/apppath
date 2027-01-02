// The symbols and letters that somebody chose, on a phone that is made of web pages. The device
// script has one of these, and the icons of every app there ask it. See PACKS.md.
import { openSymbols } from './draw.js';
import { pack } from './pack.js';

/** The names to try for a symbol: itself, without its fill, and then ever shorter ones. */
export function* namesFor(name) {
  yield name;
  const fill = name.endsWith('.fill');
  const parts = (fill ? name.slice(0, -5) : name).split('.');
  if (fill) yield parts.join('.');
  for (let n = parts.length - 1; n; n--) {
    const short = parts.slice(0, n).join('.');
    if (fill) yield short + '.fill';
    yield short;
  }
}

export function createWebLook({ settings, typography }) {
  const listeners = new Set();
  const tell = () => {
    look.version++;
    for (const listener of listeners) listener();
  };
  const read = async (id) => {
    const part = (await pack(id))?.part('symbols');
    return part && openSymbols(part);
  };
  // AppPath's own set is large, so it comes when an app asks for a symbol that the page does not have.
  let shared;
  let usual;
  let chosen;
  const asked = {};

  const look = {
    version: 0,
    // Names without a picture of their own: `{ name: what was drawn instead }`.
    replaced: {},
    subscribe: (listener) => (listeners.add(listener), () => listeners.delete(listener)),
    /** The SVG of `name` in the pack that was chosen. */
    chosen: (name, options) => chosen?.svg(name, options),
    /** The pack has every name there is, so Apple has no symbol with this one. */
    unknown: (name) => !!chosen?.complete && !chosen.has(name),
    /** The SVG of `name` or of the nearest name in AppPath's own set, when it is there. */
    usual(name, options) {
      if (!usual) {
        usual = read('usual').then((found) => {
          shared = found;
          tell();
        });
        return;
      }
      for (const one of shared ? namesFor(name) : [])
        if (shared.has(one)) {
          if (one !== name) look.replaced[name] = one;
          return shared.svg(one, options);
        }
      if (shared) look.replaced[name] = 'circle';
    },
  };

  async function apply() {
    const { symbols, fonts } = settings.get();
    if (asked.symbols !== symbols) {
      asked.symbols = symbols;
      const found = symbols === 'usual' ? undefined : await read(symbols);
      if (asked.symbols === symbols) {
        chosen = found;
        tell();
      }
    }
    if (asked.fonts !== fonts) {
      asked.fonts = fonts;
      const given = fonts === 'usual' ? undefined : await pack(fonts);
      if (asked.fonts === fonts) await typography.useLetters(given?.part('system'), given?.about.own);
      tell();
    }
  }
  settings.subscribe(apply);
  // After `installTypography`, which the page calls next.
  return Object.assign(look, { ready: Promise.resolve().then(apply) });
}
