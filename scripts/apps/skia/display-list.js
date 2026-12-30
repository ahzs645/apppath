// Draws SwiftUIWeb's display list with Skia. The opcodes and their operands
// follow DisplayListEncoder, as decoded by the project's own Canvas2D painter
// (Apache-2.0, see NOTICE beside the Swift module).

const caps = ['Butt', 'Round', 'Square'];
const joins = ['Miter', 'Round', 'Bevel'];
const blends = [
  'SrcOver',
  'Multiply',
  'Screen',
  'Overlay',
  'Darken',
  'Lighten',
  'ColorDodge',
  'ColorBurn',
  'SoftLight',
  'HardLight',
  'Difference',
  'Exclusion',
  'Hue',
  'Saturation',
  'Color',
  'Luminosity',
  'SrcATop',
  'DstOver',
  'DstOut',
  null,
  'Plus',
  'Src',
  'SrcIn',
  'SrcOut',
  'DstIn',
  'DstATop',
  'Xor',
];
// These change pixels outside the group's own ink, within its bounds.
const whole = new Set(['Src', 'SrcIn', 'SrcOut', 'DstIn', 'DstATop']);

export function createDisplayList(gfx) {
  const { CK, keep, paint } = gfx;
  let buf, i, strings;
  const next = () => buf[i++];
  const rgba = () => [next() / 255, next() / 255, next() / 255, next()];
  const box = () => {
    const x = next(),
      y = next();
    return CK.XYWHRect(x, y, next(), next());
  };
  let curved;
  function path() {
    const commands = [];
    curved = false;
    for (let count = next(); count > 0; count--) {
      const tag = next();
      if (tag === 4) {
        commands.push(CK.CLOSE_VERB);
        continue;
      }
      const x = next(),
        y = next();
      if (tag === 0) commands.push(CK.MOVE_VERB, x, y);
      else if (tag === 1) commands.push(CK.LINE_VERB, x, y);
      else if (tag === 2) commands.push(CK.QUAD_VERB, next(), next(), x, y);
      else commands.push(CK.CUBIC_VERB, next(), next(), next(), next(), x, y);
      curved ||= tag > 1;
    }
    return keep(CK.Path.MakeFromCmds(commands)) || keep(new CK.Path());
  }
  const rule = (shape) => {
    if (next() === 1) shape.setFillType(CK.FillType.EvenOdd);
    return shape;
  };
  function gradient(dx = 0, dy = 0) {
    const kind = next();
    const at = kind === 0 ? 4 : kind === 1 ? 4 : kind === 2 ? 3 : kind === 3 ? 6 : 5;
    const v = Array.from({ length: at }, next);
    const colors = [],
      stops = [];
    for (let count = next(); count > 0; count--) {
      stops.push(Math.min(1, Math.max(0, next())));
      colors.push(gfx.color(rgba()));
    }
    if (colors.length === 1) {
      colors.push(colors[0]);
      stops.push(1);
    }
    const mode = CK.TileMode.Clamp,
      S = CK.Shader;
    const moved = [1, 0, dx, 0, 1, dy, 0, 0, 1];
    if (!colors.length) return keep(S.MakeColor(CK.TRANSPARENT, CK.ColorSpace.SRGB));
    if (kind === 0) return keep(S.MakeLinearGradient([v[0], v[1]], [v[2], v[3]], colors, stops, mode, moved));
    if (kind === 1)
      return keep(
        S.MakeTwoPointConicalGradient([v[0], v[1]], v[2], [v[0], v[1]], v[3], colors, stops, mode, moved),
      );
    if (kind === 2) {
      const turn = CK.Matrix.multiply(moved, CK.Matrix.rotated(v[2], v[0], v[1]));
      return keep(S.MakeSweepGradient(v[0], v[1], colors, stops, mode, turn));
    }
    if (kind === 3)
      return keep(
        S.MakeTwoPointConicalGradient([v[0], v[1]], v[2], [v[3], v[4]], v[5], colors, stops, mode, moved),
      );
    const squash = CK.Matrix.multiply(moved, CK.Matrix.translated(v[0], v[1]), CK.Matrix.scaled(1, v[4]));
    return keep(S.MakeTwoPointConicalGradient([0, 0], v[2], [0, 0], v[3], colors, stops, mode, squash));
  }
  function stroke() {
    const p = paint();
    p.setStyle(CK.PaintStyle.Stroke);
    p.setStrokeWidth(next());
    p.setStrokeCap(CK.StrokeCap[caps[next()]]);
    p.setStrokeJoin(CK.StrokeJoin[joins[next()]]);
    p.setStrokeMiter(next());
    const dashes = Array.from({ length: next() }, next);
    const phase = next();
    if (dashes.length % 2) dashes.push(...dashes);
    if (dashes.some((dash) => dash > 0)) p.setPathEffect(keep(CK.PathEffect.MakeDash(dashes, phase)));
    return p;
  }

  // Assets are fetched by the framework's painter too, for its measurements,
  // so the browser serves these from its cache.
  function asset(file) {
    const base = window.__swiftuiwebAssets?.base || '';
    return gfx.load(/^([a-z]+:)?\/\/|^data:|^\//i.test(file) ? file : base + file);
  }
  const fontAt = () => {
    const font = strings[next()];
    return font + '|'.repeat(3 - (font.match(/\|/g)?.length || 0)) + 'g';
  };
  function image(canvas) {
    const file = strings[next()],
      scale = next(),
      pw = next(),
      ph = next();
    const x = next(),
      y = next(),
      w = next(),
      h = next();
    const tile = next() === 1,
      top = next(),
      leading = next(),
      bottom = next(),
      trailing = next();
    const smooth = next() === 1,
      tintKind = next(),
      tint = rgba();
    const shader = tintKind === 2 ? gradient(x, y) : null;
    const entry = asset(file);
    if (!entry.ready || w <= 0 || h <= 0) return;
    const sliced = top || leading || bottom || trailing;
    // An SVG symbol is drawn at its shown size. Tiles and slices need the
    // whole picture at its own.
    const picture =
      tile || sliced
        ? gfx.picture(entry.image, file + '#full', pw / gfx.ratio, ph / gfx.ratio)
        : gfx.picture(entry.image, file + '#' + Math.round(w * 4) + 'x' + Math.round(h * 4), w, h);
    if (!picture) return;
    const p = paint();
    if (tintKind === 1) p.setColorFilter(keep(CK.ColorFilter.MakeBlend(gfx.color(tint), CK.BlendMode.SrcIn)));
    const filter = smooth ? CK.FilterMode.Linear : CK.FilterMode.Nearest;
    const bounds = CK.XYWHRect(x, y, w, h);
    if (shader) canvas.saveLayer(null, bounds);
    const part = (sx, sy, sw, sh, dx, dy, dw, dh, repeat) => {
      if (sw <= 0 || sh <= 0 || dw <= 0 || dh <= 0) return;
      const source = CK.XYWHRect(sx, sy, sw, sh);
      if (!repeat)
        return canvas.drawImageRectOptions(
          picture,
          source,
          CK.XYWHRect(dx, dy, dw, dh),
          filter,
          CK.MipmapMode.None,
          p,
        );
      const tw = sw / scale,
        th = sh / scale;
      canvas.save();
      canvas.clipRect(CK.XYWHRect(dx, dy, dw, dh), CK.ClipOp.Intersect, true);
      for (let ty = dy; ty < dy + dh; ty += th) {
        for (let tx = dx; tx < dx + dw; tx += tw)
          canvas.drawImageRectOptions(
            picture,
            source,
            CK.XYWHRect(tx, ty, tw, th),
            filter,
            CK.MipmapMode.None,
            p,
          );
      }
      canvas.restore();
    };
    const W = picture.width(),
      H = picture.height();
    if (!sliced) part(0, 0, W, H, x, y, w, h, tile);
    else {
      const l = leading * scale,
        r = trailing * scale,
        t = top * scale,
        b = bottom * scale;
      const sx = [0, l, W - r],
        sw = [l, W - l - r, r],
        sy = [0, t, H - b],
        sh = [t, H - t - b, b];
      const dx = [x, x + leading, x + w - trailing],
        dw = [leading, w - leading - trailing, trailing];
      const dy = [y, y + top, y + h - bottom],
        dh = [top, h - top - bottom, bottom];
      for (let c = 0; c < 3; c++)
        for (let q = 0; q < 3; q++)
          part(sx[c], sy[q], sw[c], sh[q], dx[c], dy[q], dw[c], dh[q], tile && (c === 1 || q === 1));
    }
    if (shader) {
      const fill = paint();
      fill.setShader(shader);
      fill.setBlendMode(CK.BlendMode.SrcIn);
      canvas.drawRect(bounds, fill);
      canvas.restore();
    }
  }

  return function draw(canvas, frame) {
    ({ buf, strings } = frame);
    i = 0;
    const groups = [];
    // Each group is a layer. What its composite needs beyond a paint waits on
    // this stack until the group ends.
    const begin = (p, bounds, end) => {
      canvas.saveLayer(p, bounds);
      groups.push(end);
    };
    const filtered = (p) => {
      const group = gfx.group(canvas);
      const outer = canvas;
      canvas = group.canvas;
      // Undone where the group ends.
      outer.save();
      groups.push(() => {
        canvas = outer;
        group.end(p);
      });
    };
    while (i < buf.length) {
      const op = next();
      switch (op) {
        case 1:
          canvas.save();
          break;
        case 2:
          canvas.restore();
          break;
        case 3:
          canvas.clipRect(box(), CK.ClipOp.Intersect, true);
          break;
        case 4: {
          const b = box(),
            r = next();
          canvas.clipRRect(CK.RRectXY(b, r, r), CK.ClipOp.Intersect, true);
          break;
        }
        case 5:
          canvas.clipPath(rule(path()), CK.ClipOp.Intersect, true);
          break;
        case 6:
          filtered(paint(null, next()));
          break;
        case 7: {
          const end = groups.pop();
          end?.();
          canvas.restore();
          break;
        }
        case 8: {
          const b = box();
          canvas.drawRect(b, paint(rgba()));
          break;
        }
        case 9: {
          const b = box(),
            r = next();
          canvas.drawRRect(CK.RRectXY(b, r, r), paint(rgba()));
          break;
        }
        case 10: {
          const shape = path(),
            p = paint(rgba());
          canvas.drawPath(rule(shape), p);
          break;
        }
        case 11: {
          const shape = path(),
            p = stroke();
          p.setColorComponents(...rgba());
          canvas.drawPath(shape, p);
          break;
        }
        case 12: {
          const text = strings[next()],
            font = fontAt(),
            x = next(),
            y = next();
          gfx.text(canvas, text, font, x, y, rgba());
          break;
        }
        case 13:
          image(canvas);
          break;
        case 14: {
          const a = next(),
            b = next(),
            c = next(),
            d = next(),
            e = next(),
            f = next();
          canvas.concat([a, c, e, b, d, f, 0, 0, 1]);
          break;
        }
        case 15: {
          const shape = path(),
            p = paint();
          p.setShader(gradient());
          canvas.drawPath(rule(shape), p);
          break;
        }
        case 16: {
          const shape = path(),
            p = stroke();
          p.setShader(gradient());
          canvas.drawPath(shape, p);
          break;
        }
        case 17: {
          const text = strings[next()],
            font = fontAt(),
            x = next(),
            y = next();
          gfx.text(canvas, text, font, x, y, null, { shader: gradient() });
          break;
        }
        case 18: {
          const color = rgba(),
            radius = next(),
            dx = next(),
            dy = next();
          const p = paint();
          p.setImageFilter(
            keep(CK.ImageFilter.MakeDropShadow(dx, dy, radius, radius, gfx.color(color), null)),
          );
          filtered(p);
          break;
        }
        case 19: {
          const bounds = box(),
            p = paint();
          if (next() === 0) {
            const matrix = Array.from({ length: 20 }, next);
            p.setColorFilter(keep(CK.ColorFilter.MakeMatrix(matrix)));
            begin(p, null);
          } else {
            const radius = next(),
              opaque = next() === 1;
            if (radius > 0)
              p.setImageFilter(
                keep(
                  CK.ImageFilter.MakeBlur(
                    radius,
                    radius,
                    opaque ? CK.TileMode.Clamp : CK.TileMode.Decal,
                    null,
                  ),
                ),
              );
            if (opaque) begin(p, bounds);
            else filtered(p);
          }
          break;
        }
        case 20: {
          const mode = blends[next()],
            bounds = box(),
            p = paint();
          if (mode) p.setBlendMode(CK.BlendMode[mode]);
          else {
            // Plus darker: max(0, 1 - ((1 - dst) + (1 - src))), over opaque content.
            plusDarker ??= CK.RuntimeEffect.MakeForBlender(
              'half4 main(half4 s, half4 d) { half a = max(0.0, s.a + d.a - 1.0); return half4(clamp(s.rgb + d.rgb - 1.0, 0.0, 1.0), a); }',
            );
            p.setBlender(keep(plusDarker.makeBlender([])));
          }
          if (whole.has(mode)) {
            canvas.save();
            canvas.clipRect(bounds, CK.ClipOp.Intersect, true);
            begin(p, bounds, () => canvas.restore());
          } else begin(p, bounds);
          break;
        }
        case 21: {
          // The mask is drawn first. The content then keeps to its alpha.
          canvas.saveLayer(null, box());
          groups.push(null);
          break;
        }
        case 22: {
          const p = paint();
          p.setBlendMode(CK.BlendMode.SrcIn);
          canvas.saveLayer(p, null);
          groups[groups.length - 1] = () => canvas.restore();
          break;
        }
        case 23: {
          const shape = path();
          const x = next(),
            y = next(),
            w = next(),
            h = next(),
            blur = next(),
            saturation = next();
          const capsule = curved && h >= 30 && h <= 90;
          gfx.glass(canvas, {
            x,
            y,
            w,
            h,
            path: shape,
            radius: Math.min(w, h) / 2,
            blur,
            saturation,
            kind: capsule ? (w > 120 ? 'bar' : 'regular') : 'plain',
          });
          break;
        }
        case 24: {
          const bitmap = frame.bitmaps?.[next()],
            b = box();
          if (!bitmap) break;
          const picture = keep(
            CK.MakeImage(
              {
                width: bitmap.width,
                height: bitmap.height,
                colorType: CK.ColorType.RGBA_8888,
                alphaType: CK.AlphaType.Unpremul,
                colorSpace: CK.ColorSpace.SRGB,
              },
              bitmap.pixels,
              bitmap.width * 4,
            ),
          );
          canvas.drawImageRectOptions(
            picture,
            CK.XYWHRect(0, 0, bitmap.width, bitmap.height),
            b,
            CK.FilterMode.Linear,
            CK.MipmapMode.None,
            null,
          );
          break;
        }
        case 25: {
          // SceneKit brings a renderer of its own, which TCGer does not use.
          i += 4;
          i += next();
          i += next();
          break;
        }
        case 26: {
          i += 4;
          const m = Array.from({ length: 9 }, next);
          canvas.save();
          // Swift multiplies row vectors.
          canvas.concat([m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]);
          begin(null, null, () => canvas.restore());
          break;
        }
        default:
          throw Error('Unknown display op ' + op + ' at ' + (i - 1));
      }
    }
  };
}
let plusDarker;
