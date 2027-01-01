// What a screen offers, read from the names the app gives assistive
// technology. The crawler and the map page both use this file.
const controls =
  'button,summary,a[href],input:not([type=hidden]),textarea,select,[role=button],[role=tab],[role=switch],[role=slider],[role=searchbox],[role=textbox],[role=link],[role=menuitem],[role=radio],[role=checkbox]';
const kinds = {
  a: 'link',
  summary: 'button',
  input: 'field',
  textarea: 'field',
  select: 'choice',
  searchbox: 'field',
  textbox: 'field',
};
const pressed = /^(?:submit|button|reset|image)$/;
const clean = (text) => (text || '').replace(/\s+/g, ' ').trim();

// Android's app draws on a canvas. It keeps what a screen reader needs inside
// one element of its own.
export const inside = (doc) => doc.querySelector('compose-component > div')?.shadowRoot || doc;

// The whole phone has each of its apps in a frame that covers the screen.
export const appOn = (doc) => {
  const frame = doc.querySelector('.ph-window:not([aria-hidden]) .ph-inside:not([inert]) iframe');
  if (frame?.closest('[inert]')) return undefined;
  try {
    return frame?.contentDocument?.body && frame.contentDocument;
  } catch {
    // The page of somebody's own server keeps its contents to itself.
    return undefined;
  }
};
/** The element under a point, in the app too where the whole phone shows one. */
export function elementAt(doc, x, y) {
  const hit = inside(doc).elementFromPoint(x, y);
  const app = hit?.localName === 'iframe' && appOn(doc);
  return (app && inside(app).elementFromPoint(x, y)) || hit;
}

export function readScreen(page) {
  const app = appOn(page);
  if (!app || page.querySelector('[aria-modal=true]')) return read(page);
  const seen = new Map();
  return [...read(page), ...read(app)].map((item) => {
    const key = item.kind + '\n' + item.name;
    const nth = seen.get(key) || 0;
    seen.set(key, nth + 1);
    return { ...item, nth };
  });
}
function read(page) {
  const doc = inside(page);
  const seen = new Map();
  // The front modal hides what is behind it, as it does for VoiceOver.
  const visible = (el) =>
    el.getClientRects().length > 0 && !el.closest('[aria-hidden=true],[inert],[hidden]');
  const modal = [...doc.querySelectorAll('dialog[open],[aria-modal=true]')].filter(visible).at(-1);
  return [...(modal || doc).querySelectorAll(controls)].filter(visible).map((el) => {
    const role =
      el.getAttribute('role') ||
      (el.localName === 'input' && pressed.test(el.type) ? 'button' : el.localName);
    const name = clean(
      el.getAttribute('aria-label') ||
        el.innerText ||
        el.placeholder ||
        el.value ||
        el.querySelector('img[alt]')?.alt ||
        el.alt ||
        el.title,
    ).slice(0, 90);
    const kind = kinds[role] || role;
    const key = kind + '\n' + name;
    const nth = seen.get(key) || 0;
    seen.set(key, nth + 1);
    const box = el.getBoundingClientRect();
    return {
      el,
      kind,
      name,
      nth,
      off: el.disabled || el.getAttribute('aria-disabled') === 'true',
      box: [box.x, box.y, box.width, box.height].map(Math.round),
    };
  });
}

export const describe = (doc) => readScreen(doc).map(({ el, ...rest }) => rest);

const steady = (name) => name.replace(/[\d.,]+/g, '#');

// A name can hold a count which changes between visits.
export function find(doc, step) {
  const all = readScreen(doc);
  // A person or an agent who writes a step knows the name, but not the kind.
  if (!step.kind) {
    const wanted = steady(step.name.toLowerCase());
    const ways = [
      (name) => name === step.name,
      (name) => steady(name.toLowerCase()) === wanted,
      (name) => steady(name.toLowerCase()).includes(wanted),
    ];
    for (const fits of ways) {
      const items = all.filter(({ name }) => fits(name));
      if (items.length) return items[step.nth || 0];
    }
    return undefined;
  }
  const items = all.filter((x) => x.kind === step.kind);
  return (
    items.find((x) => x.name === step.name && x.nth === step.nth) ||
    items.filter((x) => steady(x.name) === steady(step.name))[step.nth]
  );
}

export function tap(doc, step) {
  const found = find(doc, step);
  if (!found || found.off) return false;
  found.el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  found.el.click();
  return true;
}

// Counts and prices change. The controls stay.
export const signature = (items) => new Set(items.map(({ kind, name }) => kind + ' ' + steady(name)));

export function similarity(a, b) {
  if (!a.size && !b.size) return 1;
  let shared = 0;
  for (const key of a) if (b.has(key)) shared++;
  return shared / (a.size + b.size - shared);
}

// Rows of one list lead to the same kind of screen. Try the first few.
export function choices(items, rows = 2) {
  const groups = new Map();
  return items.filter((item) => {
    if (
      item.off ||
      !item.name ||
      !['button', 'tab', 'switch', 'link', 'menuitem', 'radio'].includes(item.kind)
    )
      return false;
    const group = item.kind === 'tab' ? item.name : item.kind + item.box[2] + 'x' + item.box[3];
    const count = groups.get(group) || 0;
    groups.set(group, count + 1);
    return count < rows;
  });
}
