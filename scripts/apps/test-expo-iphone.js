// An Expo project on the phone with its iPhone files: npm run test:expo-iphone
// EXPO_PROJECT is the folder of a project as in EXPO.md. No server may run in it.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { serveExpo, startIphone, upstreamOf } from './expo/server.js';

const project = process.env.EXPO_PROJECT;
if (!project) throw Error('Set EXPO_PROJECT to the folder of the project.');
const out = process.env.EXPO_OUT || 'dist/expo';
mkdirSync(out, { recursive: true });
const header = (title, top) => `import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
export const Header = ({ color }) => {
  const { top } = useSafeAreaInsets();
  return <Text style={{ color, fontSize: 28, fontWeight: '700', padding: 20, paddingTop: ${top} }}>${title}</Text>;
};
`;
const files = {
  'App.tsx': readFileSync(new URL('expo/iphone/sample.tsx', import.meta.url), 'utf8'),
  'Header.tsx': header('The iPhone app', 'top'),
  'Header.web.tsx': header('The website', '0'),
};
for (const name of Object.keys(files))
  if (name !== 'App.tsx' && existsSync(join(project, name)))
    throw Error(`${name} is in the project already. Use a project made for this test.`);
const before = readFileSync(join(project, 'App.tsx'));
const upstream = upstreamOf(process.env.EXPO_PORT || '8099');
const server = serveExpo({ site: resolve('dist/pages'), upstream });
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}/`;
let expo, browser;
try {
  for (const [name, code] of Object.entries(files)) writeFileSync(join(project, name), code);
  expo = startIphone(project, upstream);
  expo.removeAllListeners('exit');
  for (let i = 0; !(await fetch(upstream).catch(() => null))?.ok; i++) {
    if (i > 120 || expo.exitCode != null) throw Error('Expo did not start.');
    await new Promise((done) => setTimeout(done, 500));
  }
  browser = await chromium.launch({ executablePath: chromePath() });
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, hasTouch: true });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base + 'lab/phone/?show=expo&ap-device=iphone-17-pro&ap-scheme=light');
  const app = page.frameLocator('iframe[title="Expo app"]');
  // The iPhone's file, below the clock, with the iPhone's name for the system.
  const title = app.getByText('The iPhone app');
  await title.waitFor({ timeout: 60000 });
  await app.getByText('ios page 0 said nothing').waitFor();
  assert.equal(await title.evaluate((e) => getComputedStyle(e).paddingTop), '62px');
  await page.waitForTimeout(500);
  await page.screenshot({ path: out + '/iphone-light.png' });

  const touch = await page.context().newCDPSession(page);
  const swipe = async (x, y, toX, toY) => {
    const send = (type, x, y) =>
      touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await send('touchStart', x, y);
    for (let i = 1; i <= 8; i++) {
      await send('touchMove', x + ((toX - x) * i) / 8, y + ((toY - y) * i) / 8);
      await page.waitForTimeout(16);
    }
    await send('touchEnd');
    await page.waitForTimeout(900);
  };
  // A list in a view without a height scrolls, and a finger moves to the next page.
  const top = async () => (await app.getByText('Row 5', { exact: true }).boundingBox())?.y;
  const at = await top();
  await swipe(200, 650, 200, 450);
  assert.ok((await top()) < at - 100, 'The list scrolls.');
  await swipe(340, 500, 60, 505);
  await app.getByText('ios page 1').waitFor();
  // A question of the phone, which React Native Web leaves out.
  await app.getByRole('button', { name: 'Ask' }).tap();
  await app.getByRole('button', { name: 'Delete' }).waitFor();
  await page.evaluate(() => window.appPathPhone.change({ scheme: 'dark' }));
  await page.waitForTimeout(600);
  await page.screenshot({ path: out + '/iphone-dark.png' });
  await app.getByRole('button', { name: 'Delete' }).tap();
  await app.getByText('said yes').waitFor();
  // A saved file is on the phone, and the answer stays.
  writeFileSync(join(project, 'Header.tsx'), files['Header.tsx'].replace('iPhone app', 'new app'));
  await app.getByText('The new app').waitFor();
  await app.getByText('ios page 1 said yes').waitFor();
  assert.deepEqual(errors, []);
  console.log('Expo with iPhone files: header, list, pages, question, dark mode and fast refresh work.');
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
  expo?.kill('SIGTERM');
  writeFileSync(join(project, 'App.tsx'), before);
  for (const name of ['Header.tsx', 'Header.web.tsx']) rmSync(join(project, name), { force: true });
}
process.exit(process.exitCode ?? 0);
