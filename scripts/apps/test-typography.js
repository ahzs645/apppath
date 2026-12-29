// Offline integration test for the two JavaScript bundles and the actual
// UIKitWeb bridge. Optional private faces are read into the test page only.
// node scripts/apps/test-typography.js [graded.woff2 [boot.woff2]]
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { buildSync } from 'esbuild';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';

const root = 'scripts/apps/';
const kit = 'dist/pages/lab/mobile/uikit/';
const primary = process.argv[2];
const fallback = process.argv[3];
const out = process.env.TYPOGRAPHY_OUT;
const origin = 'https://apppath.invalid/';
function build(file, globalName) {
  return buildSync({
    entryPoints: [file],
    write: false,
    bundle: true,
    format: 'iife',
    globalName,
    define: { 'import.meta.url': JSON.stringify(origin) },
  }).outputFiles[0].text;
}
const swift = build(kit + 'index.js', 'PreviewSwift');
const device = build(root + 'controls/typography.js', 'AppPathFont');
const host = build(root + 'controls/typography.js', 'HostFont');
const css = readFileSync(root + 'controls/typography.css', 'utf8');
const read = (file) => file && readFileSync(file, 'base64');
const modes = {
  public: {
    substitute: read(
      root + 'node_modules/@fontsource-variable/inter/files/inter-latin-standard-normal.woff2',
    ),
  },
  ...(primary && { private: { primary: read(primary), fallback: read(fallback) } }),
};
const browser = await chromium.launch({ executablePath: chromePath() });
try {
  for (const [mode, bytes] of Object.entries(modes)) {
    const page = await browser.newPage({ viewport: { width: 402, height: 640 }, deviceScaleFactor: 2 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', async (route) => {
      const address = route.request().url();
      if (address === origin)
        return route.fulfill({
          contentType: 'text/html',
          body:
            '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>' +
            css +
            '</style><div id="mobile"></div>',
        });
      if (address === origin + 'AppPathUIKit.wasm.gz')
        return route.fulfill({ path: kit + 'AppPathUIKit.wasm.gz', contentType: 'application/octet-stream' });
      errors.push('unexpected network request');
      return route.abort();
    });
    await page.goto(origin);
    for (const content of [device, host, swift]) await page.addScriptTag({ content });
    const result = await page.evaluate(async (bytes) => {
      const fonts = Object.fromEntries(
        Object.entries(bytes)
          .filter(([, b]) => b)
          .map(([key, b]) => [key, Uint8Array.from(atob(b), (c) => c.charCodeAt())]),
      );
      const first = window.AppPathFont.installTypography(fonts);
      const shared = first === window.HostFont.installTypography();
      const face = await first;
      await window.PreviewSwift.init();
      const p = window.AppPathFont;
      const kit = window.appPathUIKit;
      const bridge = window.__swiftuiweb;
      const initialMeasure = bridge.measure;
      let measurements = 0;
      bridge.measure = function (...args) {
        measurements++;
        return initialMeasure.apply(this, args);
      };
      // Exercise the late WebGL wrapper without requiring a local GPU.
      const initialPaint = bridge.paint;
      bridge.paint = function (...args) {
        return initialPaint.apply(this, args);
      };
      const doc = document.getElementById('mobile');
      const sample = [
        // Expected ink bounds in physical pixels in the 2x reference.
        ['Groceries', 17, 600, 151, 27],
        ['Groceries', 28, 700, 249, 42],
        ['3 items', 15, 400, 98, 22],
        ['Oat milk', 17, 400, 122, 25],
        ['Coffee beans', 17, 400, 200, 26],
        ['Peaches', 17, 400, 125, 25],
        ['TCGer', 21, 600, null, null, -0.7],
        ['Dashboard', 34, 700],
        ['First editions', 17, 600],
        ['Explorer', 16, 600],
        ['0123456789', 15, 600, null, null, undefined, true],
        // UIKit buckets 600–699 as semibold. Its measured widths must
        // still follow the browser's exact font when only one trait changes.
        ['11/20', 14, 400, null, null, -0.08],
        ['11/20', 14, 400, null, null, -0.18],
        ['11/20', 14, 400, null, null, -0.08],
        ['First impressions', 17, 690],
        ['First impressions', 17, 600],
        ['111111', 15, 600, null, null, 0, true],
        ['111111', 15, 600, null, null, 0, false],
      ];
      const runs = [];
      for (const [text, size, weight, expectedWidth, expectedHeight, explicit, digits] of sample) {
        const style = { fontSize: size, fontWeight: weight, letterSpacing: explicit };
        const hostStyle = Object.assign({}, ...window.HostFont.labelStyle(style, (x) => x));
        const label = document.createElement('span');
        const spacing = hostStyle.letterSpacing;
        Object.assign(label.style, {
          display: 'inline-block',
          whiteSpace: 'nowrap',
          fontSize: size + 'px',
          fontWeight: weight,
          fontFamily: hostStyle.fontFamily,
          letterSpacing: spacing + 'px',
          fontVariantNumeric: digits ? 'tabular-nums' : 'normal',
          lineHeight: hostStyle.lineHeight + 'px',
        });
        label.textContent = text;
        doc.append(label);
        const css = getComputedStyle(label);
        const width = label.getBoundingClientRect().width;
        const frame = document.createElement('canvas');
        const boxWidth = Math.ceil(width * 2) / 2,
          height = hostStyle.lineHeight || size * 1.25;
        frame.width = boxWidth * 2;
        frame.height = height * 2;
        const ctx = window.HostFont.labelContext(frame, css);
        const record = [];
        const fill = ctx.fillText;
        ctx.fillText = function (t, ...coords) {
          record.push({
            text: t,
            font: this.font,
            tracking: this.letterSpacing,
            advance: this.measureText(t).width,
          });
          return fill.call(this, t, ...coords);
        };
        const before = measurements;
        const drawn = kit.paint(
          {
            kind: 'UILabel',
            width: boxWidth,
            height,
            scale: 2,
            text,
            align: 'left',
            red: 0,
            green: 0,
            blue: 0,
            alpha: 1,
            radius: 0,
            fontSize: size,
            weight,
            fontFamily: css.fontFamily,
            fontStyle: css.fontStyle,
            letterSpacing: css.letterSpacing,
            fontVariantNumeric: css.fontVariantNumeric,
            lines: 1,
          },
          ctx,
        );
        const { data } = ctx.getImageData(0, 0, frame.width, frame.height);
        let left = Infinity,
          top = Infinity,
          right = 0,
          bottom = 0;
        for (let j = 3; j < data.length; j += 4) {
          if (data[j] < 128) continue;
          const n = (j - 3) / 4,
            x = n % frame.width,
            y = Math.floor(n / frame.width);
          left = Math.min(left, x);
          top = Math.min(top, y);
          right = Math.max(right, x);
          bottom = Math.max(bottom, y);
        }
        const inkWidth = right - left + 1,
          inkHeight = bottom - top + 1;
        const digitWidths =
          digits &&
          [...text].map((c) => {
            ctx.font = record[0].font;
            return ctx.measureText(c).width;
          });
        runs.push({
          text,
          size,
          spacing,
          width,
          drawn,
          inkWidth,
          inkHeight,
          expectedWidth,
          expectedHeight,
          record,
          digitWidths,
          measurements: measurements - before,
        });
        Object.assign(frame.style, {
          display: 'block',
          width: boxWidth + 'px',
          height: height + 'px',
          margin: '8px 0',
        });
        label.remove();
        doc.append(frame);
      }
      const widget = document.createElement('iframe');
      widget.sandbox = 'allow-same-origin';
      widget.hidden = true;
      widget.srcdoc = '<!doctype html><div>Widget</div>';
      const loaded = new Promise((resolve) => (widget.onload = resolve));
      doc.append(widget);
      await loaded;
      p.styleWidget(widget.contentDocument);
      const widgetFamily = getComputedStyle(widget.contentDocument.documentElement).fontFamily;
      const widgetFaces = widget.contentDocument.fonts.size;
      widget.remove();
      return { face, shared, app: kit.name, widgetFamily, widgetFaces, runs };
    }, bytes);
    assert.deepEqual(errors, []);
    assert.equal(result.app, 'UIKitWeb');
    assert(result.shared, 'Device and host must wait for the same font set');
    if (mode === 'private') assert.equal(result.face, 'sf-pro');
    else assert(['inter', 'native'].includes(result.face));
    const family =
      result.face === 'sf-pro'
        ? 'AppPath SF Pro'
        : result.face === 'inter'
          ? 'AppPath Inter'
          : '-apple-system';
    assert(result.widgetFamily.includes(family));
    if (result.face !== 'native') assert(result.widgetFaces >= 2);
    for (const text of ['11/20', 'First impressions', '111111']) {
      const [original, changed, restored] = result.runs.filter((r) => r.text === text);
      assert(original.measurements > 0, text + ' did not measure the first paint');
      assert(changed.measurements > 0, text + ' reused the old font width');
      if (restored) {
        assert.equal(restored.measurements, 0, text + ' discarded a reusable width');
        assert.deepEqual(restored.record, original.record, text + ' changed after switching back');
      }
    }
    for (const run of result.runs) {
      const id = mode + ' ' + run.text + ' ' + run.size;
      assert(run.drawn && run.inkWidth > 0 && run.inkHeight > 0, id + ' has no ink');
      assert.equal(run.record.map((p) => p.text).join(''), run.text, id + ' changed during layout');
      const paint = run.record[0];
      assert(paint.font.includes(family), id + ' uses a different family');
      assert(paint.font.includes(run.size + 'px'), id + ' unexpectedly shrunk to ' + paint.font);
      if (result.face === 'native') continue;
      assert(Math.abs(parseFloat(paint.tracking) - run.spacing) < 0.001, id + ' tracking');
      assert(Math.abs(paint.advance - run.width) < 0.25, id + ' DOM and canvas advances differ');
      if (run.expectedWidth && mode === 'private') {
        assert(Math.abs(run.inkWidth - run.expectedWidth) <= 2, id + ' width is ' + run.inkWidth);
        assert(Math.abs(run.inkHeight - run.expectedHeight) <= 2, id + ' height is ' + run.inkHeight);
      }
      if (run.digitWidths)
        assert(
          Math.max(...run.digitWidths) - Math.min(...run.digitWidths) < 0.01,
          'Tabular digits changed width',
        );
    }
    if (out) {
      mkdirSync(out, { recursive: true });
      writeFileSync(out + '/' + mode + '.json', JSON.stringify(result, null, 2) + '\n');
      await page.screenshot({ path: out + '/' + mode + '.png' });
    }
    console.log(
      'OK',
      result.face,
      result.runs.length,
      'UIKit labels, shared fonts, tabular digits and widget',
    );
    await page.close();
  }
} finally {
  await browser.close();
}
