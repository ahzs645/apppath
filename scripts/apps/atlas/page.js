// What the crawler reads in the page besides the controls themselves: the
// heading, whether the screen is still loading, and what tells a dangerous
// control from a harmless one. It runs inside the app that is being mapped.
import { partsOf } from '../views/parts.js';
import { isBack } from './model.js';
import { find, inside, readScreen } from './screen.js';

export { describe, find, tap } from './screen.js';

const clean = (text) => (text || '').replace(/\s+/g, ' ').trim();
const shown = (el) => el.getClientRects().length > 0 && !el.closest('[aria-hidden=true],[inert],[hidden]');
const control =
  'button,summary,a[href],input,textarea,select,[role=button],[role=tab],[role=link],[role=switch]';
const headings = 'h1,h2,h3,h4,h5,h6,[role=heading]';

// Text with its place and size, as it is drawn.
function texts(root, view) {
  const found = [];
  // A page that is still loading has no body yet, so the root is the page itself.
  const doc = root.ownerDocument || root;
  const walk = doc.createTreeWalker(root, 4);
  for (let node; (node = walk.nextNode());) {
    const el = node.parentElement;
    const text = clean(node.data);
    if (!text || /^(?:script|style|noscript|title)$/.test(el.localName) || !shown(el)) continue;
    const range = doc.createRange();
    range.selectNodeContents(node);
    const box = range.getBoundingClientRect();
    if (!box.width || box.bottom <= 0 || box.top >= view.innerHeight) continue;
    const style = view.getComputedStyle(el);
    if (style.visibility === 'hidden') continue;
    found.push({
      text,
      box,
      size: parseFloat(style.fontSize),
      bold: Number(style.fontWeight) >= 600,
      control: el.closest(control),
    });
  }
  return found;
}

const usable = (text) =>
  text.length > 1 &&
  text.length <= 48 &&
  /\p{L}{2}/u.test(text) &&
  !/[.!?…]$/.test(text) &&
  !/^\w+(?:\.\w+)+$/.test(text);

// The front dialog or sheet, also one that leaves the rest in reach.
function panelOf(doc) {
  return [...doc.querySelectorAll('dialog[open],[aria-modal=true],[role=dialog],[role=alertdialog]')]
    .filter(shown)
    .filter((el) => {
      const box = el.getBoundingClientRect();
      return box.width > 80 && box.height > 40;
    })
    .at(-1);
}

function headingOf(doc, view, panel, web) {
  const root = panel || doc.body || doc;
  const labelled = panel?.getAttribute('aria-labelledby');
  const label = clean(
    panel?.getAttribute('aria-label') ||
      (labelled &&
        labelled
          .split(/\s+/)
          .map((id) => doc.getElementById?.(id)?.textContent)
          .join(' ')),
  );
  const marked = [...root.querySelectorAll(headings)]
    .filter(shown)
    .map((el) => ({
      text: clean(el.innerText),
      top: el.getBoundingClientRect().top,
      level: Number(el.getAttribute('aria-level') || el.localName.match(/^h(\d)$/)?.[1] || 2),
    }))
    .filter(({ text }) => text && text.length <= 90)
    .sort((a, b) => a.level - b.level)[0];
  if (panel && marked) return { heading: marked.text };
  if (label && !/^(?:dialog|modal|sheet|menu|popup)$/i.test(label)) return { heading: label };
  if (web && marked?.level === 1) return { heading: marked.text };
  const title = clean(view.document.title).split(/\s+[·|–—-]\s+/)[0];
  if (web && !panel && title) return { heading: title };
  // Further down it is the heading of a part, such as one in a legend.
  if (marked && (web || panel || marked.top < 132)) return { heading: marked.text };
  // A phone's bar has its title in the middle, or large on the left. A sheet
  // has one of its own, beside its Cancel or Close.
  const area = panel?.getBoundingClientRect() || { left: 0, top: 0, width: view.innerWidth };
  const middle = area.left + area.width / 2;
  const all = texts(root, view);
  const bar = all.filter(({ box }) => box.top >= area.top && box.top < area.top + (panel ? 90 : 132));
  const centred = ({ box }) => Math.abs((box.left + box.right) / 2 - middle) < area.width * 0.1;
  const free = bar.filter((one) => !one.control && usable(one.text));
  const leaves = [...root.querySelectorAll(control)]
    .filter((el) => shown(el) && isBack({ name: clean(el.getAttribute('aria-label') || el.innerText) }))
    .map((el) => el.getBoundingClientRect())
    .at(-1);
  const beside = ({ box }) =>
    leaves && Math.abs((box.top + box.bottom - leaves.top - leaves.bottom) / 2) < 18;
  const own =
    all.find((one) => !one.control && usable(one.text) && centred(one) && beside(one)) || free.find(centred);
  if (own) return { heading: own.text };
  // PGMaps' map has its name on the button at the top.
  const button = bar
    .filter(
      ({ control, bold, text }) =>
        control && bold && usable(text) && control.getBoundingClientRect().width > area.width * 0.45,
    )
    .sort((a, b) => a.box.top - b.box.top)[0];
  if (button && !panel) return { heading: button.text, weak: true };
  const large = all.find(
    (one) =>
      !one.control &&
      usable(one.text) &&
      one.box.left < area.left + 40 &&
      one.box.top >= area.top &&
      one.box.top < area.top + 176,
  );
  if (large) return { heading: large.text };
  const said = clean(view.document.documentElement.dataset.screenTitle);
  if (said && !panel) return { heading: said };
  return marked ? { heading: marked.text } : {};
}

const waiting =
  /^(?:loading|please wait|one moment)\b.{0,40}$|^(?:opening|starting|preparing|connecting)\b.{0,40}(?:…|\.\.\.)$|\bloading\s*(?:…|\.\.\.)/i;
function isBusy(doc, view, items) {
  if ([...doc.querySelectorAll('[aria-busy=true]')].some(shown)) return true;
  if (
    [...doc.querySelectorAll('[role=progressbar],progress')].some(
      (el) => shown(el) && !el.hasAttribute('aria-valuenow') && !el.hasAttribute('value'),
    )
  )
    return true;
  if (items.some(({ name }) => /\bloading\s*(?:…|\.\.\.)/i.test(name))) return true;
  if (texts(doc.body || doc, view).some(({ text }) => waiting.test(text))) return true;
  // A page in the page that is of the same site.
  return [...doc.querySelectorAll('iframe')].filter(shown).some((frame) => {
    try {
      const inner = frame.contentDocument;
      return !!inner?.body && isBusy(inner, frame.contentWindow, []);
    } catch {
      return false;
    }
  });
}

// Rows of a list stand side by side in one element and are built alike.
let lists = new WeakMap(),
  listCount = 0;
function groupOf(el) {
  const way = [];
  for (let at = el, up = el.parentElement, n = 0; up && n < 6; at = up, up = up.parentElement, n++) {
    const width = Math.round(at.getBoundingClientRect().width);
    const same = [...up.children].filter(
      (one) =>
        one.localName === at.localName &&
        one.className === at.className &&
        Math.abs(one.getBoundingClientRect().width - width) < 2,
    );
    if (same.length >= 3) {
      if (!lists.has(up)) lists.set(up, ++listCount);
      const group = 'list' + lists.get(up) + ' ' + width + '/' + way.join('/');
      return { group, row: same.indexOf(at), rows: same.length };
    }
    way.unshift([...up.children].indexOf(at));
  }
  return {};
}

// The components on the screen, for an app that can say. This takes longer.
export function viewsOf(view, index) {
  if (!view.appPathParts && !view.appPathInstant) return undefined;
  try {
    return [...new Set(partsOf(view, index)?.map(({ name }) => name))].sort();
  } catch {
    // The app does not say yet.
    return undefined;
  }
}

export function look(page, { web = false } = {}) {
  const doc = inside(page);
  const view = page.defaultView;
  const panel = panelOf(doc);
  const items = readScreen(page).map(({ el, ...item }) => {
    const form = el.form || el.closest('form');
    const submits = form && /^(?:submit|image)$/.test(el.type);
    const id = el.id || el.getAttribute('data-testid') || el.name || '';
    const href = el.closest('a[href]')?.href;
    const { group, row, rows } = groupOf(el);
    // A row says its title first, then what is below it.
    const label = !el.getAttribute('aria-label') && texts(el, view)[0]?.text;
    return {
      ...item,
      ...(typeof id === 'string' && id && { id }),
      ...(href && { href }),
      ...(el.hasAttribute('download') && { download: true }),
      ...(submits && { action: el.getAttribute('formaction') || form.getAttribute('action') || '' }),
      ...(label && label.length > 2 && label !== item.name && { label }),
      ...(group && { group }),
      ...(rows >= 4 && { row }),
    };
  });
  const box = panel?.getBoundingClientRect();
  return {
    items,
    title: clean(view.document.title),
    href: view.location.href,
    lang: view.document.documentElement.lang,
    ...headingOf(doc, view, panel, web),
    ...(box && { panel: [box.x, box.y, box.width, box.height].map(Math.round) }),
    ...(isBusy(doc, view, items) && { busy: true }),
  };
}

// A link that would open a new tab opens in this one, so it can be followed.
export function press(page, step) {
  const found = find(page, step);
  if (!found || found.off) return false;
  found.el.closest('a[target]')?.removeAttribute('target');
  found.el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  found.el.click();
  return true;
}
