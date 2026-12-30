// Canvas mode. Everything the phone shows is painted by Skia (CanvasKit,
// BSD-3-Clause) into one canvas. The page stays laid out underneath, fully
// transparent, because it still receives touches, typing and VoiceOver.
import InitCanvasKit from 'canvaskit-wasm';
import { createGraphics } from './graphics.js';
import { createDisplayList } from './display-list.js';
import { createMirror } from './mirror.js';

const drawing = {
  CanvasRenderingContext2D: [
    'clearRect',
    'fillRect',
    'strokeRect',
    'fill',
    'stroke',
    'drawImage',
    'putImageData',
    'fillText',
    'strokeText',
    'reset',
  ],
  WebGLRenderingContext: ['drawArrays', 'drawElements', 'clear'],
  WebGL2RenderingContext: [
    'drawArrays',
    'drawElements',
    'drawArraysInstanced',
    'drawElementsInstanced',
    'drawRangeElements',
    'clear',
  ],
  GPUCanvasContext: ['getCurrentTexture'],
};

export async function startSkia({ base, material }) {
  const canvas = document.createElement('canvas');
  canvas.dataset.apSkia = '';
  canvas.setAttribute('aria-hidden', 'true');
  const sentinel = document.createElement('div');
  sentinel.dataset.apSkia = '';
  const CK = await InitCanvasKit({ locateFile: (file) => new URL(file, base).href });
  // Skia's own drawing goes through the same prototypes that we watch, and
  // its canvas is one we skip.
  const gfx = createGraphics(CK, canvas);
  const fresh = new Set(),
    swift = new WeakMap(),
    hooked = new WeakSet(),
    frames = new WeakMap();
  const list = createDisplayList(gfx);
  const mirror = createMirror(gfx, { displayList: list, swift, fresh, material });
  const stats = { reads: 0, readTime: 0, drawTime: 0 };

  // A mutation during an animation frame should reach the canvas in that same
  // frame. Observers of size run last, after every callback and layout, so a
  // hidden element changes size whenever a frame is due.
  let side = 1,
    layout = true,
    everything = true,
    queued = false;
  const touched = new Set();
  function schedule() {
    if (queued) return;
    queued = true;
    side = side === 1 ? 2 : 1;
    sentinel.style.width = side + 'px';
  }
  const dirty = () => {
    layout = true;
    schedule();
  };
  const restyle = () => {
    everything = true;
    dirty();
  };
  gfx.onChange = schedule;

  function hook(view) {
    if (hooked.has(view)) return;
    hooked.add(view);
    for (const [name, methods] of Object.entries(drawing)) {
      const prototype = view[name]?.prototype;
      if (!prototype) continue;
      for (const method of methods) {
        const original = prototype[method];
        if (!original) continue;
        prototype[method] = function (...args) {
          const target = this.canvas;
          if (target !== canvas && target?.nodeType === 1) {
            fresh.add(target);
            schedule();
          }
          return original.apply(this, args);
        };
      }
    }
    // Maps redraw only when they move. Keep their last frame readable.
    const prototype = view.HTMLCanvasElement?.prototype,
      getContext = prototype?.getContext;
    if (!getContext) return;
    prototype.getContext = function (type, options) {
      return getContext.call(
        this,
        type,
        /^webgl/.test(type) && this !== canvas ? { ...options, preserveDrawingBuffer: true } : options,
      );
    };
  }

  const inheritsNothing =
    /^(?:\s*(?:transform|translate|scale|rotate|opacity|left|top|right|bottom|width|height|min-height|max-height|margin[a-z-]*|will-change|transition[a-z-]*)\s*:[^;]*;?)*\s*$/;
  function observe(doc) {
    const view = doc.defaultView;
    hook(view);
    new view.MutationObserver((records) => {
      for (const { type, target, attributeName, oldValue } of records) {
        if (target === canvas || target === sentinel) continue;
        if (type === 'attributes') {
          if (
            attributeName === 'style' &&
            inheritsNothing.test(oldValue || '') &&
            inheritsNothing.test(target.getAttribute('style') || '')
          )
            touched.add(target);
          else if (target.tagName === 'CANVAS' && /^(width|height)$/.test(attributeName)) fresh.add(target);
          else if (!/^(aria-|d$|points$|transform$|value$|title$|src$|id$)/.test(attributeName))
            everything = true;
        } else if (type === 'childList') everything = true;
        dirty();
      }
    }).observe(doc, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeOldValue: true,
    });
    const quiet = { capture: true, passive: true };
    view.addEventListener('scroll', dirty, quiet);
    view.addEventListener('resize', restyle, quiet);
    view.addEventListener('load', restyle, quiet);
    for (const name of ['input', 'change', 'selectionchange']) doc.addEventListener(name, dirty, quiet);
    // Pseudo-classes change a style without changing the document.
    for (const name of [
      'focusin',
      'focusout',
      'pointerdown',
      'pointerup',
      'pointercancel',
      'toggle',
      'keydown',
    ])
      view.addEventListener(name, restyle, quiet);
    if (view.matchMedia('(hover: hover)').matches) view.addEventListener('pointerover', restyle, quiet);
    for (const name of ['transitionrun', 'transitionend', 'animationstart', 'animationend'])
      doc.addEventListener(name, dirty, quiet);
    doc.fonts?.addEventListener('loadingdone', () => {
      gfx.forgetText();
      restyle();
    });
  }
  function watch(iframe) {
    const doc = iframe.contentDocument;
    if (!doc || frames.get(iframe) === doc) return;
    frames.set(iframe, doc);
    observe(doc);
    iframe.addEventListener('load', restyle, { once: true });
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let blinking;
  function frame() {
    queued = false;
    const width = innerWidth,
      height = innerHeight;
    if (!width || !height) return;
    const began = performance.now();
    if (everything) mirror.invalidate();
    // A running animation changes computed style without any event.
    const moving = new Set();
    for (const animation of document.getAnimations()) {
      if (animation.playState !== 'running' && !animation.pending) continue;
      const target = animation.effect?.target;
      if (target) moving.add(target);
    }
    gfx.moving = moving;
    let inherited = false;
    if (!everything)
      for (const el of new Set([...touched, ...moving])) inherited = mirror.refresh(el) || inherited;
    if (inherited) mirror.invalidate();
    touched.clear();
    const ratio = Math.min(devicePixelRatio || 1, 3);
    if (layout || everything || moving.size) {
      mirror.read({ width, height }, watch);
      stats.reads++;
    }
    everything = layout = false;
    const read = performance.now();
    const target = gfx.begin(width, height, ratio);
    target.clear(CK.WHITE);
    const { caret } = mirror.draw(target);
    gfx.end(target);
    stats.readTime = read - began;
    stats.drawTime = performance.now() - read;
    clearTimeout(blinking);
    if (caret && !reduced.matches) blinking = setTimeout(schedule, 265);
    if (moving.size) requestAnimationFrame(dirty);
  }
  new ResizeObserver(() => {
    try {
      frame();
    } catch (error) {
      fail(error);
    }
  }).observe(sentinel);

  function fail(error) {
    // The transparent page is complete. Show it rather than a stale picture.
    console.error('Canvas mode stopped, showing the page instead.', error);
    delete document.documentElement.dataset.renderer;
    document.documentElement.dataset.rendererError = String(error?.message || error).slice(0, 200);
    canvas.remove();
    sentinel.remove();
    for (const target of document.querySelectorAll('canvas')) {
      const kept = swift.get(target);
      kept?.again(kept);
    }
  }
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    fail(Error('The graphics context was lost'));
  });

  // Swift hands over a finished display list for each frame. Keep it, and let
  // Skia draw it in place of the framework's own canvas painter.
  window.__swiftuiwebGL ??= { mode: 'off' };
  // The typography layer waits for the same object to adapt its fonts. Wrap
  // the painter first, so the strings arriving here are already adapted.
  const waiting = Object.getOwnPropertyDescriptor(window, '__swiftuiweb');
  Object.defineProperty(window, '__swiftuiweb', {
    configurable: true,
    set(value) {
      const original = value.paint;
      value.paint = function (context, buf, strings, dpr, w, h, bitmaps) {
        const target = context.canvas;
        if (target.nodeType !== 1 || !canvas.isConnected) return original.apply(this, arguments);
        const started = performance.now();
        swift.set(target, {
          buf: buf.slice(),
          strings,
          w,
          h,
          bitmaps,
          again: (list) => original.call(value, context, list.buf, list.strings, dpr, w, h, bitmaps),
        });
        schedule();
        return performance.now() - started;
      };
      if (waiting?.set) waiting.set.call(window, value);
      else
        Object.defineProperty(window, '__swiftuiweb', {
          value,
          writable: true,
          enumerable: true,
          configurable: true,
        });
    },
  });

  observe(document);
  document.documentElement.append(canvas, sentinel);
  document.documentElement.dataset.renderer = 'skia';
  schedule();
  const api = { stats, graphics: gfx.stats, redraw: restyle };
  window.appPathSkia = api;
  return api;
}
