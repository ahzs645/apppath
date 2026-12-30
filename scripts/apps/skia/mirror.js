// Paints a document's current layout with Skia. The page itself stays in the
// document, laid out but transparent: it still takes touches, typing and
// assistive technology, and this module draws what it would have shown.
import { parseColor, saturationMatrix, withAlpha } from './graphics.js';
import { parseFilter, px, readStyle, readText, resolve, split } from './styles.js';

const skip = new Set([
  'SCRIPT',
  'STYLE',
  'LINK',
  'META',
  'TITLE',
  'HEAD',
  'TEMPLATE',
  'NOSCRIPT',
  'OPTION',
  'BR',
  'AUDIO',
  'defs',
]);
const blends = {
  multiply: 'Multiply',
  screen: 'Screen',
  overlay: 'Overlay',
  darken: 'Darken',
  lighten: 'Lighten',
  'color-dodge': 'ColorDodge',
  'color-burn': 'ColorBurn',
  'hard-light': 'HardLight',
  'soft-light': 'SoftLight',
  difference: 'Difference',
  exclusion: 'Exclusion',
  hue: 'Hue',
  saturation: 'Saturation',
  color: 'Color',
  luminosity: 'Luminosity',
  'plus-lighter': 'Plus',
};
const identity = [1, 0, 0, 1];
const times = (p, m) => [
  p[0] * m[0] + p[2] * m[1],
  p[1] * m[0] + p[3] * m[1],
  p[0] * m[2] + p[2] * m[3],
  p[1] * m[2] + p[3] * m[3],
];

export function createMirror(gfx, { displayList, swift, fresh, material: materialOf }) {
  const { CK, keep, paint } = gfx;
  let epoch = 0;
  const styles = new WeakMap();
  const texts = new WeakMap();
  let view = { width: 0, height: 0 };
  const missing = new Set();

  // A style is read again when its element changed or `epoch` moved on.
  function styleOf(el, page) {
    let entry = styles.get(el);
    if (!entry || entry.epoch !== epoch) {
      const css = el.ownerDocument.defaultView.getComputedStyle(el);
      entry = { epoch, css, value: readStyle(css, page), page };
      styles.set(el, entry);
    }
    return entry;
  }
  // Returns whether anything a child inherits changed.
  function refresh(el) {
    const entry = styles.get(el);
    if (!entry || entry.epoch !== epoch) return false;
    const old = entry.text,
      wasVisible = entry.value.visible;
    entry.value = readStyle(entry.css, entry.page);
    entry.pseudo = undefined;
    entry.text = old && readText(entry.css);
    return (
      wasVisible !== entry.value.visible || (entry.color !== undefined && entry.color !== entry.css.color)
    );
  }

  // Selectors that can produce ::before or ::after. Asking every element for
  // two more computed styles would double the cost of a frame.
  const selectors = new WeakMap();
  function pseudoSelector(doc) {
    const count = [...doc.styleSheets].reduce((sum, sheet) => {
      try {
        return sum + sheet.cssRules.length;
      } catch {
        return sum;
      }
    }, 0);
    let entry = selectors.get(doc);
    if (entry?.count === count) return entry.value;
    const found = new Set();
    const visit = (rules, parent) => {
      for (const rule of rules) {
        let selector = rule.selectorText;
        if (selector && parent) selector = selector.replace(/&/g, ':is(' + parent + ')');
        if (selector) {
          for (const part of split(selector)) {
            const base = part.match(/^([\s\S]*?)::?(before|after)$/);
            if (base) found.add(base[1].trim() || '*');
          }
        }
        if (rule.cssRules) visit(rule.cssRules, selector || parent);
      }
    };
    for (const sheet of doc.styleSheets) {
      try {
        visit(sheet.cssRules);
      } catch {
        // A stylesheet from another site cannot be read.
      }
    }
    const usable = [...found].filter((selector) => {
      try {
        doc.querySelector(selector);
        return true;
      } catch {
        return false;
      }
    });
    entry = { count, value: usable.join(',') };
    selectors.set(doc, entry);
    return entry.value;
  }
  function pseudosOf(el, entry, selector) {
    if (entry.pseudo !== undefined) return entry.pseudo;
    entry.pseudo = null;
    if (!selector || !el.matches(selector)) return null;
    for (const name of ['::before', '::after']) {
      const css = el.ownerDocument.defaultView.getComputedStyle(el, name);
      if (css.content === 'none' || css.content === 'normal') continue;
      const value = readStyle(css);
      if (value.display === 'none') continue;
      (entry.pseudo ??= {})[name === '::before' ? 'before' : 'after'] = { css, value };
    }
    return entry.pseudo;
  }

  // Size and place of a border box. The bounding rect gives the centre under
  // any 2D transform, and undoing the transform's extent gives the size.
  function boxOf(rect, m, frame) {
    if (m === identity) return { m, x: rect.x + frame.x, y: rect.y + frame.y, w: rect.width, h: rect.height };
    const [a, b, c, d] = m.map(Math.abs);
    const det = a * d - b * c;
    let w = 0,
      h = 0;
    if (Math.abs(det) > 1e-6) {
      w = Math.max(0, (rect.width * d - rect.height * c) / det);
      h = Math.max(0, (rect.height * a - rect.width * b) / det);
    }
    const x = rect.x + rect.width / 2 + frame.x,
      y = rect.y + rect.height / 2 + frame.y;
    return { m, w, h, x: x - (m[0] * w + m[2] * h) / 2, y: y - (m[1] * w + m[3] * h) / 2 };
  }

  // ---- Reading ----
  // The stylesheet hides top-layer views with a mask of its own.
  const veiled = (el) => {
    try {
      return el.matches('dialog:modal, [popover]') && el.ownerDocument === document;
    } catch {
      return false;
    }
  };
  function readElement(el, parent, frame, selector) {
    if (el.nodeType !== 1 || skip.has(el.tagName) || el.dataset?.apSkia !== undefined) return null;
    const page =
      el === el.ownerDocument.body ||
      el === el.ownerDocument.documentElement ||
      ((el.tagName === 'DIALOG' || el.popover) && veiled(el));
    const entry = styleOf(el, page);
    const s = entry.value;
    if (s.display === 'none' || (s.opacity === 0 && !page)) return null;
    const node = { el, s, css: entry.css, entry, box: null, flow: [], over: [], parent };
    node.m = s.linear ? (parent.m === identity ? s.linear : times(parent.m, s.linear)) : parent.m;
    if (s.display !== 'contents') {
      node.box = boxOf(el.getBoundingClientRect(), node.m, frame);
      if (s.clipped && el.offsetWidth <= 1 && el.offsetHeight <= 1) return null;
      // Nothing inside a clipped box beyond the screen can be seen.
      if (s.clipX && s.clipY && !s.shadows.length && outside(node.box, 0)) return null;
      if (s.clipX && s.clipY && node.box.w < 1.01 && node.box.h < 1.01) return null;
    }
    // A stacking context keeps its layers. Others hand them to theirs.
    node.context =
      s.stacks || s.position !== 'static' || !parent.context || flexChild(node, parent)
        ? node
        : parent.context;
    if (el.namespaceURI === 'http://www.w3.org/2000/svg') return node;
    const tag = el.tagName;
    if (tag === 'IFRAME') {
      node.child = readFrame(el, node, frame);
      return node;
    }
    if (
      tag === 'CANVAS' ||
      tag === 'IMG' ||
      tag === 'VIDEO' ||
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT'
    ) {
      node.pseudo = null;
      return node;
    }
    node.pseudo = pseudosOf(el, entry, selector);
    if (node.pseudo?.before) placeElement(node, pseudoNode(node, node.pseudo.before));
    for (let child = el.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === 3) {
        if (s.visible && /\S/.test(child.data)) {
          entry.text ??= readText(entry.css);
          entry.color = entry.css.color;
          const line = readLines(child, node, frame);
          if (line) node.flow.push(line);
        }
      } else if (child.nodeType === 1) {
        if ((child.tagName === 'DIALOG' && child.open) || child.popover) {
          let top = false;
          try {
            top = child.matches(':modal, :popover-open');
          } catch {
            /* An older engine without popovers. */
          }
          if (top) {
            frame.top.push(child);
            continue;
          }
        }
        placeElement(node, readElement(child, node, frame, selector));
      }
    }
    if (node.pseudo?.after) placeElement(node, pseudoNode(node, node.pseudo.after));
    return node;
  }
  const flexChild = (node, parent) => node.s.z !== null && /flex|grid/.test(parent.s?.display);
  function outside(box, margin) {
    const [a, b, c, d] = box.m;
    const x0 = Math.min(0, a * box.w) + Math.min(0, c * box.h) + box.x,
      x1 = Math.max(0, a * box.w) + Math.max(0, c * box.h) + box.x;
    const y0 = Math.min(0, b * box.w) + Math.min(0, d * box.h) + box.y,
      y1 = Math.max(0, b * box.w) + Math.max(0, d * box.h) + box.y;
    return x1 < -margin || y1 < -margin || x0 > view.width + margin || y0 > view.height + margin;
  }
  function placeElement(parent, node) {
    if (!node) return;
    const s = node.s;
    if (node.context !== node) {
      parent.flow.push(node);
      return;
    }
    // Lift the layer into its context, remembering what clips it on the way.
    const context = parent.context || parent;
    const clips = [];
    let contained = s.position !== 'absolute' && s.position !== 'fixed';
    for (let up = parent; up; up = up.parent) {
      if (up.s?.position !== 'static' || up.s?.stacks)
        contained = contained || s.position === 'absolute' || up.s?.linear;
      if (contained && up !== context && up.s && (up.s.clipX || up.s.clipY) && up.box) clips.push(up);
      if (up === context) break;
    }
    context.over.push({ node, z: s.z ?? 0, clips: clips.reverse() });
  }

  function pseudoNode(host, { css, value }) {
    const b = host.box;
    if (!b) return null;
    const s = value;
    const border = host.s.border || [0, 0, 0, 0];
    const bw = b.w - border[1] - border[3],
      bh = b.h - border[0] - border[2];
    let x = border[3],
      y = border[0],
      w,
      h;
    const content = css.content.match(/^"([\s\S]*)"$/)?.[1] || '';
    const boxed = css.boxSizing === 'border-box';
    const sum = (sides, name) => sides.reduce((total, side) => total + px(css[name.replace('*', side)]), 0);
    const extra = (sides) => (boxed ? 0 : sum(sides, 'padding*') + sum(sides, 'border*Width'));
    w = px(css.width) + extra(['Left', 'Right']);
    h = px(css.height) + extra(['Top', 'Bottom']);
    if (s.position === 'absolute' || s.position === 'fixed') {
      x += css.left !== 'auto' ? px(css.left) : bw - w - px(css.right);
      y += css.top !== 'auto' ? px(css.top) : bh - h - px(css.bottom);
      x += px(css.marginLeft);
      y += px(css.marginTop);
    } else if (content) {
      // Generated text in the flow. The host lays it out beside its own.
      x += px(host.css.paddingLeft);
      y += px(host.css.paddingTop);
    }
    const origin = css.transformOrigin.split(' ').map(px);
    const move = css.transform.startsWith('matrix(')
      ? css.transform.slice(7, -1).split(',').map(Number)
      : [1, 0, 0, 1, 0, 0];
    const shift = !css.translate || css.translate === 'none' ? [0, 0] : css.translate.split(' ');
    const own = s.linear || identity;
    const tx =
      x + origin[0] + move[4] + (resolve(shift[0], w) || 0) - own[0] * origin[0] - own[2] * origin[1];
    const ty =
      y + origin[1] + move[5] + (resolve(shift[1], h) || 0) - own[1] * origin[0] - own[3] * origin[1];
    const m = own === identity ? b.m : times(b.m, own);
    const box = { m, w, h, x: b.x + b.m[0] * tx + b.m[2] * ty, y: b.y + b.m[1] * tx + b.m[3] * ty };
    const node = {
      el: host.el,
      s,
      css,
      box,
      m,
      flow: [],
      over: [],
      parent: host,
      pseudo: null,
      generated: true,
    };
    node.context = s.stacks || s.position !== 'static' ? node : host.context;
    if (content && s.visible) {
      const t = readText(css);
      const font = t.font + '|' + t.spacing + '||' + t.tail;
      const metric = gfx.textMetrics(font, content);
      const height = px(css.lineHeight) || h || metric.ascent + metric.descent;
      node.flow.push({
        t,
        lines: [
          {
            text: content,
            x: 0,
            y: (height - metric.ascent - metric.descent) / 2 + metric.ascent,
            width: metric.width,
            font,
            stretch: 1,
          },
        ],
        box,
      });
    }
    return node;
  }

  // One child document of the same origin, such as the terrain or ride widget.
  function readFrame(el, node, frame) {
    let doc;
    try {
      doc = el.contentDocument;
    } catch {
      /* Another origin. */
    }
    if (!doc?.documentElement) {
      missing.add(el);
      return null;
    }
    frame.watch(el);
    const css = node.css;
    const child = {
      x: node.box.x + px(css.borderLeftWidth) + px(css.paddingLeft),
      y: node.box.y + px(css.borderTopWidth) + px(css.paddingTop),
      top: [],
      watch: frame.watch,
    };
    return readDocument(doc, child);
  }
  function readDocument(doc, frame) {
    const selector = pseudoSelector(doc);
    const base = { m: identity, s: null, context: null, flow: [], over: [], parent: null };
    const node = readElement(doc.documentElement, base, frame, selector);
    if (!node) return null;
    node.context = node;
    const top = [];
    // Dialogs may open others.
    for (let i = 0; i < frame.top.length; i++) {
      const el = frame.top[i];
      const dialog = readElement(el, base, frame, selector);
      if (!dialog) continue;
      const css = doc.defaultView.getComputedStyle(el, '::backdrop');
      const color = parseColor(css.backgroundColor);
      const modal = el.tagName === 'DIALOG' && el.matches(':modal');
      top.push({
        node: dialog,
        scrim:
          modal && css.display !== 'none'
            ? { color: color, backdrop: parseFilter(css.backdropFilter) }
            : null,
      });
    }
    // The page paints its background across the whole screen.
    const body = doc.body && styleOf(doc.body, true).value;
    const ground = node.s.background || node.s.images ? node.s : body;
    return { node, top, ground, body: ground === body ? doc.body : null };
  }

  // ---- Text ----
  function transformText(text, kind) {
    if (kind === 'uppercase') return text.toLocaleUpperCase();
    if (kind === 'lowercase') return text.toLocaleLowerCase();
    if (kind === 'capitalize')
      return text.replace(/(^|[\s-])(\p{L})/gu, (_, gap, letter) => gap + letter.toLocaleUpperCase());
    return text;
  }
  function readLines(text, node, frame) {
    const range = text.ownerDocument.createRange();
    range.selectNodeContents(text);
    const bounds = range.getBoundingClientRect();
    if (!bounds.width && !bounds.height) return null;
    const t = node.entry.text,
      whole = boxOf(bounds, node.m, frame);
    if (outside(whole, 40)) return null;
    const limit = clampOf(node);
    const key = [
      text.data,
      whole.w.toFixed(1),
      whole.h.toFixed(1),
      t.font,
      t.spacing,
      t.transform,
      limit?.key,
    ].join('\n');
    let cached = texts.get(text);
    if (cached?.key !== key) {
      const lines = breakLines(text, range, bounds, node, frame, whole, t);
      if (limit) truncate(lines, limit, node, whole, t);
      cached = { key, lines };
      texts.set(text, cached);
    }
    return { t, lines: cached.lines, box: whole };
  }
  // The block whose overflow shortens this text with an ellipsis.
  function clampOf(node) {
    for (let up = node, n = 0; up?.css && n < 3; up = up.parent, n++) {
      const count = parseInt(up.css.webkitLineClamp) || 0;
      if (count)
        return up.el.scrollHeight > up.el.clientHeight + 1
          ? { up, count, key: 'c' + count + ':' + up.box.w }
          : null;
      if (up.css.textOverflow === 'ellipsis' && up.s.clipX)
        return up.el.scrollWidth > up.el.clientWidth ? { up, count: 0, key: 'e' + up.box.w } : null;
    }
    return null;
  }
  function fontOf(t, sample, width) {
    const base = t.font + '|' + t.spacing + '|';
    let slotted = '';
    if (t.tabular && /\d/.test(sample)) {
      // Canvas cannot ask for tabular figures. The laid out width tells how
      // wide each one is.
      let rest = 0,
        digits = 0;
      for (const ch of sample) {
        if (ch >= '0' && ch <= '9') digits++;
        else rest += gfx.textMetrics(base, ch).width;
      }
      const zero = gfx.textMetrics(base, '0').width;
      const slot = (width - rest) / digits / zero;
      if (slot > 0.8 && slot < 1.3) slotted = 't' + slot.toFixed(3);
    }
    return base + slotted + '|' + t.tail;
  }
  function breakLines(text, range, bounds, node, frame, whole, t) {
    const data = text.data,
      preserve = t.space !== 'collapse';
    const clean = (part) =>
      transformText(
        preserve ? part.replace(/[\n\r]/g, '').replace(/\t/g, '    ') : part.replace(/[ \n\r\t\f]+/g, ' '),
        t.transform,
      );
    const local = (rect, sample) => {
      const b = boxOf(rect, node.m, frame);
      const dx = b.x - whole.x,
        dy = b.y - whole.y;
      const [a, bb, c, d] = node.m,
        det = a * d - bb * c || 1;
      const font = fontOf(t, sample, b.w),
        metric = gfx.textMetrics(font, sample);
      const ascent = Math.round(metric.ascent),
        extent = ascent + Math.round(metric.descent);
      let stretch = metric.width ? b.w / metric.width : 1;
      if (Math.abs(stretch - 1) * metric.width < 0.75 || stretch > 1.25 || stretch < 0.8) stretch = 1;
      return {
        text: sample,
        x: (d * dx - c * dy) / det,
        y: (a * dy - bb * dx) / det + (b.h - extent) / 2 + ascent,
        width: b.w,
        height: b.h,
        font,
        stretch,
      };
    };
    const rects = range.getClientRects();
    if (rects.length === 1)
      return [
        local(bounds, clean(data).trim() === '' ? '' : preserve ? clean(data) : trimTo(clean(data), text)),
      ];
    // Find where each line starts from the place of its words.
    const lines = [];
    let start = 0,
      top = null,
      last = null;
    const flush = (end) => {
      range.setStart(text, start);
      range.setEnd(text, end);
      const sample = clean(data.slice(start, end)).replace(preserve ? /$^/ : /^ | $/g, '');
      if (sample.trim() && last)
        lines.push(local({ x: last.x0, y: top, width: last.x1 - last.x0, height: last.h }, sample));
    };
    const step = (from, to) => {
      range.setStart(text, from);
      range.setEnd(text, to);
      const parts = [...range.getClientRects()].filter((rect) => rect.width);
      if (!parts.length) return;
      if (parts.length > 1 && to - from > 1) {
        // A long word or a run of Chinese breaks inside.
        for (let i = from; i < to; i += data.codePointAt(i) > 0xffff ? 2 : 1)
          step(i, i + (data.codePointAt(i) > 0xffff ? 2 : 1));
        return;
      }
      const rect = parts[0];
      if (top === null || rect.top > top + rect.height / 2 || rect.top < top - rect.height / 2) {
        if (top !== null) flush(from);
        start = from;
        top = rect.top;
        last = { x0: rect.left, x1: rect.right, h: rect.height };
      } else {
        last.x0 = Math.min(last.x0, rect.left);
        last.x1 = Math.max(last.x1, rect.right);
      }
    };
    for (const word of data.matchAll(/\S+/g)) step(word.index, word.index + word[0].length);
    if (top !== null) flush(data.length);
    return lines;
  }
  // Collapsed spaces at a line's ends take no room, while those between two
  // inline elements do.
  function trimTo(sample, text) {
    if (!text.previousSibling) sample = sample.replace(/^ /, '');
    if (!text.nextSibling) sample = sample.replace(/ $/, '');
    return sample;
  }
  function truncate(lines, { up, count }, node, whole, t) {
    const room =
      up.box.w -
      px(up.css.paddingLeft) -
      px(up.css.paddingRight) -
      (up.s.border ? up.s.border[1] + up.s.border[3] : 0);
    if (count && lines.length > count) lines.length = count;
    else if (count) return;
    const line = lines.at(-1);
    if (!line) return;
    const limit = room - (count ? 0 : Math.max(0, whole.x - up.box.x - px(up.css.paddingLeft)));
    let text = line.text;
    while (text && gfx.textMetrics(line.font, text.trimEnd() + '…').width > limit) text = text.slice(0, -1);
    line.text = text.trimEnd() + '…';
    line.width = gfx.textMetrics(line.font, line.text).width;
    line.stretch = 1;
  }

  // ---- Painting ----
  let canvas;
  const matrix = (box) => [box.m[0], box.m[2], box.x, box.m[1], box.m[3], box.y, 0, 0, 1];
  // Draws in the box's own points, then returns to the page's.
  function within(box, draw) {
    canvas.save();
    canvas.concat(matrix(box));
    draw();
    canvas.restore();
  }
  function clipTo(box, clip) {
    // The clip outlives the change of coordinates.
    canvas.concat(matrix(box));
    clip();
    canvas.concat(CK.Matrix.invert(matrix(box)) || CK.Matrix.identity());
  }
  // The browser aligns upright boxes with device pixels.
  function snapped(box) {
    if (box.m !== identity) return [0, 0, box.w, box.h];
    const r = gfx.ratio,
      snap = (v) => Math.round(v * r) / r;
    const x0 = snap(box.x) - box.x,
      y0 = snap(box.y) - box.y;
    return [x0, y0, snap(box.x + box.w) - box.x, snap(box.y + box.h) - box.y];
  }
  function radiiOf(s, w, h) {
    if (!s.radii) return null;
    const r = s.radii.map((text) => {
      const [x, y = x] = text.split(' ');
      return [Math.max(0, resolve(x, w)), Math.max(0, resolve(y, h))];
    });
    const f = Math.min(
      1,
      w / (r[0][0] + r[1][0]),
      w / (r[3][0] + r[2][0]),
      h / (r[0][1] + r[3][1]),
      h / (r[1][1] + r[2][1]),
    );
    return f < 1 ? r.map(([x, y]) => [x * f, y * f]) : r;
  }
  // grow > 0 expands the corners as well, as spread shadows do.
  const rrect = ([x0, y0, x1, y1], radii, grow = [0, 0, 0, 0]) => {
    const [t, r, b, l] = grow;
    const q = radii || [
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
    ];
    const corner = ([x, y], gx, gy) => [x ? Math.max(0, x + gx) : 0, y ? Math.max(0, y + gy) : 0];
    return Float32Array.of(
      x0 - l,
      y0 - t,
      Math.max(x0 - l, x1 + r),
      Math.max(y0 - t, y1 + b),
      ...corner(q[0], l, t),
      ...corner(q[1], r, t),
      ...corner(q[2], r, b),
      ...corner(q[3], l, b),
    );
  };
  const negative = (border) => (border ? border.map((width) => -width) : undefined);

  function clipOverflow(node) {
    const { s, box } = node;
    const edge = snapped(box),
      radii = radiiOf(s, box.w, box.h);
    if (!s.clipX) {
      edge[0] = -1e4;
      edge[2] = 1e4;
    }
    if (!s.clipY) {
      edge[1] = -1e4;
      edge[3] = 1e4;
    }
    clipTo(box, () => {
      if (radii && s.clipX && s.clipY)
        canvas.clipRRect(rrect(edge, radii, negative(s.border)), CK.ClipOp.Intersect, true);
      else {
        const b = s.border || [0, 0, 0, 0];
        canvas.clipRect(
          CK.LTRBRect(edge[0] + b[3], edge[1] + b[0], edge[2] - b[1], edge[3] - b[2]),
          CK.ClipOp.Intersect,
          box.m !== identity,
        );
      }
    });
  }

  function gradientShader(image, w, h) {
    const stops = image.stops.map((stop) => ({ ...stop }));
    let line,
      start = [0, 0],
      end = [0, h],
      centre,
      rx,
      ry,
      angle = 0;
    if (image.kind === 'linear') {
      const shape = image.shape;
      let a = Math.PI;
      if (/deg$/.test(shape)) a = (parseFloat(shape) * Math.PI) / 180;
      else if (/turn$/.test(shape)) a = parseFloat(shape) * 2 * Math.PI;
      else if (shape.startsWith('to ')) {
        const x = /right/.test(shape) ? 1 : /left/.test(shape) ? -1 : 0,
          y = /bottom/.test(shape) ? 1 : /top/.test(shape) ? -1 : 0;
        a = x && y ? Math.atan2(x * h, -y * w) : Math.atan2(x, -y);
      }
      line = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a));
      const dx = (Math.sin(a) * line) / 2,
        dy = (-Math.cos(a) * line) / 2;
      start = [w / 2 - dx, h / 2 - dy];
      end = [w / 2 + dx, h / 2 + dy];
    } else {
      const [shape, at = ''] = image.shape.split(/(?:^|\s)at\s/);
      const place = at ? split(at, ' ') : ['50%', '50%'];
      const word = { left: '0%', top: '0%', center: '50%', right: '100%', bottom: '100%' };
      centre = [resolve(word[place[0]] || place[0], w), resolve(word[place[1]] || place[1] || '50%', h)];
      if (image.kind === 'conic') {
        angle = parseFloat(shape.match(/from\s+(-?[\d.]+)deg/)?.[1]) || 0;
        line = 360;
      } else {
        const sizes = shape.match(/-?[\d.]+(?:px|%)/g);
        const near = [Math.min(centre[0], w - centre[0]), Math.min(centre[1], h - centre[1])];
        const far = [Math.max(centre[0], w - centre[0]), Math.max(centre[1], h - centre[1])];
        const circle = /circle/.test(shape) || sizes?.length === 1;
        if (sizes) [rx, ry] = [resolve(sizes[0], w), resolve(sizes[1] || sizes[0], h)];
        else if (/closest-side/.test(shape))
          [rx, ry] = circle ? [Math.min(...near), Math.min(...near)] : near;
        else if (/farthest-side/.test(shape)) [rx, ry] = circle ? [Math.max(...far), Math.max(...far)] : far;
        else if (circle) rx = ry = Math.hypot(...(/closest-corner/.test(shape) ? near : far));
        else [rx, ry] = far.map((v) => v * Math.SQRT2);
        line = rx;
      }
    }
    if (!stops.length || !(line > 0)) return null;
    const at = stops.map((stop, i) => {
      if (stop.at !== null) {
        const value = /deg$/.test(stop.at) ? parseFloat(stop.at) : resolve(stop.at, line);
        return value / line;
      }
      return i === 0 ? 0 : i === stops.length - 1 ? 1 : null;
    });
    for (let i = 1; i < at.length; i++) {
      if (at[i] === null) {
        let next = i;
        while (at[next] === null) next++;
        const step = (at[next] - at[i - 1]) / (next - i + 1);
        for (; i < next; i++) at[i] = at[i - 1] + step;
      }
      at[i] = Math.max(at[i], at[i - 1]);
    }
    let lo = 0,
      hi = 1;
    if (image.repeating) {
      lo = at[0];
      hi = at.at(-1);
      if (hi <= lo) return null;
    }
    // Skia blends premultiplied colours when asked, as CSS does.
    let colors = stops.map((stop) => gfx.color(stop.color)),
      pos = at.map((v) => (v - lo) / (hi - lo));
    // Stops may lie outside the line.
    if (pos[0] < 0 || pos.at(-1) > 1) {
      const first = pos[0],
        length = Math.max(pos.at(-1), 1) - Math.min(first, 0);
      const from = Math.min(first, 0);
      pos = pos.map((v) => (v - from) / length);
      hi = lo + (from + length) * (hi - lo);
      lo += from * (hi - at[0] || 1) * 0 + from;
    }
    if (colors.length === 1) {
      colors = [colors[0], colors[0]];
      pos = [0, 1];
    }
    const mode = image.repeating ? CK.TileMode.Repeat : CK.TileMode.Clamp,
      PREMUL = 1;
    const between = (f) => [start[0] + (end[0] - start[0]) * f, start[1] + (end[1] - start[1]) * f];
    if (image.kind === 'linear')
      return keep(
        CK.Shader.MakeLinearGradient(between(lo), between(hi), colors, pos, mode, undefined, PREMUL),
      );
    if (image.kind === 'conic') {
      const turn = CK.Matrix.rotated(((angle - 90) * Math.PI) / 180, centre[0], centre[1]);
      return keep(
        CK.Shader.MakeSweepGradient(
          centre[0],
          centre[1],
          colors,
          pos,
          mode,
          turn,
          PREMUL,
          lo * 360,
          hi * 360,
        ),
      );
    }
    const squash = CK.Matrix.multiply(CK.Matrix.translated(...centre), CK.Matrix.scaled(1, ry / rx));
    return keep(
      CK.Shader.MakeTwoPointConicalGradient(
        [0, 0],
        rx * Math.max(0, lo),
        [0, 0],
        rx * hi,
        colors,
        pos,
        mode,
        squash,
        PREMUL,
      ),
    );
  }

  // One background or mask layer over a border box.
  function imageLayer(layer, node, edge, radii, clip = true) {
    const { s, css } = node;
    if (!layer.image) return;
    const b = s.border || [0, 0, 0, 0];
    const pad = ['Top', 'Right', 'Bottom', 'Left'].map((side) => px(css['padding' + side]));
    const area = (name) => {
      const inset =
        name === 'border-box' ? [0, 0, 0, 0] : name === 'content-box' ? b.map((v, i) => v + pad[i]) : b;
      return [edge[0] + inset[3], edge[1] + inset[0], edge[2] - inset[1], edge[3] - inset[2]];
    };
    const origin = area(layer.origin);
    const ow = origin[2] - origin[0],
      oh = origin[3] - origin[1];
    if (ow <= 0 || oh <= 0) return;
    let entry;
    if (layer.image.kind === 'url') {
      entry = gfx.load(layer.image.url);
      if (!entry.ready) return;
    }
    const natural = entry && [entry.image.naturalWidth || ow, entry.image.naturalHeight || oh];
    let [sx, sy = 'auto'] = layer.size,
      w,
      h;
    if (sx === 'cover' || sx === 'contain') {
      if (natural) {
        const f = Math[sx === 'cover' ? 'max' : 'min'](ow / natural[0], oh / natural[1]);
        [w, h] = [natural[0] * f, natural[1] * f];
      } else [w, h] = [ow, oh];
    } else {
      w = resolve(sx, ow);
      h = resolve(sy, oh);
      const nw = natural ? natural[0] : ow,
        nh = natural ? natural[1] : oh;
      if (isNaN(w) && isNaN(h)) [w, h] = [nw, nh];
      else if (isNaN(w)) w = natural ? (h * nw) / nh : ow;
      else if (isNaN(h)) h = natural ? (w * nh) / nw : oh;
    }
    if (!(w > 0 && h > 0)) return;
    // A percentage aligns the same fraction of the picture and its area.
    const x = origin[0] + (resolve(layer.position[0], ow - w) || 0),
      y = origin[1] + (resolve(layer.position[1] || '50%', oh - h) || 0);
    const bounds = area(layer.clip === 'text' ? 'border-box' : layer.clip);
    canvas.save();
    if (clip) {
      if (radii) canvas.clipRRect(rrect(edge, radii), CK.ClipOp.Intersect, true);
      if (!radii || layer.clip !== 'border-box')
        canvas.clipRect(CK.LTRBRect(...bounds), CK.ClipOp.Intersect, false);
    }
    const [rx, ry = rx] = layer.repeat.split(' ');
    const across = rx !== 'no-repeat' && rx !== 'repeat-y',
      down = rx === 'repeat-y' || (ry !== 'no-repeat' && rx !== 'repeat-x');
    const x0 = across ? x - Math.ceil((x - bounds[0]) / w) * w : x,
      y0 = down ? y - Math.ceil((y - bounds[1]) / h) * h : y;
    let shader, picture;
    if (entry) picture = gfx.picture(entry.image, layer.image.url, w, h);
    else shader = gradientShader(layer.image, w, h);
    if (picture || shader) {
      let budget = 400;
      for (let ty = y0; ty < bounds[3] && budget > 0; ty += h) {
        for (let tx = x0; tx < bounds[2] && budget-- > 0; tx += w) {
          const p = paint();
          if (picture) {
            canvas.drawImageRectOptions(
              picture,
              CK.LTRBRect(0, 0, picture.width(), picture.height()),
              CK.XYWHRect(tx, ty, w, h),
              CK.FilterMode.Linear,
              CK.MipmapMode.None,
              p,
            );
          } else {
            canvas.save();
            canvas.translate(tx, ty);
            p.setShader(shader);
            canvas.drawRect(CK.XYWHRect(0, 0, w, h), p);
            canvas.restore();
          }
          if (!across) break;
        }
        if (!down) break;
      }
    }
    canvas.restore();
  }

  function backdropOf(node, edge, radii) {
    const { s, el } = node;
    if (!s.backdrop) return;
    let blur = 0,
      saturation = 1;
    for (const { name, value } of s.backdrop) {
      if (name === 'blur') blur = value;
      else if (name === 'saturate') saturation = value;
    }
    // A held lens opens the bar under it. The bar's own ::before then
    // carries the bar's material.
    const material = materialOf(el);
    const w = edge[2] - edge[0],
      h = edge[3] - edge[1];
    const outline = rrect(edge, radii);
    const shape = { x: edge[0], y: edge[1], w, h, outline, saturation };
    if (!material)
      return gfx.glass(canvas, { ...shape, blur, radius: radii ? Math.min(...radii.map(([x]) => x)) : 0 });
    const plain = material.surface === 'keyboard' || material.surface === 'floor';
    gfx.glass(canvas, {
      ...shape,
      blur: material.frost,
      tone: material.tone,
      dark: material.dark,
      shine: true,
      kind: plain ? 'plain' : material.kind,
      radius: Math.min(material.radius, w / 2, h / 2),
    });
  }

  function decorate(node) {
    const { s, box } = node;
    if (!box || !s.visible || (box.w <= 0 && box.h <= 0)) return;
    const reach = s.shadows.reduce(
      (most, shadow) => Math.max(most, shadow.blur + shadow.spread + Math.hypot(shadow.x, shadow.y)),
      0,
    );
    if (outside(box, reach + 4)) return;
    if (!(s.background || s.images || s.border || s.shadows.length || s.backdrop || s.outline)) return;
    const edge = snapped(box),
      radii = radiiOf(s, box.w, box.h);
    const outline = rrect(edge, radii);
    within(box, () => {
      const blurOf = (radius) => keep(CK.MaskFilter.MakeBlur(CK.BlurStyle.Normal, radius / 2, true));
      if (s.shadows.some((shadow) => !shadow.inset && shadow.color[3])) {
        canvas.save();
        canvas.clipRRect(outline, CK.ClipOp.Difference, true);
        for (const shadow of s.shadows.toReversed()) {
          if (shadow.inset || !shadow.color[3]) continue;
          const p = paint(shadow.color),
            g = shadow.spread;
          if (shadow.blur) p.setMaskFilter(blurOf(shadow.blur));
          const cast = rrect(edge, radii, [g, g, g, g]);
          for (const i of [0, 2]) cast[i] += shadow.x;
          for (const i of [1, 3]) cast[i] += shadow.y;
          canvas.drawRRect(cast, p);
        }
        canvas.restore();
      }
      backdropOf(node, edge, radii);
      const filled = s.backgroundClip === 'padding-box' ? rrect(edge, radii, negative(s.border)) : outline;
      if (s.background && s.backgroundClip !== 'text') {
        if (radii) canvas.drawRRect(filled, paint(s.background));
        else {
          const p = paint(s.background);
          if (box.m === identity) p.setAntiAlias(false);
          canvas.drawRect(filled.subarray(0, 4), p);
        }
      }
      if (s.images) for (const layer of s.images.toReversed()) imageLayer(layer, node, edge, radii);
      if (s.shadows.some((shadow) => shadow.inset && shadow.color[3])) {
        const inner = rrect(edge, radii, negative(s.border));
        canvas.save();
        canvas.clipRRect(inner, CK.ClipOp.Intersect, true);
        for (const shadow of s.shadows.toReversed()) {
          if (!shadow.inset || !shadow.color[3]) continue;
          const p = paint(shadow.color),
            g = -shadow.spread;
          if (shadow.blur) p.setMaskFilter(blurOf(shadow.blur));
          const hole = rrect(Array.from(inner.subarray(0, 4)), radii, [g, g, g, g]);
          for (const i of [0, 2]) hole[i] += shadow.x;
          for (const i of [1, 3]) hole[i] += shadow.y;
          const far = shadow.blur * 2 + Math.abs(shadow.x) + Math.abs(shadow.y) + Math.abs(g) + 10;
          canvas.drawDRRect(rrect(edge, null, [far, far, far, far]), hole, p);
        }
        canvas.restore();
      }
      if (s.border) borderOf(s, edge, radii, outline);
      if (s.outline) {
        const { width, offset, color } = s.outline,
          o = offset + width;
        canvas.drawDRRect(
          rrect(edge, radii, [o, o, o, o]),
          rrect(edge, radii, [offset, offset, offset, offset]),
          paint(color),
        );
      }
    });
  }
  function borderOf(s, edge, radii, outline) {
    const { border: b, borderColor: c, borderStyle: k } = s;
    const shown = [0, 1, 2, 3].filter((i) => b[i] && c[i][3] && k[i] !== 'none' && k[i] !== 'hidden');
    if (!shown.length) return;
    const inner = rrect(edge, radii, negative(b));
    const same =
      shown.length === [0, 1, 2, 3].filter((i) => b[i]).length &&
      shown.every((i) => c[i].join() === c[shown[0]].join() && k[i] === k[shown[0]]);
    const dashed = k[shown[0]] === 'dashed' || k[shown[0]] === 'dotted';
    if (same && !dashed) {
      canvas.drawDRRect(outline, inner, paint(c[shown[0]]));
      return;
    }
    if (same && shown.length === 4) {
      const width = b[0],
        p = paint(c[0]),
        half = [-width / 2, -width / 2, -width / 2, -width / 2];
      p.setStyle(CK.PaintStyle.Stroke);
      p.setStrokeWidth(width);
      const dot = k[0] === 'dotted';
      if (dot) p.setStrokeCap(CK.StrokeCap.Round);
      p.setPathEffect(keep(CK.PathEffect.MakeDash(dot ? [0.01, width * 2] : [width * 2.5, width * 2])));
      canvas.drawRRect(rrect(edge, radii, half), p);
      return;
    }
    // Sides of different colours meet along the diagonal of their corner.
    const [x0, y0, x1, y1] = edge,
      [t, r, bt, l] = b;
    const quads = [
      [x0, y0, x1, y0, x1 - r, y0 + t, x0 + l, y0 + t],
      [x1, y0, x1, y1, x1 - r, y1 - bt, x1 - r, y0 + t],
      [x1, y1, x0, y1, x0 + l, y1 - bt, x1 - r, y1 - bt],
      [x0, y1, x0, y0, x0 + l, y0 + t, x0 + l, y1 - bt],
    ];
    for (const i of shown) {
      const q = quads[i];
      const side = keep(
        CK.Path.MakeFromCmds([
          CK.MOVE_VERB,
          q[0],
          q[1],
          CK.LINE_VERB,
          q[2],
          q[3],
          CK.LINE_VERB,
          q[4],
          q[5],
          CK.LINE_VERB,
          q[6],
          q[7],
          CK.CLOSE_VERB,
        ]),
      );
      canvas.save();
      canvas.clipPath(side, CK.ClipOp.Intersect, true);
      canvas.drawDRRect(outline, inner, paint(c[i]));
      canvas.restore();
    }
  }

  function clipPathOf(text, w, h) {
    const match = text.match(/^([a-z]+)\(([\s\S]*?)\)(?:\s+[a-z-]+)?$/);
    if (!match) return null;
    const [, kind, value] = match;
    if (kind === 'path') {
      const d = value.match(/["']([\s\S]*)["']/)?.[1],
        even = /^\s*evenodd/.test(value);
      const path = d && keep(CK.Path.MakeFromSVGString(d));
      if (path && even) path.setFillType(CK.FillType.EvenOdd);
      return path && { path };
    }
    if (kind === 'inset') {
      const [box, round] = value.split(/\s*round\s*/);
      const parts = split(box, ' ');
      const [t, r = t, b = t, l = r] = parts;
      const edge = [resolve(l, w), resolve(t, h), w - resolve(r, w), h - resolve(b, h)];
      const width = edge[2] - edge[0],
        height = edge[3] - edge[1];
      if (width <= 0 || height <= 0) return { rect: [0, 0, 0, 0] };
      if (!round) return { rect: edge };
      const [a, bb = a, c = a, d = bb] = split(round.split('/')[0], ' ');
      return { rrect: rrect(edge, radiiOf({ radii: [a, bb, c, d] }, width, height)) };
    }
    if (kind === 'circle' || kind === 'ellipse') {
      const [size, at = '50% 50%'] = value.split(/\s*at\s*/);
      const [cx, cy = '50%'] = split(at, ' '),
        x = resolve(cx, w),
        y = resolve(cy, h);
      const parts = split(size, ' ');
      const rx = parts[0]
        ? resolve(parts[0], kind === 'circle' ? Math.hypot(w, h) / Math.SQRT2 : w)
        : Math.min(x, y, w - x, h - y);
      const ry = kind === 'ellipse' && parts[1] ? resolve(parts[1], h) : rx;
      return { rrect: CK.RRectXY(CK.LTRBRect(x - rx, y - ry, x + rx, y + ry), rx, ry) };
    }
    if (kind === 'polygon') {
      const commands = split(value.replace(/^(evenodd|nonzero),/, '')).flatMap((point, i) => {
        const [x, y] = split(point, ' ');
        return [i ? CK.LINE_VERB : CK.MOVE_VERB, resolve(x, w), resolve(y, h)];
      });
      const path = keep(CK.Path.MakeFromCmds([...commands, CK.CLOSE_VERB]));
      return path && { path };
    }
    return null;
  }

  function filterOf(list) {
    let filter = null;
    for (const { name, value, shadow } of list) {
      if (name === 'blur') filter = keep(CK.ImageFilter.MakeBlur(value, value, CK.TileMode.Decal, filter));
      else if (name === 'drop-shadow')
        filter = keep(
          CK.ImageFilter.MakeDropShadow(
            shadow.x,
            shadow.y,
            shadow.blur,
            shadow.blur,
            gfx.color(shadow.color),
            filter,
          ),
        );
      else {
        let m;
        const v = value,
          o = (1 - v) / 2;
        if (name === 'saturate') m = saturationMatrix(v);
        else if (name === 'grayscale') m = saturationMatrix(1 - Math.min(1, v));
        else if (name === 'brightness') m = [v, 0, 0, 0, 0, 0, v, 0, 0, 0, 0, 0, v, 0, 0, 0, 0, 0, 1, 0];
        else if (name === 'contrast') m = [v, 0, 0, 0, o, 0, v, 0, 0, o, 0, 0, v, 0, o, 0, 0, 0, 1, 0];
        else if (name === 'invert')
          m = [1 - 2 * v, 0, 0, 0, v, 0, 1 - 2 * v, 0, 0, v, 0, 0, 1 - 2 * v, 0, v, 0, 0, 0, 1, 0];
        else if (name === 'opacity') m = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, v, 0];
        else continue;
        filter = keep(CK.ImageFilter.MakeColorFilter(keep(CK.ColorFilter.MakeMatrix(m)), filter));
      }
    }
    return filter;
  }

  function drawText(run) {
    const { t, lines, box } = run;
    if (!t.color[3] || outside(box, 40)) return;
    within(box, () => {
      const shadowed = t.shadows.filter((shadow) => shadow.color[3]);
      for (const line of lines) {
        for (const shadow of shadowed) {
          const p = paint();
          if (shadow.blur)
            p.setImageFilter(
              keep(CK.ImageFilter.MakeBlur(shadow.blur / 2, shadow.blur / 2, CK.TileMode.Decal, null)),
            );
          const x = line.x + shadow.x,
            y = line.y + shadow.y;
          // The line's ink, so that the blur does not cover the screen.
          canvas.saveLayer(p, CK.LTRBRect(x - t.size, y - t.size * 1.5, x + box.w + t.size, y + t.size));
          gfx.text(canvas, line.text, line.font, line.x + shadow.x, line.y + shadow.y, shadow.color, line);
          canvas.restore();
        }
        gfx.text(canvas, line.text, line.font, line.x, line.y, t.color, line);
        if (t.line) {
          const thick = Math.max(1 / gfx.ratio, t.size / 16);
          const y = /through/.test(t.line.kind) ? line.y - t.size * 0.28 : line.y + t.size * 0.12;
          canvas.drawRect(CK.XYWHRect(line.x, y, line.width, thick), paint(t.line.color));
        }
      }
    });
  }

  // Replaced elements draw inside their content box.
  function contentBox(node) {
    const { box, css, s } = node,
      b = s.border || [0, 0, 0, 0];
    return [
      b[3] + px(css.paddingLeft),
      b[0] + px(css.paddingTop),
      box.w - b[1] - px(css.paddingRight),
      box.h - b[2] - px(css.paddingBottom),
    ];
  }
  function fit(node, nw, nh) {
    const [x0, y0, x1, y1] = contentBox(node),
      w = x1 - x0,
      h = y1 - y0;
    const mode = node.css.objectFit;
    let iw = w,
      ih = h;
    if (mode && mode !== 'fill' && nw && nh) {
      let f = Math.min(w / nw, h / nh);
      if (mode === 'cover') f = Math.max(w / nw, h / nh);
      else if (mode === 'none') f = 1;
      else if (mode === 'scale-down') f = Math.min(1, f);
      [iw, ih] = [nw * f, nh * f];
    }
    const [px0 = '50%', py0 = '50%'] = (node.css.objectPosition || '50% 50%').split(' ');
    return {
      x: x0 + (resolve(px0, w - iw) || 0),
      y: y0 + (resolve(py0, h - ih) || 0),
      w: iw,
      h: ih,
      clip: [x0, y0, x1, y1],
    };
  }
  function drawPicture(node, picture, nw, nh) {
    if (!picture) return;
    const at = fit(node, nw, nh),
      { s, box } = node;
    const [dx, dy] = snapped(box);
    within(box, () => {
      canvas.translate(dx, dy);
      const radii = radiiOf(s, box.w, box.h);
      if (radii) canvas.clipRRect(rrect(snapped(box), radii, negative(s.border)), CK.ClipOp.Intersect, true);
      else if (at.w > at.clip[2] - at.clip[0] + 0.01 || at.h > at.clip[3] - at.clip[1] + 0.01)
        canvas.clipRect(CK.LTRBRect(...at.clip), CK.ClipOp.Intersect, false);
      canvas.drawImageRectOptions(
        picture,
        CK.LTRBRect(0, 0, picture.width(), picture.height()),
        CK.XYWHRect(at.x, at.y, at.w, at.h),
        CK.FilterMode.Linear,
        CK.MipmapMode.None,
        null,
      );
    });
  }
  function drawReplaced(node) {
    const { el, s, box } = node;
    if (!s.visible || !box || box.w <= 0 || box.h <= 0 || outside(box, 0)) return;
    const tag = el.tagName;
    if (tag === 'IMG') {
      if (!el.complete || !el.naturalWidth) return;
      const at = fit(node, el.naturalWidth, el.naturalHeight),
        url = el.currentSrc || el.src;
      const same =
        /^(data|blob):/.test(url) ||
        el.crossOrigin !== null ||
        new URL(url, location.href).origin === location.origin;
      const entry = same ? { ready: true, image: el } : gfx.load(url);
      if (entry.ready)
        drawPicture(node, gfx.picture(entry.image, url, at.w, at.h), el.naturalWidth, el.naturalHeight);
    } else if (tag === 'CANVAS') {
      const list = swift.get(el);
      if (list) {
        const [x0, y0, x1, y1] = snapped(box);
        within(box, () => {
          canvas.clipRect(CK.LTRBRect(x0, y0, x1, y1), CK.ClipOp.Intersect, false);
          canvas.translate(x0, y0);
          canvas.scale(box.w / list.w, box.h / list.h);
          displayList(canvas, list);
        });
      } else drawPicture(node, gfx.canvasImage(el, fresh.has(el)), el.width, el.height);
      fresh.delete(el);
    } else if (tag === 'VIDEO') {
      if (el.readyState > 1) drawPicture(node, gfx.canvasImage(el, true), el.videoWidth, el.videoHeight);
    } else if (tag === 'svg' || tag === 'SVG') drawSVG(node);
    else if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') drawField(node);
  }

  // ---- Vector pictures ----
  const complex = 'text,use,image,filter,mask,clipPath,pattern,foreignObject';
  function drawSVG(node) {
    const { el, box, css } = node;
    if (el.querySelector(complex)) return rasterSVG(node);
    const [x0, y0, x1, y1] = contentBox(node);
    within(box, () => {
      if (css.overflowX !== 'visible')
        canvas.clipRect(CK.LTRBRect(x0, y0, x1, y1), CK.ClipOp.Intersect, true);
      canvas.translate(x0, y0);
      const visit = (parent) => {
        for (const child of parent.children) {
          const tag = child.tagName;
          if (tag === 'defs' || tag === 'title' || tag === 'desc' || tag === 'style') continue;
          const c = styleOfShape(child);
          if (c.display === 'none' || !c.opacity) continue;
          const grouped = c.opacity < 1 && (tag === 'g' || tag === 'a' || tag === 'svg');
          if (grouped) canvas.saveLayer(paint(null, c.opacity), null);
          if (tag === 'g' || tag === 'a' || tag === 'svg') visit(child);
          else if (c.visible) drawShape(child, c, grouped ? 1 : c.opacity);
          if (grouped) canvas.restore();
        }
      };
      visit(el);
    });
  }
  const shapes = new WeakMap();
  function styleOfShape(el) {
    const old = shapes.get(el);
    if (old?.epoch === epoch && !old.moving) return old;
    const css = el.ownerDocument.defaultView.getComputedStyle(el);
    const c = {
      epoch,
      moving: gfx.moving?.has(el),
      display: css.display,
      visible: css.visibility === 'visible',
      opacity: +css.opacity,
    };
    if (c.display !== 'none' && !/^(g|a|svg)$/.test(el.tagName)) {
      c.fill = css.fill;
      c.fillOpacity = +css.fillOpacity;
      c.even = css.fillRule === 'evenodd';
      c.stroke = css.stroke;
      c.width = px(css.strokeWidth);
      c.strokeOpacity = +css.strokeOpacity;
      c.cap = css.strokeLinecap;
      c.join = css.strokeLinejoin;
      c.miter = +css.strokeMiterlimit;
      c.dash = css.strokeDasharray === 'none' ? null : css.strokeDasharray.split(/[\s,]+/).map(px);
      c.phase = px(css.strokeDashoffset);
      c.first = css.paintOrder.startsWith('stroke');
      c.d = css.d?.match(/^path\("([\s\S]*)"\)$/)?.[1];
    }
    shapes.set(el, c);
    return c;
  }
  function pathData(el, c) {
    const v = (name) => el[name]?.baseVal.value || 0;
    switch (el.tagName) {
      case 'path':
        return c.d || el.getAttribute('d');
      case 'line':
        return `M${v('x1')} ${v('y1')}L${v('x2')} ${v('y2')}`;
      case 'polyline':
      case 'polygon':
        return 'M' + (el.getAttribute('points') || '').trim() + (el.tagName === 'polygon' ? 'Z' : '');
      case 'circle':
      case 'ellipse': {
        const rx = el.tagName === 'circle' ? v('r') : v('rx'),
          ry = el.tagName === 'circle' ? rx : v('ry');
        return `M${v('cx') + rx} ${v('cy')}a${rx} ${ry} 0 1 1 ${-2 * rx} 0a${rx} ${ry} 0 1 1 ${2 * rx} 0Z`;
      }
      case 'rect': {
        const w = v('width'),
          h = v('height'),
          x = v('x'),
          y = v('y');
        let rx = el.hasAttribute('rx') ? v('rx') : v('ry'),
          ry = el.hasAttribute('ry') ? v('ry') : rx;
        rx = Math.min(rx, w / 2);
        ry = Math.min(ry, h / 2);
        if (!rx || !ry) return `M${x} ${y}h${w}v${h}h${-w}Z`;
        return `M${x + rx} ${y}h${w - 2 * rx}a${rx} ${ry} 0 0 1 ${rx} ${ry}v${h - 2 * ry}a${rx} ${ry} 0 0 1 ${-rx} ${ry}h${2 * rx - w}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}v${2 * ry - h}a${rx} ${ry} 0 0 1 ${rx} ${-ry}Z`;
      }
    }
  }
  const vectors = new Map();
  function vector(d) {
    let path = vectors.get(d);
    if (path === undefined) {
      if (vectors.size > 600) {
        for (const old of vectors.values()) old?.delete();
        vectors.clear();
      }
      vectors.set(d, (path = CK.Path.MakeFromSVGString(d)));
    }
    return path;
  }
  function paintServer(el, value, path) {
    const id = value.match(/^url\(["']?[^#"']*#([^"')]+)/)?.[1];
    if (!id) return null;
    const server = el.ownerDocument.getElementById(id);
    if (!server || !/^(linear|radial)Gradient$/.test(server.tagName)) return null;
    const stops = [...server.querySelectorAll('stop')].map((stop) => {
      const css = getComputedStyle(stop);
      return [stop.offset.baseVal, withAlpha(parseColor(css.stopColor), +css.stopOpacity)];
    });
    if (!stops.length) return null;
    if (stops.length === 1) stops.push(stops[0]);
    const user = server.gradientUnits.baseVal === 1;
    const [bx0, by0, bx1, by1] = path.getBounds();
    const v = (name) =>
      server[name].baseVal.valueInSpecifiedUnits / (server[name].baseVal.unitType === 2 ? 100 : 1);
    let local = user ? CK.Matrix.identity() : [bx1 - bx0, 0, bx0, 0, by1 - by0, by0, 0, 0, 1];
    const own = server.gradientTransform.baseVal.consolidate()?.matrix;
    if (own) local = CK.Matrix.multiply(local, [own.a, own.c, own.e, own.b, own.d, own.f, 0, 0, 1]);
    const colors = stops.map(([, color]) => gfx.color(color)),
      pos = stops.map(([at]) => at),
      mode = CK.TileMode.Clamp;
    return keep(
      server.tagName === 'linearGradient'
        ? CK.Shader.MakeLinearGradient([v('x1'), v('y1')], [v('x2'), v('y2')], colors, pos, mode, local)
        : CK.Shader.MakeRadialGradient([v('cx'), v('cy')], v('r'), colors, pos, mode, local),
    );
  }
  function drawShape(el, c, opacity) {
    const filled = c.fill !== 'none',
      stroked = c.stroke !== 'none' && c.width > 0;
    if (!filled && !stroked) return;
    const d = pathData(el, c),
      path = d && vector(d);
    const t = path && el.getCTM();
    if (!t) return;
    canvas.save();
    canvas.concat([t.a, t.c, t.e, t.b, t.d, t.f, 0, 0, 1]);
    const ink = (value, alpha) => {
      const shader = value.startsWith('url(') ? paintServer(el, value, path) : null;
      if (!shader) return paint(parseColor(value), alpha);
      const p = paint(null, alpha);
      p.setShader(shader);
      return p;
    };
    const fill = () => {
      if (!filled) return;
      path.setFillType(c.even ? CK.FillType.EvenOdd : CK.FillType.Winding);
      canvas.drawPath(path, ink(c.fill, c.fillOpacity * opacity));
    };
    const stroke = () => {
      if (!stroked) return;
      const p = ink(c.stroke, c.strokeOpacity * opacity);
      p.setStyle(CK.PaintStyle.Stroke);
      p.setStrokeWidth(c.width);
      p.setStrokeMiter(c.miter);
      p.setStrokeCap(CK.StrokeCap[c.cap === 'round' ? 'Round' : c.cap === 'square' ? 'Square' : 'Butt']);
      p.setStrokeJoin(CK.StrokeJoin[c.join === 'round' ? 'Round' : c.join === 'bevel' ? 'Bevel' : 'Miter']);
      if (c.dash?.some(Boolean))
        p.setPathEffect(
          keep(CK.PathEffect.MakeDash(c.dash.length % 2 ? [...c.dash, ...c.dash] : c.dash, c.phase)),
        );
      canvas.drawPath(path, p);
    };
    if (c.first) stroke();
    fill();
    if (!c.first) stroke();
    canvas.restore();
  }
  // Text, masks and filters inside a picture go through the browser's own
  // SVG image decoder.
  const inherited = [
    'fill',
    'fill-opacity',
    'fill-rule',
    'stroke',
    'stroke-width',
    'stroke-opacity',
    'stroke-linecap',
    'stroke-linejoin',
    'stroke-dasharray',
    'opacity',
    'font',
    'letter-spacing',
    'text-anchor',
    'display',
    'visibility',
    'color',
  ];
  const serialised = new WeakMap();
  function rasterSVG(node) {
    const { el, box } = node;
    let entry = serialised.get(el);
    const mark = epoch + ':' + el.childElementCount + ':' + box.w.toFixed(1);
    if (entry?.mark !== mark) {
      const copy = el.cloneNode(true);
      const from = [el, ...el.querySelectorAll('*')],
        to = [copy, ...copy.querySelectorAll('*')];
      from.forEach((source, i) => {
        const css = getComputedStyle(source);
        to[i].setAttribute(
          'style',
          inherited.map((name) => name + ':' + css.getPropertyValue(name)).join(';'),
        );
      });
      copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      copy.setAttribute('width', box.w);
      copy.setAttribute('height', box.h);
      const url = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
      entry = { mark, url, old: entry?.shown };
      serialised.set(el, entry);
    }
    const next = gfx.load(entry.url);
    if (next.ready) entry.shown = entry.url;
    const url = next.ready ? entry.url : entry.old;
    if (url) drawPicture(node, gfx.picture(gfx.load(url).image, url, box.w, box.h), box.w, box.h);
  }

  // ---- Fields ----
  let caret = null;
  function drawField(node) {
    const { el, css } = node;
    const type = el.type,
      doc = el.ownerDocument;
    if (type === 'hidden' || type === 'file') return;
    if (type === 'range') return drawRange(node);
    if (type === 'checkbox' || type === 'radio') return drawCheck(node);
    const t = (node.entry.text ??= readText(css));
    node.entry.color = css.color;
    let text = el.tagName === 'SELECT' ? el.selectedOptions[0]?.label || '' : el.value,
      color = t.color;
    if (type === 'password') text = '•'.repeat(text.length);
    const empty = !text;
    if (empty) {
      text = el.placeholder || '';
      const hint = doc.defaultView.getComputedStyle(el, '::placeholder');
      color = withAlpha(parseColor(hint.color), +hint.opacity || 1);
    }
    const [x0, y0, x1, y1] = contentBox(node),
      font = t.font + '|' + t.spacing + '||' + t.tail;
    const metric = gfx.textMetrics(font, 'Hg'),
      extent = metric.ascent + metric.descent;
    const line = px(css.lineHeight) || extent,
      area = el.tagName === 'TEXTAREA';
    const measure = (part) => (part ? gfx.textMetrics(font, part).width : 0);
    const rows = [];
    if (area) {
      let at = 0;
      for (const paragraph of text.split('\n')) {
        let from = 0,
          row = '';
        for (const word of paragraph.match(/\s*\S+|\s+$/g) || ['']) {
          if (row && measure(row + word) > x1 - x0 + 0.5) {
            rows.push({ text: row, at: at + from });
            from += row.length;
            row = '';
          }
          row += word;
        }
        rows.push({ text: row, at: at + from });
        at += paragraph.length + 1;
      }
    } else rows.push({ text, at: 0 });
    within(node.box, () => {
      canvas.clipRect(CK.LTRBRect(x0 - 1, y0, x1 + 1, y1), CK.ClipOp.Intersect, false);
      const active = doc.activeElement === el && !el.readOnly && !el.disabled;
      const start = active && el.selectionStart !== null ? el.selectionStart : -1,
        end = el.selectionEnd;
      rows.forEach((row, i) => {
        const width = measure(row.text);
        let x = x0 - el.scrollLeft;
        if (t.align === 'center') x = x0 + (x1 - x0 - width) / 2;
        else if (/^(right|end)$/.test(t.align)) x = x1 - width;
        const top = area ? y0 + i * line - el.scrollTop : (y0 + y1 - line) / 2;
        const baseline = Math.round((top + (line - extent) / 2 + metric.ascent) * gfx.ratio) / gfx.ratio;
        const tint = css.caretColor === 'auto' ? t.color : parseColor(css.caretColor);
        const from = start - row.at,
          to = end - row.at,
          length = empty ? 0 : row.text.length;
        if (active && end > start && to > 0 && from < length) {
          const a = measure(row.text.slice(0, Math.max(0, from))),
            b = measure(row.text.slice(0, Math.min(length, to)));
          canvas.drawRect(CK.LTRBRect(x + a, top, x + b, top + line), paint(withAlpha(tint, 0.25)));
        }
        gfx.text(canvas, row.text, font, x, baseline, color);
        if (
          active &&
          start === end &&
          from >= 0 &&
          from <= length &&
          (from < length || i === rows.length - 1 || rows[i + 1].at > start)
        ) {
          caret = { key: start + ':' + text.length };
          const shown = blink(caret.key);
          if (shown)
            canvas.drawRRect(
              CK.RRectXY(
                CK.XYWHRect(
                  x + (empty ? 0 : measure(row.text.slice(0, from))) - 0.5,
                  top + (line - extent) / 2,
                  2,
                  extent,
                ),
                1,
                1,
              ),
              paint(tint),
            );
        }
      });
    });
  }
  let blinkKey,
    blinkStart = 0;
  function blink(key) {
    if (key !== blinkKey) {
      blinkKey = key;
      blinkStart = performance.now();
    }
    return Math.floor((performance.now() - blinkStart) / 530) % 2 === 0;
  }
  function drawRange(node) {
    const { el, box, css } = node;
    if (css.appearance === 'none' && el.dataset.apPainted !== undefined) return;
    const min = +el.min || 0,
      max = el.max === '' ? 100 : +el.max,
      f = max > min ? (el.value - min) / (max - min) : 0;
    const accent = css.accentColor === 'auto' ? [0, 0.533, 1, 1] : parseColor(css.accentColor);
    within(box, () => {
      const y = box.h / 2,
        knob = Math.min(24, box.h),
        x = knob / 2 + f * (box.w - knob);
      canvas.drawRRect(CK.RRectXY(CK.XYWHRect(0, y - 2, box.w, 4), 2, 2), paint([0.47, 0.47, 0.5, 0.2]));
      canvas.drawRRect(CK.RRectXY(CK.XYWHRect(0, y - 2, x, 4), 2, 2), paint(accent));
      const shade = paint([0, 0, 0, 0.18]);
      shade.setMaskFilter(keep(CK.MaskFilter.MakeBlur(CK.BlurStyle.Normal, 3, true)));
      canvas.drawCircle(x, y + 1.5, knob / 2, shade);
      canvas.drawCircle(x, y, knob / 2, paint([1, 1, 1, 1]));
    });
  }
  function drawCheck({ el, box, css }) {
    if (css.appearance === 'none') return;
    const accent = css.accentColor === 'auto' ? [0, 0.533, 1, 1] : parseColor(css.accentColor);
    within(box, () => {
      const r = el.type === 'radio' ? box.w / 2 : 3,
        shape = CK.RRectXY(CK.LTRBRect(0.5, 0.5, box.w - 0.5, box.h - 0.5), r, r);
      const p = paint(el.checked ? accent : [0.46, 0.46, 0.46, 1]);
      if (!el.checked) {
        p.setStyle(CK.PaintStyle.Stroke);
        p.setStrokeWidth(1);
      }
      canvas.drawRRect(shape, p);
      if (!el.checked) return;
      const mark = paint([1, 1, 1, 1]);
      if (el.type === 'radio') return canvas.drawCircle(box.w / 2, box.h / 2, box.w / 5, mark);
      mark.setStyle(CK.PaintStyle.Stroke);
      mark.setStrokeWidth(box.w / 7);
      const w = box.w,
        h = box.h;
      canvas.drawPath(
        keep(
          CK.Path.MakeFromCmds([
            CK.MOVE_VERB,
            w * 0.24,
            h * 0.52,
            CK.LINE_VERB,
            w * 0.42,
            h * 0.7,
            CK.LINE_VERB,
            w * 0.76,
            h * 0.3,
          ]),
        ),
        mark,
      );
    });
  }

  // ---- Order ----
  function flow(node) {
    const clip = node.box && (node.s.clipX || node.s.clipY) && node.flow.length;
    if (clip) {
      canvas.save();
      clipOverflow(node);
    }
    for (const item of node.flow) {
      if (item.lines) drawText(item);
      else {
        decorate(item);
        contents(item);
        flow(item);
      }
    }
    if (clip) canvas.restore();
  }
  function contents(node) {
    if (node.generated) return;
    if (node.el.tagName === 'IFRAME') {
      if (!node.child || !node.box) return;
      canvas.save();
      clipTo(node.box, () =>
        canvas.clipRect(CK.LTRBRect(0, 0, node.box.w, node.box.h), CK.ClipOp.Intersect, false),
      );
      drawDocument(node.child, node.box);
      canvas.restore();
    } else drawReplaced(node);
  }
  function draw(node) {
    const { s, box } = node;
    const effects = s.opacity < 1 || s.filter || s.blend || s.mask;
    canvas.save();
    if (s.clipPath && box) {
      const shape = clipPathOf(s.clipPath, box.w, box.h);
      if (shape) {
        clipTo(box, () => {
          if (shape.path) canvas.clipPath(shape.path, CK.ClipOp.Intersect, true);
          else if (shape.rrect) canvas.clipRRect(shape.rrect, CK.ClipOp.Intersect, true);
          else canvas.clipRect(CK.LTRBRect(...shape.rect), CK.ClipOp.Intersect, true);
        });
      }
    }
    const outer = canvas,
      group = effects && gfx.group(outer);
    if (group) canvas = group.canvas;
    // A mask reaches everywhere, which would make the layer cover the screen.
    // It hides what lies outside the box anyway.
    if (group && s.mask && box)
      clipTo(box, () => canvas.clipRect(CK.LTRBRect(0, 0, box.w, box.h), CK.ClipOp.Intersect, false));
    decorate(node);
    contents(node);
    const over = node.over.sort((a, b) => a.z - b.z);
    let i = 0;
    for (; i < over.length && over[i].z < 0; i++) place(node, over[i]);
    flow(node);
    for (; i < over.length; i++) place(node, over[i]);
    if (group) {
      if (s.mask && box) maskOver(node);
      canvas = outer;
      const p = paint(null, s.opacity);
      if (s.filter) p.setImageFilter(filterOf(s.filter));
      if (s.blend && blends[s.blend]) p.setBlendMode(CK.BlendMode[blends[s.blend]]);
      group.end(p);
    }
    canvas.restore();
  }
  function place(context, { node, clips }) {
    const own = context.box && (context.s.clipX || context.s.clipY) && node.s.position !== 'fixed';
    if (!own && !clips.length) return draw(node);
    canvas.save();
    if (own) clipOverflow(context);
    for (const clip of clips) clipOverflow(clip);
    draw(node);
    canvas.restore();
  }
  function maskOver(node) {
    const { s, box } = node;
    const p = paint();
    p.setBlendMode(CK.BlendMode.DstIn);
    canvas.saveLayer(p, null);
    within(box, () => {
      const edge = [0, 0, box.w, box.h];
      const operators = { add: 'SrcOver', subtract: 'SrcOut', intersect: 'SrcIn', exclude: 'Xor' };
      s.mask.toReversed().forEach((layer, i) => {
        const q = paint();
        q.setBlendMode(CK.BlendMode[i ? operators[layer.composite] || 'SrcOver' : 'SrcOver']);
        canvas.saveLayer(q, null);
        imageLayer(layer, node, edge, null);
        canvas.restore();
      });
    });
    canvas.restore();
  }
  function drawDocument(tree, box) {
    const { node, top, ground } = tree;
    const area = box
      ? { m: identity, x: box.x, y: box.y, w: box.w, h: box.h }
      : { m: identity, x: 0, y: 0, w: view.width, h: view.height };
    if (ground?.background)
      canvas.drawRect(CK.XYWHRect(area.x, area.y, area.w, area.h), paint(ground.background));
    draw(node);
    for (const { node: dialog, scrim } of top) {
      if (scrim) {
        within(area, () => {
          if (scrim.backdrop) {
            const blur = scrim.backdrop.find(({ name }) => name === 'blur')?.value || 0;
            gfx.glass(canvas, {
              x: 0,
              y: 0,
              w: area.w,
              h: area.h,
              outline: CK.RRectXY(CK.XYWHRect(0, 0, area.w, area.h), 0, 0),
              blur,
              saturation: scrim.backdrop.find(({ name }) => name === 'saturate')?.value ?? 1,
            });
          }
          canvas.drawRect(CK.XYWHRect(0, 0, area.w, area.h), paint(scrim.color));
        });
      }
      draw(dialog);
    }
  }

  let tree = null;
  return {
    invalidate() {
      epoch++;
    },
    refresh,
    // Reads the layout, unless only a picture changed since the last frame.
    read(size, watch) {
      view = size;
      missing.clear();
      tree = readDocument(document, { x: 0, y: 0, top: [], watch });
    },
    draw(target) {
      canvas = target;
      caret = null;
      if (tree) drawDocument(tree, null);
      return { caret: !!caret, missing };
    },
  };
}
