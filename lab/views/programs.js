// Only compiled instructions are reusable. Every phone still creates its
// own Swift instance, linear memory, UIKit state and WASI filesystem.
const programs = new Map([
  ['PGMaps', '../mobile/uikit/AppPathUIKit.wasm.gz'],
  ['TCGer', '../tcger-ios/TCGerIOS.wasm.gz'],
  ['Instant', '../instant/engine.wasm.gz'],
]);

async function compile(url) {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw Error('Module download failed ' + response.status);
  // Some hosts serve the .gz file as a gzip-encoded HTTP response. In that
  // case fetch has already decoded it. GitHub Pages serves the gzip bytes.
  const encoded = /\bgzip\b/i.test(response.headers.get('Content-Encoding') || '');
  const body = encoded ? response.body : response.body.pipeThrough(new DecompressionStream('gzip'));
  const wasm = new Response(body, { headers: { 'Content-Type': 'application/wasm' } });
  if (WebAssembly.compileStreaming) return WebAssembly.compileStreaming(wasm);
  return WebAssembly.compile(await wasm.arrayBuffer());
}

export function galleryPrograms(load = compile) {
  const pending = new Map();
  prepare.forget = (app) => pending.delete(app);
  return prepare;
  function prepare(frame, app) {
    const path = programs.get(app);
    if (!path || typeof structuredClone !== 'function' || typeof WebAssembly !== 'object') return;
    if (!pending.has(app)) {
      // Starting a second view while the first is still opening shares the
      // in-flight download. Do not hold on to a failure after a network drop.
      const program = load(new URL(path, import.meta.url)).catch(() => {
        pending.delete(app);
        return undefined;
      });
      pending.set(app, program);
    }
    frame.appPathSwift = { app, program: pending.get(app) };
  }
}

// TCGer has three programs: its compiled Swift app, the engine that reads its
// source, and its React Native app on the shared UIKit.
export const programOf = ({ id, app }) =>
  id.startsWith('instant-') ? 'Instant' : id === 'tcger-native' ? 'PGMaps' : app;
