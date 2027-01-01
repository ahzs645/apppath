// AppPath's watch beside Apple's simulator: npm run compare:watch. It needs a Mac with Xcode
// and watchOS: xcodebuild -downloadPlatform watchOS. Words after -- choose screens, such as
// "List", or watches, such as "watch-40". Apple's pictures are kept until a screen's code changes.
// They stay in dist: never commit them.
import { execFile, execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';
import { chromePath } from '../../../src/runtimes/web.js';
import { screens } from './screens.js';

const out = resolve('dist/watch');
const source = readFileSync(new URL('./Watch.swift', import.meta.url), 'utf8');
const all = [...source.matchAll(/^struct (\w+)Screen: View/gm)].map(([, name]) => name);
const asked = process.argv.slice(2);
const pick = (list) => list.filter((name) => asked.includes(name));
const names = pick(all).length ? pick(all) : all;
// The watches of the simulator that have the size of one of ours.
const models = {
  'watch-46': 'Apple Watch Series 12 (46mm)',
  'watch-42': 'Apple Watch Series 12 (42mm)',
  'watch-49': 'Apple Watch Ultra 4 (49mm)',
  'watch-44': 'Apple Watch SE 3 (44mm)',
  'watch-40': 'Apple Watch SE 3 (40mm)',
  'watch-45': 'Apple Watch Series 9 (45mm)',
  'watch-41': 'Apple Watch Series 9 (41mm)',
  'watch-ultra-2': 'Apple Watch Ultra 2 (49mm)',
};
const watches = pick(Object.keys(models)).length ? pick(Object.keys(models)) : ['watch-46'];
const unknown = asked.filter((word) => !all.includes(word) && !models[word]);
if (unknown.length) throw Error('Not a screen or a watch: ' + unknown);
const bundle = 'app.apppath.watch';
const xcrun = (...words) =>
  execFileSync('xcrun', words, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const host = `import SwiftUI
@main struct AppPathWatch: App {
    private let name = UserDefaults.standard.string(forKey: "screen") ?? ""
    var body: some Scene {
        WindowGroup {
            switch name {
${all.map((name) => `            case "${name}": ${name}Screen()`).join('\n')}
            default: Color.clear
            }
        }
    }
}
`;
mkdirSync(out, { recursive: true });
const app = out + '/Watch.app';
function buildApp() {
  rmSync(app, { recursive: true, force: true });
  mkdirSync(app);
  writeFileSync(out + '/Host.swift', host);
  copyFileSync(new URL('./Watch.swift', import.meta.url), out + '/Watch.swift');
  const sdk = ['--sdk', 'watchsimulator'];
  const version = xcrun(...sdk, '--show-sdk-version').trim();
  xcrun(
    ...[...sdk, 'swiftc', '-target', `arm64-apple-watchos${version}-simulator`, '-swift-version', '5'],
    ...['-parse-as-library', '-Onone', '-module-name', 'Watch', '-o', app + '/Watch'],
    ...[out + '/Host.swift', out + '/Watch.swift'],
  );
  const info = {
    CFBundleIdentifier: bundle,
    CFBundleExecutable: 'Watch',
    CFBundleName: 'Watch',
    CFBundlePackageType: 'APPL',
    CFBundleVersion: '1',
    CFBundleShortVersionString: '1.0',
    MinimumOSVersion: version,
    UIDeviceFamily: [4],
    WKApplication: true,
    WKWatchOnly: true,
  };
  writeFileSync(app + '/Info.plist', JSON.stringify(info));
  execFileSync('plutil', ['-convert', 'binary1', app + '/Info.plist']);
  execFileSync('codesign', ['-s', '-', '--force', app], { stdio: 'ignore' });
}

const devices = Object.values(
  JSON.parse(xcrun('simctl', 'list', 'devices', 'available', '-j')).devices,
).flat();
const apples = (watch, name) => `${out}/${watch}-${name}.apple.png`;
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
async function photograph(watch) {
  // One that is on already, or a new one that is deleted again: each takes a gigabyte.
  const known = devices.find(({ name, state }) => name === models[watch] && state === 'Booted');
  const udid = known?.udid ?? (await simctl('create', 'AppPath watch', models[watch])).stdout.trim();
  try {
    if (!known) await simctl('boot', udid);
    await simctl('bootstatus', udid);
    await simctl('install', udid, app);
    for (const name of lacks(watch)) {
      await simctl('launch', '--terminate-running-process', udid, bundle, '-screen', name);
      // Its first picture needs a moment.
      await wait(1500);
      await simctl('io', udid, 'screenshot', apples(watch, name));
      writeFileSync(keptCode(watch, name), codeOf(name));
    }
  } finally {
    if (!known) {
      await simctl('shutdown', udid).catch(() => {});
      await simctl('delete', udid);
    }
  }
}

const site = resolve('dist/pages');
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json' };
const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  if (path === '/watch.json')
    return response.end(JSON.stringify({ files: { 'Watch.swift': source }, open: 'Watch.swift' }));
  const file = resolve(site, '.' + path + (path.endsWith('/') ? 'index.html' : ''));
  try {
    if (!file.startsWith(site + sep)) throw Error();
    const body = readFileSync(file);
    response.setHeader('Content-Type', types[file.split('.').at(-1)] || 'application/octet-stream');
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ executablePath: chromePath() });
async function draw(watch) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 900 }, deviceScaleFactor: 2 });
  for (const name of names) {
    const query = `?on=watch&device=${watch}&source=/watch.json&view=${name}Screen`;
    await page.goto(base + 'lab/tv/' + query);
    await page.waitForFunction(() => document.querySelector('#glass canvas')?.width > 300);
    await wait(700);
    const picture = await page.evaluate(() => document.querySelector('#glass canvas').toDataURL());
    writeFileSync(`${out}/${watch}-${name}.ours.png`, Buffer.from(picture.split(',')[1], 'base64'));
  }
  await page.close();
}
const missing = watches.filter((watch) => lacks(watch).length);
if (missing.length) buildApp();
const drawing = Promise.all(watches.map(draw));
// One after the other: each simulator is a whole watch.
for (const watch of missing) await photograph(watch);
await drawing;

// One sheet for each watch: Apple's above, ours below.
for (const watch of watches) {
  const [width, height] = screens[watch].size;
  const page = await browser.newPage({
    viewport: { width: Math.min(names.length, 7) * (width + 12), height: 300 },
  });
  const image = (file) =>
    `<img width="${width}" height="${height}" src="data:image/png;base64,${readFileSync(file, 'base64')}">`;
  const cells = names.map(
    (name) =>
      `<div>${name}<br>${image(apples(watch, name))}<br>${image(`${out}/${watch}-${name}.ours.png`)}</div>`,
  );
  await page.setContent(
    `<style>body{margin:6px;display:flex;flex-wrap:wrap;gap:12px;background:#555;color:#fff;font:12px sans-serif}img{border-radius:${screens[watch].corner}px;margin-top:4px}</style>${cells.join('')}`,
  );
  await page.screenshot({ path: `${out}/${watch}.png`, fullPage: true });
  console.log(`${out}/${watch}.png`);
}
await browser.close();
server.close();
