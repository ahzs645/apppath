import { canOfferRideEngine, requestRideAdapter } from './ride-support.js';
export { canOfferRideEngine };

// PGMaps 125fe8ab9d2ff4c1beb94cf38fb18b33f5cfea97 pins SmartImposter
// f1c4c7e87987ba19bfae69e112506def66709875. Verify that release's
// engine-manifest.json before trusting any of its per-file hashes.
const base = 'https://pgmaps.ahmadjalil.com/engines/smartimposter/';
const manifestHash = '8089948d2ab1d70b8ce268846cab2ee00f129929363c54a136ab6a5d3853d5f4';
const manifestBytes = 25470;
const entry = 'pgmaps-engine.js';
const modules = ['live.mjs', 'scene.mjs', 'pipelines.mjs', 'pkg/si_web_harness.js', entry];

async function readText(host, path, { sha256, bytes: length }, signal) {
  const response = await host.fetch(base + path, {
    signal,
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok || Number(response.headers.get('content-length')) > length)
    throw Error('Renderer unavailable');
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== length) throw Error('Renderer release changed');
  const digest = new Uint8Array(await host.crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(digest, (n) => n.toString(16).padStart(2, '0')).join('') !== sha256)
    throw Error('Renderer release changed');
  return new TextDecoder().decode(bytes);
}

// The worker asks for WASM, the forest index and compressed models only
// as needed. Its existing error channel handles a blocked or changed file.
function checkedWorker(source, files) {
  const resources = {};
  for (const [path, info] of Object.entries(files)) {
    if (path.startsWith('assets/') || path.endsWith('.wasm')) resources[base + path] = info;
  }
  const target = 'const response = await fetch(request)';
  if (source.split(target).length !== 2) throw Error('Review SmartImposter file loading');
  return (
    'const fieldHashes = ' +
    JSON.stringify(resources) +
    '\n' +
    source.replaceAll('import.meta.url', JSON.stringify(base + entry + '?embed')).replace(
      target,
      `
  const url = new URL(request.url)
  const file = fieldHashes[url.origin + url.pathname]
  if (!file) throw Error('Unknown graphics file')
  const raw = await fetch(request, {credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000)})
  if (!raw.ok || Number(raw.headers.get('content-length')) > file.bytes) throw Error('Graphics file unavailable')
  const bytes = await raw.arrayBuffer()
  if (bytes.byteLength !== file.bytes) throw Error('Graphics file changed')
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  if (Array.from(digest, n => n.toString(16).padStart(2,'0')).join('') !== file.sha256)
    throw Error('Graphics file changed')
  const response = new Response(bytes,{headers:{'Content-Type':url.pathname.endsWith('.wasm')?'application/wasm':'application/octet-stream'}})`,
    )
  );
}

const fallback = (reason) => ({ engine: null, url: null, label: null, reason });

// The worker runs in the preview's origin. Load all five modules as
// verified local objects so no import can change between check and use.
export async function verifiedRideEntry(plan, lifetime, host = globalThis) {
  if (!plan.engine) return plan;
  if (plan.engine !== 'smartimposter' || plan.url !== base + entry + '?embed' || !canOfferRideEngine(host))
    return fallback('SmartImposter is unavailable in this browser.');
  const urls = new Map();
  const release = () => {
    for (const url of urls.values()) host.URL.revokeObjectURL(url);
    urls.clear();
  };
  const loading = new AbortController();
  let adapter;
  try {
    lifetime.throwIfAborted();
    // Match the worker's wgpu adapter preference only after the rider opts in.
    adapter = await requestRideAdapter(host, { powerPreference: 'high-performance' });
    if (!adapter) return fallback('SmartImposter needs a WebGPU adapter.');
    const signal = host.AbortSignal.any([lifetime, loading.signal, host.AbortSignal.timeout(15000)]);
    signal.throwIfAborted();
    const { files } = JSON.parse(
      await readText(
        host,
        'engine-manifest.json',
        {
          sha256: manifestHash,
          bytes: manifestBytes,
        },
        signal,
      ),
    );
    const [license, ...sources] = await Promise.all(
      ['LICENSE-SMARTIMPOSTER', ...modules].map((path) =>
        readText(host, path === entry ? path + '?embed' : path, files[path], signal),
      ),
    );
    signal.throwIfAborted();
    for (const [i, path] of modules.entries()) {
      let source = sources[i];
      if (path === entry) source = checkedWorker(source, files);
      source = source.replace(/from '\.\/([^']+)'/g, (_, name) => {
        if (!urls.has(name)) throw Error('Review SmartImposter imports');
        return 'from ' + JSON.stringify(urls.get(name));
      });
      const blob = new host.Blob(['/*!\n', license, '\n*/\n', source], { type: 'text/javascript' });
      urls.set(path, host.URL.createObjectURL(blob));
    }
    lifetime.addEventListener('abort', release, { once: true });
    return { ...plan, url: urls.get(entry) };
  } catch {
    loading.abort();
    release();
    if (!adapter) return fallback('SmartImposter could not access a WebGPU adapter.');
    return fallback('SmartImposter could not load its verified graphics files.');
  }
}
