importScripts('./wasm_exec.js');

async function start() {
  const go = new Go();
  const [wasm, ipa] = await Promise.all([fetch('./records.wasm.gz'), fetch('./Records.ipa')]);
  if (!wasm.ok || !ipa.ok) throw Error('WasmAny download failed');
  self.recordsIPA = new Uint8Array(await ipa.arrayBuffer());
  const bytes =
    wasm.headers.get('content-encoding') === 'gzip'
      ? wasm.body
      : wasm.body.pipeThrough(new DecompressionStream('gzip'));
  const { instance } = await WebAssembly.instantiateStreaming(
    new Response(bytes, { headers: { 'Content-Type': 'application/wasm' } }),
    go.importObject,
  );
  await go.run(instance);
  throw Error('The guest stopped');
}
start().catch((error) => postMessage({ error: error.message }));
