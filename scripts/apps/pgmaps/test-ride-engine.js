// The online check is deliberately separate from the ordinary local ride.
// Linux's software Vulkan mode is for a trusted loopback build only.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

const service = 'https://pgmaps.ahmadjalil.com/engines/smartimposter/';

export function rideTestMode(args, base) {
  const usage = 'Expected [--last-spike [--smartimposter [--swiftshader]]]';
  assert(
    args.every((arg) => ['--last-spike', '--smartimposter', '--swiftshader'].includes(arg)),
    usage,
  );
  assert.equal(new Set(args).size, args.length, usage);
  const named = args.includes('--last-spike');
  const smart = args.includes('--smartimposter');
  const software = args.includes('--swiftshader');
  assert((!smart || named) && (!software || smart), usage);
  const launch = { args: ['--mute-audio'] };
  if (!smart) launch.args.unshift('--enable-unsafe-swiftshader');
  if (software) {
    assert.equal(process.platform, 'linux', 'The software WebGPU check requires Linux');
    assert(
      ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname),
      'Use a loopback PAGES_URL for software WebGPU',
    );
    assert(process.env.DISPLAY, 'Run the software WebGPU check under xvfb-run -a or a local X display');
    const icd = process.env.VK_ICD_FILENAMES || '/usr/lib/chromium/vk_swiftshader_icd.json';
    assert(existsSync(icd), 'Set VK_ICD_FILENAMES to Chromium’s SwiftShader ICD file');
    launch.env = { ...process.env, VK_ICD_FILENAMES: icd };
    launch.args.push(
      '--enable-unsafe-webgpu',
      '--enable-unsafe-swiftshader',
      '--use-angle=swiftshader',
      // Dawn and the screenshot compositor must use the same Vulkan backend.
      // See https://github.com/visgl/luma.gl/issues/2874.
      '--enable-gpu',
      '--enable-features=Vulkan',
      '--use-vulkan=swiftshader',
      '--ignore-gpu-blocklist',
    );
  }
  return { named, smart, software, launch };
}

export async function watchRideEngine(page, checks, base, software) {
  const report = (checks.smartimposter = { software, requests: 0, early: 0, worker: false, picture: false });
  const resources = new Set();
  const workers = new Set();
  const context = page.context();
  if (software) {
    await context.route('**/*', (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === base.origin || (url.href.startsWith(service) && !request.isNavigationRequest()))
        return route.continue();
      return route.abort('blockedbyclient');
    });
  }
  let starting = false;
  context.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith(service)) return;
    if (!starting) report.early++;
    report.requests++;
    resources.add(url.slice(service.length).split('?')[0]);
  });
  // Observe the worker without patching its constructor or message stream.
  page.on('worker', (worker) => {
    if (!worker.url().startsWith('blob:')) return;
    let ended = false;
    worker.on('close', () => {
      ended = true;
      workers.delete(worker);
    });
    worker
      .evaluate(() => self.name)
      .then((name) => {
        if (!ended && name === 'SmartImposter') workers.add(worker);
      })
      .catch(() => {});
  });
  return {
    async choose() {
      const panel = page.getByRole('dialog', { name: 'Map options', exact: true });
      await page.getByLabel('Map options and credits', { exact: true }).tap();
      await panel.getByTestId('ski-plan').waitFor();
      const toggle = panel.getByRole('switch', { name: 'Prefer SmartImposter', exact: true });
      assert.equal(
        await toggle.count(),
        1,
        'No renderer switch. Use a secure current Field preview with WebGPU.',
      );
      assert.equal(await toggle.getAttribute('aria-checked'), 'false');
      assert.equal(
        await toggle.getAttribute('aria-description'),
        'Your next ride downloads SmartImposter and forest models from PGMaps.',
      );
      assert.equal(report.early, 0, 'Downloaded graphics before opting in');
      await toggle.scrollIntoViewIfNeeded();
      await toggle.tap();
      await panel.locator('[data-testid=ski-engine][aria-checked=true]').waitFor();
      await panel.getByLabel('Close', { exact: true }).tap();
      await panel.waitFor({ state: 'hidden' });
    },
    starting() {
      assert.equal(report.early, 0, 'Downloaded graphics before starting the ride');
      starting = true;
    },
    async picture(canvas, sheet) {
      // PGMaps displays this renderer only after its own engine session
      // receives pgmaps-engine-ready for the submitted hill scene.
      const renderer = sheet.getByText('SmartImposter', { exact: true });
      if (!(await renderer.count())) {
        const details = (await sheet.innerText()).split('Renderer').at(-1).slice(0, 220);
        throw Error('PGMaps did not display SmartImposter. ' + details);
      }
      for (const file of [
        'engine-manifest.json',
        'LICENSE-SMARTIMPOSTER',
        'pgmaps-engine.js',
        'pkg/si_web_harness_bg.wasm',
        'assets/manifest.json',
        'assets/plants.bin.br',
      ])
        assert(resources.has(file), 'Missing renderer input ' + file);
      assert(
        [...resources].some((path) => path.startsWith('assets/atlas_')),
        'No forest atlas received',
      );
      await this.active(canvas);
    },
    async active(canvas) {
      report.worker = workers.size === 1;
      assert(report.worker, 'Expected one live SmartImposter module worker');
      assert(
        await canvas.evaluate((el) => el.isConnected && el.matches('[data-engine="smartimposter"] canvas')),
        'SmartImposter was replaced by Three.js',
      );
    },
  };
}
