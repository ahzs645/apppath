import { setTimeout as delay } from 'node:timers/promises';

// Zoes controls a running device. It never installs, resets or launches an app.
export const zoes = {
  title: 'Zoes Device',
  available: () => !!process.env.ZOES_URL,
  async open({ platform, device = process.env.ZOES_DEVICE }) {
    if (!this.available()) throw Error('Set ZOES_URL to the private URL printed by zoes-device serve.');
    const base = new URL(process.env.ZOES_URL.replace(/\/?$/, '/') + 'api/devices');
    async function request(suffix, body) {
      const response = await fetch(base.href + suffix, {
        signal: AbortSignal.timeout(15000),
        redirect: 'error',
        ...(body && {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
      });
      if (!response.ok) throw Error('Zoes returned HTTP ' + response.status);
      return response;
    }
    const { devices } = await (await request('')).json();
    const matches = (devices || []).filter(
      (d) => d.booted && d.platform === platform && (!device || d.id === device),
    );
    if (matches.length !== 1) throw Error('Select one running ' + platform + ' device with ZOES_DEVICE.');
    const path = '/' + encodeURIComponent(matches[0].id);
    const input = (body) => request(path + '/input', body);
    const touch = (phase, x, y) => input({ type: 'touch', phase, x, y });
    return {
      device: matches[0].name,
      async perform({ type, x, y, toX = x, toY = y, duration = 350, text }) {
        if (type === 'text') return input({ type, text });
        await touch('down', x, y);
        try {
          if (type === 'swipe') {
            for (let i = 1; i <= 12; i++) {
              await delay(duration / 12);
              await touch('move', x + ((toX - x) * i) / 12, y + ((toY - y) * i) / 12);
            }
          }
        } finally {
          await touch('up', toX, toY);
        }
      },
      async frame() {
        return Buffer.from(await (await request(path + '/screenshot')).arrayBuffer());
      },
      async close() {},
    };
  },
};
