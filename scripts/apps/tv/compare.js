// AppPath's watch and TV beside Apple's simulator: npm run compare:watch and compare:tv. They need
// a Mac with Xcode and watchOS or tvOS: xcodebuild -downloadPlatform tvOS. Words after -- choose
// screens, such as "List", or watches, such as "watch-40". Apple's pictures are kept until a
// screen's code changes. They stay in dist: never commit them.
import { execFile, execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';
import { chromePath } from '../../../src/runtimes/web.js';
import { serveSite } from '../../serve.js';
import { screens } from './screens.js';

const tv = process.argv[2] === 'tv';
const on = tv ? 'tv' : 'watch';
const out = resolve('dist', on === 'tv' ? 'tv-apple' : 'watch');
const name = tv ? 'Tv' : 'Watch';
const source = readFileSync(new URL(`./${name}.swift`, import.meta.url), 'utf8');
const all = [...source.matchAll(/^struct (\w+)Screen: View/gm)].map(([, name]) => name);
const words = process.argv.slice(tv ? 3 : 2);
const asked = words.filter((word) => !word.startsWith('--'));
// The symbols and fonts of a pack, see PACKS.md: --pack=apple
const pack = words.find((word) => word.startsWith('--pack='))?.slice(7);
// The settings of the TV that are on, by their names in the address of our page:
// --with=bold,contrast=more,text=accessibility3
const chosen = Object.fromEntries(
  (words.find((word) => word.startsWith('--with='))?.slice(7) ?? '')
    .split(',')
    .filter(Boolean)
    .map((word) => word.split('='))
    .map(([name, value = '1']) => [name, value]),
);
// Where tvOS keeps them.
const keys = {
  bold: 'EnhancedTextLegibilityEnabled',
  contrast: 'DarkenSystemColors',
  transparency: 'EnhancedBackgroundContrastEnabled',
  motion: 'ReduceMotionEnabled',
};
const wrong = Object.keys(chosen).filter((name) => name !== 'text' && !keys[name]);
if (wrong.length || (!tv && Object.keys(chosen).length)) throw Error('Not a setting of a TV: ' + wrong);
const sizes = { xLarge: 'XL', xxLarge: 'XXL', xxxLarge: 'XXXL', accessibility1: 'AccessibilityM' };
Object.assign(sizes, { accessibility2: 'AccessibilityL', accessibility3: 'AccessibilityXL' });
Object.assign(sizes, { accessibility4: 'AccessibilityXXL', accessibility5: 'AccessibilityXXXL' });
const suffix = Object.entries(chosen)
  .map(([name, value]) => '-' + (name === 'text' ? value : name))
  .join('');
const pick = (list) => list.filter((name) => asked.includes(name));
const names = pick(all).length ? pick(all) : all;
// The devices of the simulator that have the size of one of ours.
const models = tv
  ? {
      'apple-tv': 'Apple TV 4K (4th generation) (at 1080p)',
      'apple-tv-light': 'Apple TV 4K (4th generation) (at 1080p)',
    }
  : {
      'watch-46': 'Apple Watch Series 12 (46mm)',
      'watch-42': 'Apple Watch Series 12 (42mm)',
      'watch-49': 'Apple Watch Ultra 4 (49mm)',
      'watch-44': 'Apple Watch SE 3 (44mm)',
      'watch-40': 'Apple Watch SE 3 (40mm)',
      'watch-45': 'Apple Watch Series 9 (45mm)',
      'watch-41': 'Apple Watch Series 9 (41mm)',
      'watch-ultra-2': 'Apple Watch Ultra 2 (49mm)',
    };
const watches = pick(Object.keys(models)).length ? pick(Object.keys(models)) : [tv ? 'apple-tv' : 'watch-46'];
const unknown = asked.filter((word) => !all.includes(word) && !models[word]);
if (unknown.length) throw Error('Not a screen or a watch: ' + unknown);
// A TV is also light.
const deviceOf = (watch) => watch.replace('-light', '');
const look = (watch) => (watch.endsWith('-light') ? 'light' : 'dark');
const bundle = 'app.apppath.' + on;
const xcrun = (...words) =>
  execFileSync('xcrun', words, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const host = `import SwiftUI
@main struct AppPathHost: App {
    private let name = UserDefaults.standard.string(forKey: "screen") ?? ""
    var body: some Scene {
        WindowGroup {
            Group {
                switch name {
${all.map((name) => `                case "${name}": ${name}Screen()`).join('\n')}
                default: Color.clear
                }
            }
        }
    }
}
`;
mkdirSync(out, { recursive: true });
const app = `${out}/${name}.app`;
function buildApp() {
  rmSync(app, { recursive: true, force: true });
  mkdirSync(app);
  writeFileSync(out + '/Host.swift', host);
  copyFileSync(new URL(`./${name}.swift`, import.meta.url), `${out}/${name}.swift`);
  const sdk = ['--sdk', tv ? 'appletvsimulator' : 'watchsimulator'];
  const os = tv ? 'tvos' : 'watchos';
  const version = xcrun(...sdk, '--show-sdk-version').trim();
  xcrun(
    ...[...sdk, 'swiftc', '-target', `arm64-apple-${os}${version}-simulator`, '-swift-version', '5'],
    ...['-parse-as-library', '-Onone', '-module-name', name, '-o', `${app}/${name}`],
    ...[out + '/Host.swift', `${out}/${name}.swift`],
  );
  const info = {
    CFBundleIdentifier: bundle,
    CFBundleExecutable: name,
    CFBundleName: name,
    CFBundlePackageType: 'APPL',
    CFBundleVersion: '1',
    CFBundleShortVersionString: '1.0',
    MinimumOSVersion: version,
    UIDeviceFamily: [tv ? 3 : 4],
    ...(!tv && { WKApplication: true, WKWatchOnly: true }),
  };
  writeFileSync(app + '/Info.plist', JSON.stringify(info));
  execFileSync('plutil', ['-convert', 'binary1', app + '/Info.plist']);
  execFileSync('codesign', ['-s', '-', '--force', app], { stdio: 'ignore' });
}

const devices = Object.values(
  JSON.parse(xcrun('simctl', 'list', 'devices', 'available', '-j')).devices,
).flat();
const apples = (watch, name) => `${out}/${watch}${suffix}-${name}.apple.png`;
const ours = (watch, name) => `${out}/${watch}${suffix}-${name}.ours.png`;
// The code of a screen is kept beside its picture, to see whether it changed.
const codeOf = (name) => source.match(new RegExp(`^struct ${name}Screen: View[^]*?^}`, 'm'))[0];
const keptCode = (watch, name) => apples(watch, name) + '.swift';
const lacks = (watch) =>
  names.filter((name) => {
    const kept = keptCode(watch, name);
    return !existsSync(kept) || readFileSync(kept, 'utf8') !== codeOf(name);
  });
const run = promisify(execFile);
const simctl = (...words) => run('xcrun', ['simctl', ...words]);
/** Turns the chosen settings on, or off again. An app reads them when it starts. */
async function choose(udid, on) {
  for (const name of Object.keys(chosen).filter((name) => keys[name])) {
    const where = ['com.apple.Accessibility', keys[name], '-bool', on ? 'YES' : 'NO'];
    await simctl('spawn', udid, 'defaults', 'write', ...where);
  }
}
/** A whole TV in light or dark: alerts and glass follow the TV and not the app. */
const looks = ['com.apple.PineBoard', 'SystemAppearanceKey'];
async function lookOf(udid) {
  const answer = await simctl('spawn', udid, 'defaults', 'read', ...looks).catch(() => {});
  return answer?.stdout.trim() === '0' ? 'light' : 'dark';
}
const setLook = (udid, look) =>
  simctl('spawn', udid, 'defaults', 'write', ...looks, '-int', look === 'light' ? '0' : '1');
const size = chosen.text
  ? ['-UIPreferredContentSizeCategoryName', 'UICTContentSizeCategory' + sizes[chosen.text]]
  : [];
async function photograph(watch) {
  // One that is on already, or a new one that is deleted again: each takes a gigabyte.
  const known = devices.find(({ name, state }) => name === models[watch] && state === 'Booted');
  const udid = known?.udid ?? (await simctl('create', 'AppPath ' + on, models[watch])).stdout.trim();
  let before;
  try {
    if (!known) await simctl('boot', udid);
    await simctl('bootstatus', udid);
    await simctl('install', udid, app);
    await choose(udid, true);
    if (tv) {
      before = await lookOf(udid);
      await setLook(udid, look(watch));
    }
    for (const name of lacks(watch)) {
      // A TV goes to its home screen first, or the next start is lost.
      await simctl('terminate', udid, bundle).catch(() => {});
      if (tv) await wait(1200);
      await simctl('launch', udid, bundle, '-screen', name, ...size);
      // Its first picture needs a moment.
      await wait(tv ? 2500 : 1500);
      await simctl('io', udid, 'screenshot', apples(watch, name));
      writeFileSync(keptCode(watch, name), codeOf(name));
    }
  } finally {
    await choose(udid, false).catch(() => {});
    if (before) await setLook(udid, before).catch(() => {});
    if (!known) {
      await simctl('shutdown', udid).catch(() => {});
      await simctl('delete', udid);
    }
  }
}

const files = serveSite('dist/pages');
const server = createServer((request, response) => {
  if (request.url === '/source.json')
    return response.end(JSON.stringify({ files: { 'Probe.swift': source }, open: 'Probe.swift' }));
  files.emit('request', request, response);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ executablePath: chromePath() });
async function draw(watch) {
  const page = await browser.newPage(
    tv
      ? { viewport: { width: 2400, height: 1400 } }
      : { viewport: { width: 1000, height: 900 }, deviceScaleFactor: 2 },
  );
  for (const name of names) {
    const query = `?on=${on}&device=${deviceOf(watch)}&scheme=${look(watch)}&source=/source.json&view=${name}Screen${pack ? `&symbols=${pack}&fonts=${pack}` : ''}&${new URLSearchParams(chosen)}`;
    await page.goto(base + 'lab/tv/' + query);
    await page.waitForFunction(() => document.documentElement.dataset.screen === 'ready');
    await wait(700);
    const path = ours(watch, name);
    // The picture of the page, with what has the focus.
    if (tv) await page.locator('#glass').screenshot({ path });
    else {
      const picture = await page.evaluate(() => document.querySelector('#glass canvas').toDataURL());
      writeFileSync(path, Buffer.from(picture.split(',')[1], 'base64'));
    }
  }
  await page.close();
}
const missing = watches.filter((watch) => lacks(watch).length);
if (missing.length) buildApp();
// --apple takes only the pictures of the simulator.
const alone = words.includes('--apple');
const drawing = alone || Promise.all(watches.map(draw));
// One after the other: each simulator is a whole watch.
for (const watch of missing) await photograph(watch);
await drawing;

// Sheets: Apple's above, ours below. A TV has at most 12 on each: more are too much for a page.
for (const watch of alone ? [] : watches) {
  const { size, corner } = screens[deviceOf(watch)];
  const [width, height] = size.map((side) => side / (tv ? 3 : 1));
  const image = (file) =>
    `<img width="${width}" height="${height}" src="data:image/png;base64,${readFileSync(file, 'base64')}">`;
  const most = tv ? 12 : names.length;
  for (let at = 0; at < names.length; at += most) {
    const some = names.slice(at, at + most);
    const page = await browser.newPage({
      viewport: { width: Math.min(some.length, tv ? 3 : 7) * (width + 12), height: 300 },
    });
    const cells = some.map(
      (name) => `<div>${name}<br>${image(apples(watch, name))}<br>${image(ours(watch, name))}</div>`,
    );
    await page.setContent(
      `<style>body{margin:6px;display:flex;flex-wrap:wrap;gap:12px;background:#555;color:#fff;font:12px sans-serif}img{border-radius:${corner}px;margin-top:4px}</style>${cells.join('')}`,
    );
    const path = `${out}/${watch}${suffix}${at ? '-' + (at / most + 1) : ''}.png`;
    await page.screenshot({ path, fullPage: true });
    await page.close();
    console.log(path);
  }
}
await browser.close();
server.close();
