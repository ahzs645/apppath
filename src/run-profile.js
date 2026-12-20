import { capture } from './capture.js';
import { projectFor } from './profiles.js';
import { makeReview, saveReview } from './reviews.js';
import { web } from './runtimes/web.js';

export async function runProfile(root, project, platform, runId) {
  projectFor(project);
  const native = ['ios', 'android'].includes(platform);
  if ((!native && !web.platforms.includes(platform)) || !/^web-[a-z0-9-]{1,45}$/.test(runId))
    throw Error('Invalid profile or run.');
  const id = runId + '-' + project + '-' + platform;
  const review = await makeReview(
    await capture('examples/' + project + (native ? '-native' : '') + '.json', { id, platform, runId }),
  );
  const hashes = Object.values(review.doc.screens).map((s) => s.variants.light.sha256);
  if (new Set(hashes).size !== hashes.length) throw Error('Two steps produced identical frames.');
  console.log('Saved', await saveReview(root, review));
  return review;
}
