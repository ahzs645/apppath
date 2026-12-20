import { chromePath } from './web.js';
import sources from '../../sources.json' with { type: 'json' };
import { chromium } from 'playwright-core';
import { setTimeout as delay } from 'node:timers/promises';

// Crop to the interactive surface of a locally hosted browser runtime.
export const preview = {
  title: 'Browser preview',
  canReplay: true,
  available: () => !!process.env.PREVIEW_URL,
  url: () => process.env.PREVIEW_URL,
  selector: () => process.env.PREVIEW_SELECTOR || 'canvas',
  async open({ platform, device }) {
    if (!this.available()) throw Error('Start the preview and set PREVIEW_URL.');
    const browser = await chromium.launch({ executablePath: chromePath() });
    const close = () => browser.close();
    try {
      const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1440, height: 1080 } });
      page.setDefaultTimeout(45000);
      const response = await page.goto(this.url(platform), { waitUntil: 'domcontentloaded', timeout: 60000 });
      if (!response?.ok()) throw Error(this.title + ' returned HTTP ' + response?.status());
      const surface = page.locator(this.selector());
      await surface.waitFor({ state: 'visible' });
      if (this.ready) await this.ready(page, surface);
      await delay(Number(process.env.PREVIEW_WAIT_MS || this.delay || 800));
      return {
        device: device || (platform === 'ios' ? 'iOS' : 'Android') + ' preview',
        close,
        frame: () => surface.screenshot(),
        async perform({ type, x, y, toX, toY, duration = 350, text }) {
          if (type === 'text') return page.keyboard.insertText(text);
          const rect = await surface.boundingBox();
          if (!rect) throw Error('Preview surface is hidden.');
          const move = (a, b) => page.mouse.move(rect.x + rect.width * a, rect.y + rect.height * b);
          await move(x, y);
          await page.mouse.down();
          try {
            if (type === 'swipe') {
              for (let i = 1; i <= 12; i++) {
                await delay(duration / 12);
                await move(x + ((toX - x) * i) / 12, y + ((toY - y) * i) / 12);
              }
            }
          } finally {
            await page.mouse.up();
          }
        },
      };
    } catch (error) {
      await close();
      throw error;
    }
  },
};

export const swiftboard = {
  ...preview,
  title: 'Swiftboard',
  platforms: ['ios'],
  available: () => true,
  url: () => process.env.SWIFTBOARD_URL || sources.swiftboard.demo,
  selector: () => '.screen canvas >> nth=0',
  delay: 1800,
};
export const openpeach = {
  ...preview,
  title: 'OpenPeach',
  canReplay: false,
  available: () => true,
  url: (platform) => {
    const url = new URL(process.env.OPENPEACH_URL || 'http://127.0.0.1:4393/');
    if (!url.searchParams.has('target')) url.searchParams.set('target', 'rn');
    url.searchParams.set('device', platform === 'ios' ? 'iphone-17-pro' : 'pixel-9');
    return url.href;
  },
  selector: () => '#sim-canvas',
  async ready(page, surface) {
    await page.waitForFunction(() => /Skia-CanvasKit|Skia-Native/.test(document.body.innerText));
    // The worker can advertise its graphics backend before the first scene is painted.
    // Sample the interior, excluding the device bezel and camera.
    const deadline = Date.now() + 60000;
    do {
      const pixels = await surface.screenshot({ scale: 'css' });
      const painted = await page.evaluate(async (png) => {
        const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const ctx = new OffscreenCanvas(64, 128).getContext('2d');
        const { width: w, height: h } = bitmap;
        ctx.drawImage(bitmap, 0.08 * w, 0.09 * h, 0.84 * w, 0.82 * h, 0, 0, 64, 128);
        bitmap.close();
        const data = ctx.getImageData(0, 0, 64, 128).data;
        let min = 255,
          max = 0;
        for (let i = 0; i < data.length; i += 4) {
          const value = (data[i] + data[i + 1] + data[i + 2]) / 3;
          min = Math.min(min, value);
          max = Math.max(max, value);
        }
        return max - min > 20;
      }, pixels.toString('base64'));
      if (painted) return;
      await delay(500);
    } while (Date.now() < deadline);
    throw Error('OpenPeach has a blank scene. Check the target and try again.');
  },
  delay: 1500,
};
