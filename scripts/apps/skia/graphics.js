// The parts of CanvasKit which both painters share: one GPU surface, text and
// picture textures, and the glass. Every object from CanvasKit owns WebAssembly
// memory, so anything made for one frame goes through keep().

// Colours arrive as computed CSS or as numbers from Swift.
const parsed = new Map();
let probe;
export function parseColor(text) {
  let color = parsed.get(text);
  if (color) return color;
  const number = text.match(/^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+)(%?))?\s*\)$/);
  const wide = !number && text.match(/^color\(srgb ([-\d.e]+) ([-\d.e]+) ([-\d.e]+)(?: \/ ([\d.e]+))?\)$/);
  if (number) {
    const alpha = number[4] === undefined ? 1 : number[4] / (number[5] ? 100 : 1);
    color = [number[1] / 255, number[2] / 255, number[3] / 255, alpha];
  } else if (wide) {
    color = [+wide[1], +wide[2], +wide[3], wide[4] === undefined ? 1 : +wide[4]];
  } else if (!text || text === 'transparent' || text === 'none') {
    color = [0, 0, 0, 0];
  } else {
    // Let the browser convert anything unusual, such as oklab().
    probe ??= new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = '#000';
    probe.fillStyle = text;
    probe.fillRect(0, 0, 1, 1);
    color = Array.from(probe.getImageData(0, 0, 1, 1).data, (value) => value / 255);
  }
  if (parsed.size > 4000) parsed.clear();
  parsed.set(text, color);
  return color;
}
export const withAlpha = (color, alpha) => [color[0], color[1], color[2], color[3] * alpha];

// Glass edges bend what is behind them. The numbers match optics() in
// controls/material.js, which bakes the same curve into an SVG filter.
const rim = `
uniform shader scene;
uniform float2 size;
uniform float radius;
uniform float edge;
uniform float power;
uniform float zoom;
uniform float ends;
uniform float feather;
uniform float shine;
uniform float gain;
float glint(float x) {
  float v = clamp(x, 0.0, 1.0) * 10.0;
  if (v < 1.0) return mix(1.0, 0.87, v);
  if (v < 2.0) return mix(0.87, 0.46, v - 1.0);
  if (v < 3.0) return mix(0.46, 0.12, v - 2.0);
  if (v < 4.0) return mix(0.12, 0.0, v - 3.0);
  if (v < 6.0) return 0.0;
  if (v < 7.0) return mix(0.0, 0.08, v - 6.0);
  if (v < 8.0) return mix(0.08, 0.34, v - 7.0);
  if (v < 9.0) return mix(0.34, 0.74, v - 8.0);
  return mix(0.74, 0.9, v - 9.0);
}
half4 main(float2 p) {
  float2 c = p - size / 2.0;
  float2 q = abs(c) - size / 2.0 + radius;
  float2 s = max(q, float2(0.0));
  float distance = length(s);
  float inside = radius - distance - min(0.0, max(q.x, q.y));
  if (inside <= 0.0) return half4(0.0);
  float t = clamp(inside / edge, 0.0, 1.0);
  float bend = power * sin(3.14159265 * sqrt(t)) * (1.0 - t);
  float2 n = distance > 0.0 ? sign(c) * s / distance : (q.x > q.y ? float2(sign(c.x), 0.0) : float2(0.0, sign(c.y)));
  float2 shift = n * bend + c * zoom * t;
  half4 color = scene.eval(p - shift);
  // Red bends a fraction further through a raised lens.
  if (zoom > 0.0) color.r = scene.eval(p - shift * 1.03125).r;
  float amount = zoom > 0.0
    ? 0.4 + 0.38 * (1.0 - t) * (1.0 - t)
    : mix(0.72, 0.12 + 0.58 * abs(n.x), ends) * pow(1.0 - t, 2.7);
  if (feather > 0.0) amount *= clamp((feather - p.y) / radius, 0.0, 1.0);
  half4 body = color * half(amount);
  if (shine <= 0.0) return body;
  half light = half(shine * glint(0.5 - gain * 0.031373 * dot(shift, float2(0.09, 0.91))));
  return half4(light) + body * (1.0 - light);
}`;

const LUMA = [0.2126, 0.7152, 0.0722];
export function saturationMatrix(s) {
  const [r, g, b] = LUMA;
  return [
    r + (1 - r) * s,
    g - g * s,
    b - b * s,
    0,
    0,
    r - r * s,
    g + (1 - g) * s,
    b - b * s,
    0,
    0,
    r - r * s,
    g - g * s,
    b + (1 - b) * s,
    0,
    0,
    0,
    0,
    0,
    1,
    0,
  ];
}

export function createGraphics(CK, element) {
  const handle = CK.GetWebGLContext(element, {
    alpha: 1,
    antialias: 0,
    depth: 0,
    stencil: 8,
    premultipliedAlpha: 1,
    majorPerformanceCaveat: 0,
    preserveDrawingBuffer: 0,
    enableExtensionsByDefault: 1,
    explicitSwapControl: 0,
    renderViaOffscreenBackBuffer: 0,
  });
  const context = handle && CK.MakeWebGLContext(handle);
  if (!context) throw Error('Skia needs WebGL');
  const rimEffect = CK.RuntimeEffect.Make(rim);
  if (!rimEffect) throw Error('Skia rejected the glass shader');
  let surface;
  let arena = [];
  const stats = { frames: 0, texts: 0, textures: 0, glass: 0, blocked: 0 };

  const keep = (object) => {
    if (object) arena.push(object);
    return object;
  };
  const color = (value) => CK.Color4f(value[0], value[1], value[2], value[3]);
  function paint(value, alpha = 1) {
    const p = keep(new CK.Paint());
    p.setAntiAlias(true);
    if (value) p.setColorComponents(value[0], value[1], value[2], value[3] * alpha);
    else if (alpha !== 1) p.setAlphaf(alpha);
    return p;
  }

  // Text is rasterised by the browser, one line at a time, with the font the
  // page itself would use. Apple's system face stays on Apple devices and no
  // glyph moves between the two renderers. Each line is a mask which Skia
  // tints, so a colour change needs no new texture.
  const lines = new Map();
  const metrics = new Map();
  const measure = new OffscreenCanvas(4, 4).getContext('2d');
  let tabular = 0;
  // Swift appends letter spacing and a tabular digit slot to its font string.
  // A fourth part asks for precise shaping, which also changes the ascent that
  // Chrome reports on Linux and Android.
  function setFont(ctx, font) {
    const [css, spacing, slot, precise] = font.split('|');
    ctx.font = css;
    if ('textRendering' in ctx) ctx.textRendering = precise ? 'geometricPrecision' : 'auto';
    if ('letterSpacing' in ctx) ctx.letterSpacing = (spacing || 0) + 'px';
    tabular = slot?.[0] === 't' ? ctx.measureText('0').width * slot.slice(1) : 0;
  }
  const digit = (ch) => ch >= '0' && ch <= '9';
  function textMetrics(font, text) {
    const key = font + '\n' + text;
    let m = metrics.get(key);
    if (m) return m;
    setFont(measure, font);
    const box = measure.measureText(text);
    let width = box.width;
    if (tabular) {
      width = 0;
      for (const ch of text) width += digit(ch) ? tabular : measure.measureText(ch).width;
    }
    m = {
      width,
      left: Math.max(0, box.actualBoundingBoxLeft),
      right: Math.max(width, box.actualBoundingBoxRight),
      up: Math.max(0, box.actualBoundingBoxAscent),
      down: Math.max(0, box.actualBoundingBoxDescent),
      ascent: box.fontBoundingBoxAscent,
      descent: box.fontBoundingBoxDescent,
    };
    if (metrics.size > 8000) metrics.clear();
    metrics.set(key, m);
    return m;
  }
  // Symbols such as © have a plain form, which takes the text's colour.
  const emoji = /\p{Emoji_Presentation}|\uFE0F/u;
  function textLine(font, text, scale, light) {
    const coloured = emoji.test(text);
    const key = [scale, light, font, text].join('\n');
    let line = lines.get(key);
    if (line) {
      line.used = stats.frames;
      return line;
    }
    const m = textMetrics(font, text);
    const pad = 2;
    const ox = Math.ceil(m.left * scale) + pad,
      oy = Math.ceil(m.up * scale) + pad;
    const w = ox + Math.ceil(m.right * scale) + pad,
      h = oy + Math.ceil(m.down * scale) + pad;
    if (w > 4096 || h > 2048) return null;
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    // Browsers thicken light and dark text differently.
    ctx.fillStyle = light ? '#fff' : '#000';
    setFont(ctx, font);
    if (tabular) {
      let x = 0;
      for (const ch of text) {
        const width = ctx.measureText(ch).width;
        ctx.fillText(ch, digit(ch) ? x + (tabular - width) / 2 : x, 0);
        x += digit(ch) ? tabular : width;
      }
    } else ctx.fillText(text, 0, 0);
    line = {
      image: surface.makeImageFromTextureSource(canvas, undefined, true),
      ox,
      oy,
      w,
      h,
      coloured,
      used: stats.frames,
    };
    lines.set(key, line);
    stats.texts++;
    return line;
  }
  const tints = new Map();
  function tint(value) {
    const key = value.join();
    let filter = tints.get(key);
    if (!filter) {
      if (tints.size > 300) {
        for (const old of tints.values()) old.delete();
        tints.clear();
      }
      tints.set(key, (filter = CK.ColorFilter.MakeBlend(color(value), CK.BlendMode.SrcIn)));
    }
    return filter;
  }
  // stretch corrects the few features a canvas font cannot request.
  function text(canvas, string, font, x, y, value, { stretch = 1, shader } = {}) {
    if (!string || value?.[3] === 0) return;
    const m = canvas.getTotalMatrix();
    const upright = Math.abs(m[1]) < 1e-4 && Math.abs(m[3]) < 1e-4 && m[0] > 0;
    const actual = Math.hypot(m[0], m[3]);
    const still = upright && Math.abs(actual - ratio) < 0.004 * ratio;
    // A view which is growing reuses the texture of its resting size.
    const scale = still || actual < ratio * 1.3 ? ratio : Math.ceil((actual / ratio) * 2) * 0.5 * ratio;
    const light = !value || LUMA[0] * value[0] + LUMA[1] * value[1] + LUMA[2] * value[2] > 0.5;
    const line = textLine(font, string, scale, light);
    if (!line?.image) return;
    if (still) {
      const px = m[0] * x + m[2],
        py = m[4] * y + m[5];
      x += (Math.round(px) - px) / m[0];
      y += (Math.round(py) - py) / m[4];
    }
    const p = paint(null, line.coloured && value ? value[3] : 1);
    if (!line.coloured && value) p.setColorFilter(tint(value));
    const to = CK.LTRBRect(
      x - (line.ox / scale) * stretch,
      y - line.oy / scale,
      x + ((line.w - line.ox) / scale) * stretch,
      y + (line.h - line.oy) / scale,
    );
    if (shader) canvas.saveLayer(null, to);
    canvas.drawImageRectOptions(
      line.image,
      CK.LTRBRect(0, 0, line.w, line.h),
      to,
      still && stretch === 1 ? CK.FilterMode.Nearest : CK.FilterMode.Linear,
      CK.MipmapMode.None,
      p,
    );
    if (shader) {
      const fill = paint();
      fill.setShader(shader);
      fill.setBlendMode(CK.BlendMode.SrcIn);
      canvas.drawRect(to, fill);
      canvas.restore();
    }
  }

  // Pictures are scaled once by the browser to the size they are shown at.
  const pictures = new Map();
  const loading = new Map();
  let changed = () => {};
  function picture(source, id, width, height, tinted) {
    const w = Math.max(1, Math.min(4096, Math.round(width * ratio)));
    const h = Math.max(1, Math.min(4096, Math.round(height * ratio)));
    const key = id + (tinted ? '\n' + tinted : '');
    const old = pictures.get(key);
    // An animated size keeps its texture within reason.
    if (
      old &&
      (old.blocked ||
        (old.w === w && old.h === h) ||
        (old.used === stats.frames - 1 && old.w >= w / 2 && old.w <= w * 3))
    ) {
      old.used = stats.frames;
      return old.blocked ? null : old.image;
    }
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, w, h);
    if (tinted) {
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = tinted;
      ctx.fillRect(0, 0, w, h);
    }
    old?.image?.delete();
    let image;
    try {
      image = surface.makeImageFromTextureSource(canvas, undefined, true);
      stats.textures++;
    } catch {
      // The picture came from a site without CORS headers, and WebGL may not
      // read it. A page element could still show it.
      stats.blocked++;
    }
    pictures.set(key, { image, blocked: !image, w, h, used: stats.frames });
    return image ?? null;
  }
  // Backgrounds and tainted images load again with CORS.
  function load(url) {
    let entry = loading.get(url);
    if (!entry) {
      const image = new Image();
      entry = { image, ready: false, failed: false };
      loading.set(url, entry);
      if (!/^(data|blob):/.test(url) && new URL(url, location.href).origin !== location.origin)
        image.crossOrigin = 'anonymous';
      image.onload = () => {
        entry.ready = true;
        changed();
      };
      image.onerror = () => {
        entry.failed = true;
        stats.blocked++;
        changed();
      };
      image.src = url;
    }
    return entry;
  }

  // Canvases keep one texture each, refreshed when they have drawn.
  const live = new Map();
  function canvasImage(source, fresh, premultiplied = true) {
    if (!source.width || !source.height) return null;
    let entry = live.get(source);
    if (entry && (entry.w !== source.width || entry.h !== source.height)) {
      entry.image.delete();
      live.delete(source);
      entry = null;
    }
    try {
      if (!entry) {
        const image = surface.makeImageFromTextureSource(source, undefined, premultiplied);
        if (!image) return null;
        entry = { image, w: source.width, h: source.height };
        live.set(source, entry);
      } else if (fresh) surface.updateTextureFromSource(entry.image, source, premultiplied);
    } catch {
      stats.blocked++;
      return null;
    }
    entry.used = stats.frames;
    return entry.image;
  }

  // What lies behind is blurred, tinted by its own brightness and bent at the
  // rim. `outline` is the clip, an rrect or a path in the current coordinates.
  function glass(
    canvas,
    { x, y, w, h, radius, outline, path, blur, saturation = 1, tone, kind, dark, shine = false },
  ) {
    if (w <= 0 || h <= 0) return;
    stats.glass++;
    const m = canvas.getTotalMatrix();
    const upright = Math.abs(m[1]) < 1e-4 && Math.abs(m[3]) < 1e-4;
    let snapshot, left, top;
    const bends = upright && !this.layers && kind && kind !== 'plain' && radius >= 5;
    if (bends) {
      left = Math.max(0, Math.floor(m[0] * x + m[2]) - 2);
      top = Math.max(0, Math.floor(m[4] * y + m[5]) - 2);
      const right = Math.min(surface.width(), Math.ceil(m[0] * (x + w) + m[2]) + 2);
      const bottom = Math.min(surface.height(), Math.ceil(m[4] * (y + h) + m[5]) + 2);
      if (right > left && bottom > top)
        snapshot = keep(surface.makeImageSnapshot([left, top, right, bottom]));
    }
    canvas.save();
    if (path) canvas.clipPath(path, CK.ClipOp.Intersect, true);
    else canvas.clipRRect(outline, CK.ClipOp.Intersect, true);
    // Filters inherit the canvas scale, so sigma stays in points.
    let filter = blur > 0 ? keep(CK.ImageFilter.MakeBlur(blur, blur, CK.TileMode.Clamp, null)) : null;
    if (saturation !== 1) {
      const matrix = keep(CK.ColorFilter.MakeMatrix(saturationMatrix(saturation)));
      filter = keep(CK.ImageFilter.MakeColorFilter(matrix, filter));
    }
    if (tone) {
      const { rgb, slope, intercept } = tone;
      const matrix = keep(
        CK.ColorFilter.MakeMatrix([
          0,
          0,
          0,
          0,
          rgb[0],
          0,
          0,
          0,
          0,
          rgb[1],
          0,
          0,
          0,
          0,
          rgb[2],
          slope * LUMA[0],
          slope * LUMA[1],
          slope * LUMA[2],
          0,
          intercept,
        ]),
      );
      const veil = keep(CK.ImageFilter.MakeColorFilter(matrix, filter));
      filter = keep(CK.ImageFilter.MakeBlend(CK.BlendMode.SrcOver, filter, veil));
    }
    if (filter) {
      const area = CK.XYWHRect(x, y, w, h);
      // A group cannot measure a backdrop, so it gets one of a known size.
      const recorder = this.layers ? keep(new CK.PictureRecorder()) : null;
      const target = recorder ? recorder.beginRecording(area) : canvas;
      target.saveLayer(null, area, filter, undefined, CK.TileMode.Clamp);
      target.restore();
      if (recorder) canvas.drawPicture(keep(recorder.finishRecordingAsPictureWithCull(area)));
    }
    if (snapshot) {
      const lens = kind === 'lens',
        sheet = kind === 'sheet';
      const edge = Math.min(radius, lens ? 19 : sheet ? 9 : 11);
      const power = Math.min(16, radius * (lens ? 0.46 : 0.38));
      // Bring the pixels back to points inside the glass.
      const local = [1 / m[0], 0, (left - m[2]) / m[0] - x, 0, 1 / m[4], (top - m[5]) / m[4] - y, 0, 0, 1];
      const scene = keep(
        snapshot.makeShaderOptions(
          CK.TileMode.Clamp,
          CK.TileMode.Clamp,
          CK.FilterMode.Linear,
          CK.MipmapMode.None,
          local,
        ),
      );
      const fill = paint();
      fill.setShader(
        keep(
          rimEffect.makeShaderWithChildren(
            [
              w,
              h,
              radius,
              edge,
              power,
              lens ? 0.115 : 0,
              kind === 'bar' ? 1 : 0,
              sheet ? Math.ceil(radius * 2) : 0,
              shine && !sheet && h <= 96 && w <= 600 && radius >= 8
                ? (dark ? 0.14 : 0.34) * (kind === 'bar' ? 0.65 : 1)
                : 0,
              Math.min(3, Math.max(1, (lens ? 31 : 40) / radius)),
            ],
            [scene],
            [1, 0, x, 0, 1, y, 0, 0, 1],
          ),
        ),
      );
      canvas.drawRect(CK.XYWHRect(x, y, w, h), fill);
    }
    canvas.restore();
  }

  // A layer costs as much as the area it covers, and one without bounds
  // covers the screen. This records a group first to learn how large its ink
  // is, then draws it as one layer.
  function group(outer) {
    const matrix = outer.getTotalMatrix(),
      recorder = keep(new CK.PictureRecorder());
    const canvas = recorder.beginRecording(CK.LTRBRect(-1e4, -1e4, 1e4, 1e4), true);
    // Text finds the pixel grid through the matrix.
    canvas.concat(matrix);
    api.layers++;
    return {
      canvas,
      end(p) {
        api.layers--;
        const picture = keep(recorder.finishRecordingAsPicture());
        const [a, b, c, d] = picture.cullRect(),
          back = CK.Matrix.invert(matrix);
        if (!back || c <= a || d <= b) return;
        const corners = CK.Matrix.mapPoints(back, [a, b, c, b, c, d, a, d]);
        const xs = corners.filter((_, i) => i % 2 === 0),
          ys = corners.filter((_, i) => i % 2);
        outer.saveLayer(p, CK.LTRBRect(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)));
        outer.concat(back);
        outer.drawPicture(picture);
        outer.restore();
      },
    };
  }

  let ratio = 1;
  function trim(cache, limit, age) {
    if (cache.size <= limit) return;
    for (const [key, entry] of cache) {
      if (stats.frames - entry.used < age) continue;
      entry.image?.delete();
      cache.delete(key);
    }
  }
  const api = {
    // Glass inside a translucent group cannot read the pixels under it.
    layers: 0,
    CK,
    keep,
    color,
    paint,
    text,
    textMetrics,
    picture,
    load,
    canvasImage,
    glass,
    group,
    stats,
    set onChange(callback) {
      changed = callback;
    },
    get ratio() {
      return ratio;
    },
    begin(width, height, dpr) {
      const w = Math.max(1, Math.round(width * dpr)),
        h = Math.max(1, Math.round(height * dpr));
      if (!surface || element.width !== w || element.height !== h) {
        surface?.delete();
        element.width = w;
        element.height = h;
        surface = CK.MakeOnScreenGLSurface(context, w, h, CK.ColorSpace.SRGB);
        if (!surface) throw Error('Skia could not make a surface');
      }
      if (ratio !== dpr) {
        ratio = dpr;
        for (const cache of [lines, pictures]) {
          for (const entry of cache.values()) entry.image?.delete();
          cache.clear();
        }
      }
      stats.frames++;
      stats.glass = 0;
      this.layers = 0;
      const canvas = surface.getCanvas();
      canvas.save();
      canvas.scale(dpr, dpr);
      return canvas;
    },
    end(canvas) {
      canvas.restoreToCount(1);
      surface.flush();
      for (const object of arena) object.delete();
      arena = [];
      trim(lines, 500, 120);
      trim(pictures, 160, 240);
      trim(live, 0, 120);
    },
    forgetText() {
      for (const entry of lines.values()) entry.image?.delete();
      lines.clear();
      metrics.clear();
    },
  };
  return api;
}
