import { setTimeout as delay } from 'node:timers/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const defaults = { ios: 'iphone-16-pro', android: 'pixel-9' };
const clientPath = () => resolve(process.env.WEB_SIM_DIR || '.runtimes/web-sim', 'agent/client.mjs');

export const webSim = {
  title: 'Web Sim',
  supportsExpect: true,
  canReplay: true,
  available: () => existsSync(clientPath()),
  async open({ platform, device = defaults[platform], build, appId }) {
    if (!this.available()) throw Error('Run npm run setup:web-sim and npm run web-sim first.');
    const { run } = await import(pathToFileURL(clientPath()));
    const profiles = await run('devices', { os: platform });
    const profile = profiles.find((p) => p.id === device);
    if (!profile) throw Error('Unknown ' + platform + ' device: ' + device);
    if (build) {
      const extension = platform === 'ios' ? '.ipa' : '.apk';
      if (!build.toLowerCase().endsWith(extension)) throw Error('Expected a ' + extension + ' file.');
      appId = (await run('install', { path: resolve(build) })).app;
    }
    if (!appId) throw Error('Provide a build or a Web Sim appId.');
    const { session } = await run('open', { app: appId, device });
    const send = (command, args) => run(command, { ...args, session });
    const close = async () => {
      await send('close');
      // Web Sim acknowledges before Chromium disconnects. A new install can otherwise target the dying tab.
      for (let i = 0; i < 50; i++) {
        if (!(await run('sessions')).some((tab) => tab.session === session)) return;
        await delay(100);
      }
      throw Error('Web Sim session did not finish closing.');
    };
    try {
      await send('wait', { app: appId, screen: 'app', timeout: 30000 });
    } catch (error) {
      await close();
      throw error;
    }
    return {
      device: profile.name,
      close,
      replayOptions: { appId, build: undefined },
      async perform({ type, ...args }) {
        if (type === 'text') return send('text', { value: args.text });
        return send(type, { ...args, units: 'normalized' });
      },
      async frame(expect) {
        await send('wait', { app: appId, screen: 'app', ...(expect && { text: expect }) });
        const { png } = await send('screenshot', { maxWidth: 720 });
        return Buffer.from(png, 'base64');
      },
    };
  },
};
