// Keeps a replay in the view browser as a run of this browser.
import { takePicture } from '../board/capture.js';
import { lookAt } from './phone.js';
import { recordRun } from './record.js';
import { keepPicture, saveRun, trim } from './store.js';

const load = (path) =>
  fetch(new URL(path, import.meta.url)).then(
    (answer) => (answer.ok ? answer.json() : undefined),
    () => undefined,
  );
let facts;
const pin = { PGMaps: 'pgmaps', TCGer: 'tcger', Android: 'android' };
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

// `messages` fills up with what the app writes to its console.
export async function keepReplay({ frame, row, settings, phone, messages }) {
  facts ||= Promise.all([load('./site.json'), load('../views/sources.json')]);
  const [site, pins] = await facts;
  const source = pins?.[pin[row.app]];
  const kept = recordRun(
    {
      by: 'replay',
      app: row.app,
      view: row.id,
      title: row.title,
      settings: { ...settings },
      phone,
      site: { address: new URL('../../', import.meta.url).href, ...site },
      ...(source && { source: { repo: source.repo, commit: source.sha } }),
    },
    {
      look: async (step) => ({ ...(await lookAt(frame, step)), messages: messages.splice(0) }),
      // The copy of a large page can take long. The replay goes on without it.
      async picture() {
        const blob = await Promise.race([
          takePicture(frame),
          pause(6000).then(() => Promise.reject(Error('The picture took too long'))),
        ]);
        return new Uint8Array(await blob.arrayBuffer());
      },
      keep: keepPicture,
      save: saveRun,
    },
  );
  // The viewer has opened it already.
  await kept.step({ do: 'open', view: row.id }, () => undefined, `“${row.title}”`);
  return {
    // Give the app a moment to show what the step did.
    step: (step, act) =>
      kept.step(step, async () => {
        const problem = await act();
        await pause(problem ? 0 : 450);
        return problem;
      }),
    async finish() {
      const run = await kept.finish();
      await trim(run.id);
      return new URL('./#' + run.id, import.meta.url).href;
    },
  };
}
