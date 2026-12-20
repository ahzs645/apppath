import { chromium, devices } from 'playwright-core';
import { existsSync } from 'node:fs';
import { profiles, projectFor } from '../profiles.js';

export const chromePath = () =>
  process.env.CHROME_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);

export function webTarget(project) {
  const url =
    project === 'custom'
      ? process.env.APPPATH_WEB_URL
      : process.env[projectFor(project).id.toUpperCase() + '_URL'] || projectFor(project).url;
  if (!url || !['http:', 'https:'].includes(new URL(url).protocol))
    throw Error('Set a valid HTTP(S) preview URL on the AppPath host.');
  return url;
}

export const web = {
  title: 'Chromium',
  available: () => true,
  canReplay: true,
  supportsExpect: true,
  platforms: Object.keys(profiles).filter((k) => profiles[k].width),
  async open({ platform, project }) {
    const url = webTarget(project);
    const profile = profiles[platform];
    if (!profile?.width) throw Error('Choose an iPhone, Pixel or desktop web profile.');
    const { width, height } = profile;
    const mobile = !!profile.device;
    const browser = await chromium.launch({ executablePath: chromePath() });
    const close = () => browser.close();
    try {
      const page = await browser.newPage({
        viewport: { width, height },
        screen: { width, height },
        deviceScaleFactor: 1,
        isMobile: mobile,
        hasTouch: mobile,
        locale: 'en-US',
        reducedMotion: 'reduce',
        ...(mobile && { userAgent: devices[profile.device].userAgent }),
      });
      page.setDefaultTimeout(45000);
      const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
      if (!response?.ok()) throw Error('Page returned HTTP ' + response?.status());
      await page.waitForFunction(
        () => document.body?.innerText.trim().length || document.querySelector('canvas'),
      );
      async function perform(action) {
        const { type, x, y, toX, toY, selector, text, duration } = action;
        if (type === 'click') return page.locator(selector).click();
        if (type === 'fill') return page.locator(selector).fill(text);
        if (type === 'text') return page.keyboard.insertText(text);
        if (type === 'tap')
          return mobile
            ? page.touchscreen.tap(x * width, y * height)
            : page.mouse.click(x * width, y * height);
        if (type === 'back') return page.goBack({ waitUntil: 'domcontentloaded' });
        if (type === 'enter') return page.keyboard.press('Enter');
        if (type === 'swipe') {
          await page.mouse.move(x * width, y * height);
          // Scroll the container under the pointer instead of selecting page text.
          await page.mouse.wheel((x - toX) * width, (y - toY) * height);
          return page.waitForTimeout(duration);
        }
        throw Error('Unsupported web action.');
      }
      return {
        web: true,
        sourceRevision:
          project !== 'custom' && url === projectFor(project).url
            ? 'public deployment (revision unknown)'
            : 'configured preview (revision unknown)',
        device: profile.label + ' · ' + width + ' × ' + height,
        close,
        perform,
        async frame(expect) {
          if (expect)
            await page
              .getByText(expect, { exact: false })
              .filter({ visible: true })
              .first()
              .waitFor({ state: 'visible', timeout: 90000 });
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(300);
          return page.screenshot({ animations: 'disabled', timeout: 45000 });
        },
      };
    } catch (error) {
      await close();
      throw error;
    }
  },
};
