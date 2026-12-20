import { parseArgs } from 'node:util';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { buildJourney } from 'ui-journey-review';
import { capture } from './capture.js';
import { listReviews, makeReview, saveReview, loadReview } from './reviews.js';
import { bundle } from './html.js';

const {
  values,
  positionals: [cmd, file],
} = parseArgs({
  options: {
    port: { type: 'string' },
    runtime: { type: 'string' },
    build: { type: 'string' },
    device: { type: 'string' },
  },
  allowPositionals: true,
});

try {
  if (cmd === 'serve') {
    const { serve } = await import('./server.js');
    const server = await serve(Number(values.port || 3000));
    process.once('SIGINT', () => server.close());
    process.once('SIGTERM', () => server.close());
  } else if (cmd === 'capture' && file) {
    if (values.build) values.build = resolve(values.build);
    const review = await makeReview(await capture(file, { ...values, id: 'journey-' + Date.now() }));
    const dir = await saveReview('captures', review);
    console.log('Saved ' + dir + ' · run npm start to review');
  } else if (cmd === 'build') {
    const reviews = file ? [await loadReview(file)] : await listReviews();
    const render = await bundle();
    await mkdir('dist', { recursive: true });
    for (const { doc, dir } of reviews) {
      if (!/^[a-z][a-z0-9_-]*$/.test(doc.id)) throw Error('Invalid journey ID.');
      await buildJourney({ input: doc, baseDir: dir, output: 'dist/offloop/' + doc.id });
    }
    await writeFile('dist/index.html', render(reviews));
    console.log('Built dist/index.html and ' + reviews.length + ' Offloop reviews in dist/offloop/');
  } else {
    throw Error('Use npm start, npm run capture -- path/to/flow.json or npm run build [-- path/to/capture].');
  }
} catch (error) {
  console.error('AppPath:', error.message);
  process.exitCode = 1;
}
