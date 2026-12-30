// Looks over the screen for what Apple's design guide warns about. It measures
// what is on show, so it says nothing about rows that are scrolled away.
import { readScreen } from '../atlas/screen.js';
import { alignment } from './alignment.js';
import { deviceOf, safeArea } from './devices.js';
import { postureOf } from './fold.js';

export const kinds = {
  touch: 'Small touch target',
  contrast: 'Low contrast',
  cut: 'Cut-off text',
  overlap: 'Controls overlap',
  safe: 'Outside the safe area',
  offscreen: 'Runs off the screen',
  fold: 'On the fold',
  edge: 'Out of line',
  spacing: 'Uneven spacing',
};
const most = 25;
const target = 44;
const painted = 'canvas[data-uikit=UILabel]';
const chrome = '.ap-status,.ap-home,.ap-keyboard';
const clean = (text) => (text || '').replace(/\s+/g, ' ').trim();
const boxOf = ({ left, top, width, height }) =>
  [left, top, width, height].map((n) => Math.round(n * 10) / 10);
const quote = (text) => '“' + (text.length > 48 ? text.slice(0, 47) + '…' : text) + '”';

// Colours as the browser would paint them, in 0 to 255 with alpha from 0 to 1.
const colours = new Map();
let paint;
function colour(text) {
  if (colours.has(text)) return colours.get(text);
  paint ||= new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
  paint.clearRect(0, 0, 1, 1);
  paint.fillStyle = '#000';
  paint.fillStyle = text;
  paint.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data;
  const value = [r, g, b, a / 255];
  colours.set(text, value);
  return value;
}
const over = ([r, g, b, a], [x, y, z]) => [r * a + x * (1 - a), g * a + y * (1 - a), b * a + z * (1 - a), 1];
const light = (rgb) => {
  const [r, g, b] = rgb
    .slice(0, 3)
    .map((n) => (n / 255 <= 0.04045 ? n / 3294.6 : ((n / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrastRatio(a, b) {
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

const scroller = (el, axis) => {
  for (let at = el.parentElement; at; at = at.parentElement) {
    const style = at.ownerDocument.defaultView.getComputedStyle(at);
    const room = axis === 'x' ? at.scrollWidth - at.clientWidth : at.scrollHeight - at.clientHeight;
    if (room > 1 && /auto|scroll/.test(axis === 'x' ? style.overflowX : style.overflowY)) return at;
  }
  return null;
};

// How far a finger can stray from the middle and still press the control. This
// finds a hitSlop, which is larger than the control looks.
function reach(doc, el, box) {
  const x = box.left + box.width / 2,
    y = box.top + box.height / 2;
  const side = (dx, dy, size) => {
    let far = size / 2;
    while (far < target / 2 && el.contains(doc.elementFromPoint(x + dx * (far + 1), y + dy * (far + 1))))
      far++;
    return far;
  };
  return [side(-1, 0, box.width) + side(1, 0, box.width), side(0, -1, box.height) + side(0, 1, box.height)];
}

// What is painted behind the text, or nothing if a picture or a map is there.
function behind(view, el, box) {
  const doc = view.document;
  const layers = [];
  for (let at = el; at; at = at.parentElement) layers.push(at);
  const stack = doc.elementsFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  const from = stack.indexOf(el);
  const list = from < 0 ? layers : [...new Set([...stack.slice(from)])];
  const seen = [];
  for (const at of list) {
    if (at.matches(painted)) continue;
    if (/^(?:canvas|img|video|iframe)$/.test(at.localName)) return null;
    const style = view.getComputedStyle(at);
    if (style.backgroundImage !== 'none' || (style.backdropFilter && style.backdropFilter !== 'none'))
      return null;
    const fill = colour(style.backgroundColor);
    if (!fill[3]) continue;
    seen.push(fill);
    if (fill[3] > 0.99) return seen.reduceRight((below, layer) => over(layer, below), [255, 255, 255, 1]);
  }
  // The page itself is white, or black in dark mode.
  const page =
    view.getComputedStyle(doc.documentElement).colorScheme === 'dark' ? [0, 0, 0, 1] : [255, 255, 255, 1];
  return seen.reduceRight((below, layer) => over(layer, below), page);
}

export function checkScreen(view, settings) {
  if (view.appPathInstant)
    return {
      items: view.appPathInstant.checks(),
      notes: [
        'These come from the estimate. Check the compiled screen before you change a colour or a size.',
      ],
    };
  const doc = view.document;
  const { innerWidth: w, innerHeight: h } = view;
  const items = [];
  const notes = [];
  const add = (kind, el, text, box = el.getBoundingClientRect()) =>
    items.push({ kind, text, box: boxOf(box), el });
  const swift = !!doc.querySelector('#app canvas');
  const android = !!view.tcgerAndroid;
  const area = safeArea(deviceOf(settings.device), w, h);
  // Partly open, the middle of iPhone Duo's inside screen is bent.
  const bent =
    deviceOf(settings.device).screens && Math.max(w, h) > 800 && postureOf(settings.hinge) === 'partial';
  const across = w > h ? ['left', 'right', w / 2] : ['top', 'bottom', h / 2];

  const controls = readScreen(doc)
    .filter(({ el, off }) => !off && !el.closest(chrome))
    .map((item) => ({ ...item, box: item.el.getBoundingClientRect() }))
    .filter(({ el, box }) => {
      if (box.width < 2 || box.height < 2) return false;
      if (box.right < 2 || box.bottom < 2 || box.left > w - 2 || box.top > h - 2) return false;
      // The middle of the part that is on the screen.
      const x = (Math.max(box.left, 0) + Math.min(box.right, w)) / 2,
        y = (Math.max(box.top, 0) + Math.min(box.bottom, h)) / 2;
      if (view.getComputedStyle(el).pointerEvents === 'none') return true;
      const hit = doc.elementFromPoint(x, y);
      return (
        !!hit && (el.contains(hit) || (el.getAttribute('role') === 'tab' && !!hit.closest('.ap-tab-track')))
      );
    });

  for (const { el, name, kind, box } of controls) {
    const label = name ? quote(name) : 'A ' + kind + ' without a name';
    const passive = view.getComputedStyle(el).pointerEvents === 'none' || kind === 'tab';
    const [wide, high] = passive ? [box.width, box.height] : reach(doc, el, box);
    // A field takes touches along its whole row.
    if (kind !== 'field' && !android && Math.min(wide, high) < target - 0.5)
      add(
        'touch',
        el,
        `${label} takes touches in ${Math.round(wide)} × ${Math.round(high)} pt. Apple asks for ${target} × ${target}.`,
        box,
      );
    if (!scroller(el, 'x') && (box.left < -4 || box.right > w + 4))
      add(
        'offscreen',
        el,
        `${label} is ${Math.round(Math.max(-box.left, box.right - w))} pt past the edge of the screen.`,
        box,
      );
    else if (!scroller(el, 'y') && box.height < h / 2) {
      const above = area.top - box.top,
        below = box.bottom - (h - Math.min(area.bottom, 13)),
        side = Math.max(area.left - box.left, box.right - (w - area.right));
      if (above > 4 && box.bottom < h / 2)
        add('safe', el, `${label} is ${Math.round(above)} pt under the status bar.`, box);
      else if (area.bottom && below > 2)
        add('safe', el, `${label} is ${Math.round(below)} pt into the home bar.`, box);
      else if (area.right && side > 4 && box.width < w * 0.8 && !el.closest('.ap-tabs'))
        add(
          'safe',
          el,
          `${label} is ${Math.round(side)} pt into ${area.left ? 'the rounded side of the screen' : 'the side with the camera and the status bar'}.`,
          box,
        );
    }
  }
  if (bent)
    for (const { el, name, kind, box } of controls) {
      const [from, to, middle] = across;
      // Apple's diagram has about 27 pt for the hinge. Rows may cross it.
      if (box[to] - box[from] < middle && box[from] < middle + 13 && box[to] > middle - 13)
        add(
          'fold',
          el,
          `${quote(name || kind)} lies on the fold, where it is hard to see and to press.`,
          box,
        );
    }
  // A tab bar floats over the screen by design.
  for (const [i, a] of controls.entries())
    for (const b of controls.slice(i + 1)) {
      if (a.el.contains(b.el) || b.el.contains(a.el) || a.kind === 'tab' || b.kind === 'tab') continue;
      const wide = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
      const high = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
      if (wide < 5 || high < 5) continue;
      const share = (wide * high) / Math.min(a.box.width * a.box.height, b.box.width * b.box.height);
      // A button inside a row, or a bar that floats over a list, is meant to be there.
      if (share < 0.12 || share > 0.97 || scroller(a.el, 'y') !== scroller(b.el, 'y')) continue;
      const small = a.box.width * a.box.height < b.box.width * b.box.height ? a : b;
      add(
        'overlap',
        small.el,
        `${quote(a.name || a.kind)} and ${quote(b.name || b.kind)} overlap by ${Math.round(wide)} × ${Math.round(high)} pt.`,
        small.box,
      );
    }

  // Text
  const lined = [];
  let unread = 0;
  const seen = new Set();
  const walker = doc.createTreeWalker(doc.body, view.NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    let el = node.parentElement;
    // UIKitWeb paints a label over the text that it stands for.
    if (el.nextElementSibling?.matches(painted)) el = el.parentElement;
    const text = clean(node.data);
    if (!text || seen.has(el) || /^(?:script|style|noscript|option)$/.test(el.localName)) continue;
    seen.add(el);
    if (el.closest(chrome + ',[aria-hidden=true],[inert],[hidden]')) continue;
    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2 || box.bottom < 1 || box.right < 1 || box.top > h || box.left > w)
      continue;
    const style = view.getComputedStyle(el);
    if (style.visibility !== 'visible') continue;
    const x = Math.min(w - 1, Math.max(0, box.left + box.width / 2)),
      y = Math.min(h - 1, Math.max(0, box.top + box.height / 2));
    const hit = doc.elementFromPoint(x, y);
    // Something else is in front of it.
    if (hit && style.pointerEvents !== 'none' && !el.contains(hit) && !hit.contains(el)) continue;
    const clipped = /hidden|clip/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1;
    const lines = style.webkitLineClamp !== 'none' && el.scrollHeight > el.clientHeight + 2;
    if (el.clientWidth && (clipped || lines))
      add('cut', el, `${quote(clean(el.innerText))} does not fit and is cut off.`, box);

    // The box of the letters. That of their element can be wider.
    const letters = doc.createRange();
    letters.selectNodeContents(node);
    const { x: left, y: top, width, height } = letters.getBoundingClientRect();
    if (width > 1 && !swift && style.textAlign !== 'center')
      lined.push({
        kind: 'text',
        name: text,
        el,
        box: [left, top, width, height],
        within: scroller(el, 'y') || el.closest('[role=dialog],dialog') || doc,
      });
    if (el.closest('[aria-disabled=true],:disabled')) continue;
    let alpha = 1;
    for (let at = el; at; at = at.parentElement) alpha *= Number(view.getComputedStyle(at).opacity);
    const ink = [...colour(style.webkitTextFillColor || style.color)];
    ink[3] *= alpha;
    if (alpha < 0.05 || ink[3] < 0.05) continue;
    const back = behind(view, el, box);
    if (!back) {
      unread++;
      continue;
    }
    const size = parseFloat(style.fontSize);
    const large = size >= 18 || (size >= 14 && Number(style.fontWeight) >= 700);
    const ratio = contrastRatio(over(ink, back), back);
    const wanted = large ? 3 : 4.5;
    if (ratio < wanted - 0.05)
      add(
        'contrast',
        el,
        `${quote(clean(el.innerText || text))} has a contrast of ${ratio.toFixed(1)}:1. Text of this size needs ${wanted}:1.`,
        box,
      );
  }
  for (const { el, name, kind, box } of controls)
    lined.push({
      kind,
      name: name || kind,
      el,
      box: [box.left, box.top, box.width, box.height],
      within: scroller(el, 'y') || doc,
    });
  for (const { kind, item, text } of alignment(lined, w)) {
    const [left, top, width, height] = item.box;
    add(kind, item.el, `${quote(item.name)} ${text}`, { left, top, width, height });
  }
  if (android)
    notes.push(
      'Compose gives a small button more room for touches than it says, so touch targets were not checked.',
    );
  if (swift)
    notes.push(
      'This app draws its text into one picture, so contrast and cut-off text were not checked. The same screen under Instant Swift preview has both.',
    );
  else if (unread)
    notes.push(
      `${unread} ${unread === 1 ? 'piece of text is' : 'pieces of text are'} over a map, a picture or glass, where contrast changes and was not measured.`,
    );
  if ([...doc.querySelectorAll('iframe')].some((frame) => frame.getClientRects().length))
    notes.push('A map or a document in a frame of its own was not checked.');

  const counts = {};
  return { items: items.filter(({ kind }) => (counts[kind] = (counts[kind] || 0) + 1) <= most), notes };
}
