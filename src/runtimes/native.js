import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { prepareMobile } from '../../scripts/mobile-preview.js';

export const nativeApp = {
  title: 'OpenPeach · React Native',
  canReplay: true,
  supportsExpect: true,
  available: () => existsSync('.runtimes/openpeach/node_modules/react/index.js'),
  async open({ project, platform }) {
    if (!this.available()) throw Error('Run npm run setup:openpeach and install the app dependencies first.');
    const dir = await mkdtemp(join(tmpdir(), 'apppath-rn-'));
    let child,
      failure,
      pending,
      stderr = '';
    async function close() {
      if (child && child.exitCode === null && !child.killed) child.kill();
      await rm(dir, { recursive: true, force: true });
    }
    function fail(error) {
      failure = error;
      pending?.reject(error);
    }
    function exchange(data) {
      if (failure) throw failure;
      if (pending) throw Error('Wait for the previous OpenPeach frame.');
      return new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => fail(Error('OpenPeach timed out. Check the project and retry.')),
          120000,
        );
        pending = { resolve, reject, timer };
        if (data) child.stdin.write(JSON.stringify(data) + '\n');
      }).finally(() => {
        clearTimeout(pending.timer);
        pending = null;
      });
    }
    try {
      const sourceRevision = await prepareMobile(project, platform, dir);
      child = spawn(process.env.BUN_PATH || 'bun', ['scripts/native/worker.js', dir, platform], {
        stdio: 'pipe',
      });
      child.stderr.on('data', (chunk) => {
        stderr = (stderr + chunk).slice(-1400);
      });
      child.on('error', fail);
      child.stdin.on('error', fail);
      child.on('exit', () => fail(Error('OpenPeach exited. ' + stderr)));
      const lines = createInterface({ input: child.stdout });
      lines.on('line', (line) => {
        if (!line.startsWith('APPATH ') || !pending) return;
        try {
          const data = JSON.parse(line.slice(7));
          if (data.error) pending.reject(Error(data.error));
          else pending.resolve(data);
        } catch (error) {
          fail(error);
        }
      });
      const { ready: device } = await exchange();
      let tap;
      return {
        device,
        native: true,
        sourceRevision,
        close,
        async perform(action) {
          if (!['tap', 'press'].includes(action.type))
            throw Error('This preview supports pressing controls only.');
          if (tap) await exchange({ tap });
          tap = action.label || { x: action.x, y: action.y };
        },
        async frame(expect) {
          const command = { tap, expect };
          tap = null;
          const result = await exchange(command);
          if (project === 'pgmaps' && !result.vectors)
            throw Error('OpenPeach did not render the flight geometry.');
          return Buffer.from(result.png, 'base64');
        },
      };
    } catch (e) {
      await close();
      throw e;
    }
  },
};
