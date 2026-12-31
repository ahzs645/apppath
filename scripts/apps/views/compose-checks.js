// The design checks for an Android screen. The app draws into one picture, so
// Compose says where each text and control is, and the picture says what colour
// is behind a text. It measures against Google's guide for Android.
import { alignment } from './alignment.js';
import { contrastRatio } from './checks.js';
import { deviceOf, safeArea } from './devices.js';
import { inside } from '../atlas/screen.js';

const target = 48;
const most = 25;
const quote = (text) => '“' + (text.length > 48 ? text.slice(0, 47) + '…' : text) + '”';
const overlapOf = ([x, y, w, h], [a, b, c, d]) => [
  Math.min(x + w, a + c) - Math.max(x, a),
  Math.min(y + h, b + d) - Math.max(y, b),
];
// The words of a button or a tab stand in its middle, not in a column.
const isCentred = ([x, y, w, h], [a, b, c, d]) =>
  x >= a - 1 && y >= b - 1 && x + w <= a + c + 1 && y + h <= b + d + 1 && Math.abs(x + w / 2 - a - c / 2) < 2;

/** The room that a control has for a finger. Its neighbours take the rest. */
export function roomOf({ box, touch }, others) {
  let [left, top, right, bottom] = [touch[0], touch[1], touch[0] + touch[2], touch[1] + touch[3]];
  const [x, y, w, h] = box;
  for (const { box: other } of others) {
    const [a, b, c, d] = other;
    const [wide, high] = overlapOf(box, other);
    // One inside the other shares its place.
    if (wide > 0 && high > 0) continue;
    if (high > 0 && a + c <= x) left = Math.max(left, (a + c + x) / 2);
    if (high > 0 && a >= x + w) right = Math.min(right, (a + x + w) / 2);
    if (wide > 0 && b + d <= y) top = Math.max(top, (b + d + y) / 2);
    if (wide > 0 && b >= y + h) bottom = Math.min(bottom, (b + y + h) / 2);
  }
  return [right - left, bottom - top];
}

/** The colour that most of a picture has, and how much of it. */
export function mostOf(data) {
  const counts = new Map();
  for (let i = 0; i < data.length; i += 4) {
    const key = ((data[i] >> 2) << 12) | ((data[i + 1] >> 2) << 6) | (data[i + 2] >> 2);
    const at = counts.get(key);
    if (at) at[0]++;
    else counts.set(key, [1, i]);
  }
  const [count, at] = [...counts.values()].sort((a, b) => b[0] - a[0])[0] || [0, 0];
  return { colour: [data[at], data[at + 1], data[at + 2], 1], share: count / (data.length / 4 || 1) };
}
const inkOf = (value) => [(value >> 16) & 255, (value >> 8) & 255, value & 255, (value >>> 24) / 255];
const over = ([r, g, b, a], [x, y, z]) => [r * a + x * (1 - a), g * a + y * (1 - a), b * a + z * (1 - a), 1];

// What was last drawn, once for all the texts.
function pictureOf(view) {
  const canvas = inside(view.document).querySelector('canvas');
  if (!canvas?.width) return undefined;
  const copy = new OffscreenCanvas(canvas.width, canvas.height);
  const paint = copy.getContext('2d', { willReadFrequently: true });
  paint.drawImage(canvas, 0, 0);
  const at = canvas.getBoundingClientRect();
  const scale = canvas.width / at.width;
  return ([x, y, w, h]) => {
    const left = Math.max(0, Math.floor((x - at.left) * scale)),
      top = Math.max(0, Math.floor((y - at.top) * scale));
    const wide = Math.min(canvas.width - left, Math.ceil(w * scale)),
      high = Math.min(canvas.height - top, Math.ceil(h * scale));
    return wide > 0 && high > 0 ? mostOf(paint.getImageData(left, top, wide, high).data) : undefined;
  };
}

export function checkCompose(view, settings) {
  const { innerWidth: w, innerHeight: h } = view;
  const found = view.AppPathDevice.look();
  if (!found) return { items: [], notes: ['The app is still starting.'] };
  const items = [];
  const notes = [];
  const add = (kind, text, box) => items.push({ kind, text, box });
  const area = safeArea(deviceOf(settings.device), w, h);
  // Compose already leaves out what is clipped by a list.
  const isShown = ({ box: [x, y, wide, high] }) =>
    wide >= 2 && high >= 2 && x + wide > 1 && y + high > 1 && x < w - 1 && y < h - 1;
  const controls = found.touches.filter((item) => isShown(item) && !item.off);

  for (const control of controls) {
    const { name, box, scrolls, field } = control;
    const [x, y, wide, high] = box;
    const label = name ? quote(name) : 'A control without a name';
    const [across, down] = roomOf(
      control,
      controls.filter((other) => other !== control),
    );
    // A list can hide part of a row, which says nothing about its size.
    const cut = scrolls && (high < target || wide < target) && (across < wide + 1 || down < high + 1);
    if (!field && !cut && Math.min(across, down) < target - 0.5)
      add(
        'touch',
        `${label} has ${Math.round(across)} × ${Math.round(down)} dp for a finger. Android asks for ${target} × ${target}.`,
        box,
      );
    if (!scrolls && (x < -4 || x + wide > w + 4))
      add(
        'offscreen',
        `${label} is ${Math.round(Math.max(-x, x + wide - w))} dp past the edge of the screen.`,
        box,
      );
    else if (!scrolls && high < h / 2) {
      if (area.top - y > 4 && y + high < h / 2)
        add('safe', `${label} is ${Math.round(area.top - y)} dp under the status bar.`, box);
      else if (area.bottom && y + high - (h - area.bottom) > 2)
        add(
          'safe',
          `${label} is ${Math.round(y + high - (h - area.bottom))} dp into the bar for gestures.`,
          box,
        );
    }
  }
  for (const [i, a] of controls.entries())
    for (const b of controls.slice(i + 1)) {
      const [wide, high] = overlapOf(a.box, b.box);
      if (wide < 5 || high < 5 || a.scrolls !== b.scrolls) continue;
      const [small, large] = a.box[2] * a.box[3] < b.box[2] * b.box[3] ? [a, b] : [b, a];
      const share = (wide * high) / (small.box[2] * small.box[3]);
      // A button in a row is meant to be there.
      if (share < 0.12 || share > 0.97) continue;
      add(
        'overlap',
        `${quote(small.name || 'A control')} and ${quote(large.name || 'a control')} overlap by ${Math.round(wide)} × ${Math.round(high)} dp.`,
        small.box,
      );
    }

  const behind = pictureOf(view);
  const lined = [];
  let unread = 0;
  for (const item of found.texts.filter(isShown)) {
    const { text, box, colour, size, weight, cut, off } = item;
    if (cut) add('cut', `${quote(text)} does not fit and is cut off.`, box);
    if (!controls.some((control) => isCentred(box, control.box)))
      lined.push({ kind: 'text', name: text, box, within: 'screen' });
    if (off) continue;
    const back = behind?.(box);
    // Many colours are a picture, and a colour that Compose does not name is unknown.
    if (!back || back.share < 0.3 || colour === undefined) {
      unread++;
      continue;
    }
    const ink = inkOf(colour);
    if (ink[3] < 0.05) continue;
    const large = size >= 18 || (size >= 14 && weight >= 700);
    const wanted = large ? 3 : 4.5;
    const ratio = contrastRatio(over(ink, back.colour), back.colour);
    if (ratio < wanted - 0.05)
      add(
        'contrast',
        `${quote(text)} has a contrast of ${ratio.toFixed(1)}:1. Text of this size needs ${wanted}:1.`,
        box,
      );
  }
  // Tabs and chips stand side by side, so they share no edge.
  const isInRow = ({ box: [x, y, , high] }) =>
    controls.some(({ box }) => box[0] !== x && Math.abs(box[1] - y) < 1 && Math.abs(box[3] - high) < 1);
  for (const { name, box } of controls.filter((control) => !isInRow(control)))
    lined.push({ kind: 'control', name: name || 'A control', box, within: 'screen' });
  for (const { kind, item, text } of alignment(lined, w))
    add(kind, `${quote(item.name)} ${text.replaceAll(' pt', ' dp')}`, item.box);
  if (unread)
    notes.push(
      `${unread} ${unread === 1 ? 'piece of text was' : 'pieces of text were'} over a picture or in a colour that Compose does not name, so contrast was not measured there.`,
    );
  if (settings.filter !== 'none')
    notes.push('Contrast is that of the app’s own colours, without the colour filter.');
  const counts = {};
  return { items: items.filter(({ kind }) => (counts[kind] = (counts[kind] || 0) + 1) <= most), notes };
}
