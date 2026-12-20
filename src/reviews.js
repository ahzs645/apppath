import { projectFor } from './profiles.js';
import { layoutJourney, readImageDimensions, sha256Buffer, validateJourney } from 'ui-journey-review';
import { mkdir, readFile, readdir, writeFile, mkdtemp, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { validateSpec } from './capture.js';

const json = (value) => JSON.stringify(value, null, 2) + '\n';
const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));

export async function makeReview({ spec, frames }) {
  validateSpec(spec);
  const { app, platform, device, runtime, title, steps, branches = [] } = spec;
  const id = spec.id || 'journey-' + crypto.randomUUID();
  if (!/^[a-z][a-z0-9_-]{0,79}$/.test(id)) throw Error('Invalid journey ID');
  const media = platform === 'desktop-web' ? 'desktop-web' : 'mobile';
  const linked = spec.project && spec.project !== 'custom' ? projectFor(spec.project) : undefined;
  const screens = {};
  const assets = new Map();
  function nodes(list) {
    return list.map(({ id, title, via }, i) => {
      const { bytes, date } = frames.get(id);
      const { width, height, format } = readImageDimensions(bytes);
      const src = 'assets/' + id + '.' + format;
      assets.set(src, bytes);
      // The review theme changes the canvas. This is a single device capture.
      const variant = {
        src,
        width,
        height,
        sha256: sha256Buffer(bytes),
        provenance: { captureDate: date, capture: 'Same capture in both viewer themes' },
      };
      screens[id] = { title, platform: media, variants: { light: variant, dark: variant } };
      return {
        id,
        kind: 'screen',
        screen: id,
        title,
        state: via || (i ? 'Next screen' : 'Entry screen'),
        nextLabel: list[i + 1]?.via || 'Next',
      };
    });
  }
  const doc = await layoutJourney(
    {
      id,
      title,
      platform: media,
      ...(linked && { repo: linked.repository }),
      subtitle: [app, device, runtime].join(' · '),
      screens,
      nodes: nodes(steps),
      branches: branches.map((branch, i) => ({
        id: 'route-' + i,
        title: branch.title,
        from: branch.from,
        action: branch.steps[0].via || branch.title,
        nodes: nodes(branch.steps),
      })),
    },
    {
      defaultProvenance: {
        sourceRevision: spec.sourceRevision || 'local',
        locale: spec.locale || 'und',
        fixture: spec.fixture === true,
        device,
        runtime,
      },
    },
  );
  await validateJourney(doc, { checkFiles: false });
  return {
    meta: {
      app,
      platform,
      device,
      runtime,
      ...(linked && { project: linked.id }),
      ...(spec.runId && { runId: spec.runId }),
    },
    doc,
    assets,
  };
}

export async function saveReview(root, { meta, doc, assets }) {
  const dir = join(root, doc.id);
  await mkdir(root, { recursive: true });
  // Only expose complete, validated captures to the viewer.
  const staging = await mkdtemp(join(root, '.pending-'));
  try {
    await mkdir(join(staging, 'assets'));
    for (const [src, bytes] of assets) await writeFile(join(staging, src), bytes);
    await validateJourney(doc, { baseDir: staging, checkFiles: true });
    await writeFile(join(staging, 'journey.json'), json(doc));
    await writeFile(join(staging, 'app.json'), json(meta));
    await rename(staging, dir);
    return dir;
  } catch (error) {
    await rm(staging, { recursive: true, force: true });
    throw error;
  }
}

export async function loadReview(dir) {
  const meta = await readJson(join(dir, 'app.json'));
  const doc = await readJson(join(dir, 'journey.json'));
  const files = await validateJourney(doc, { baseDir: dir, checkFiles: true });
  const assets = new Map();
  for (const [src, file] of files) assets.set(src, await readFile(file));
  return { meta, doc, assets, dir };
}

export async function listReviews(rootDir = 'captures') {
  const list = [];
  for (const root of [rootDir, ...(rootDir === 'captures' ? ['showcase'] : []), 'examples']) {
    const entries = await readdir(root, { withFileTypes: true }).catch((error) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    for (const item of entries) {
      if (item.isDirectory() && !item.name.startsWith('.'))
        list.push(await loadReview(join(root, item.name)));
    }
  }
  // Prefer the newest linked run, including any native profiles with the same run ID.
  const rank = (item) =>
    item.meta.project && item.meta.runId ? 0 : item.dir.startsWith('examples/') ? 2 : 1;
  const date = (r) => r.doc.screens[r.doc.graph.nodes[0].screen].variants.light.provenance.captureDate;
  return list.sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? date(b).localeCompare(date(a)) : 0));
}

export function portable({ meta, doc, assets }) {
  const images = {};
  for (const [src, bytes] of assets)
    images[src] = 'data:image/' + src.split('.').pop() + ';base64,' + bytes.toString('base64');
  return { ...meta, doc: { branches: [], ...doc }, images };
}
