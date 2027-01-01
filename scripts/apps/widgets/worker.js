// Draws widgets out of the way of the phone. The engine takes seconds to start and
// tenths of a second for a widget, and nothing on the phone may wait for that.
import { createEngine } from '../instant/page/engine.js';
import { kept, readFiles } from '../instant/page/source.js';
import { findWidgets } from './find.js';
import { adapted, choicesPreview, file, previewOf, source, symbolPreview } from './swift.js';
import { dataOf } from './tcger.js';

async function readSource() {
  const response = await fetch('./source.json');
  if (!response.ok) throw Error('Could not load the list of widgets.');
  const list = await response.json();
  // The hot reload server gives the files on this computer.
  if (list.sources) return list.sources;
  return kept('widgets-' + list.commit, () => readFiles(list, list.commit, list.files)).catch(() => {
    throw Error('Could not read TCGer’s widgets from GitHub. Check the connection and try again.');
  });
}
async function readProgram() {
  const response = await fetch('../instant/engine.wasm.gz');
  if (!response.ok) throw Error('This site has no engine that draws Swift.');
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return WebAssembly.compileStreaming(
    new Response(stream, { headers: { 'Content-Type': 'application/wasm' } }),
  );
}

// Each is read once. One that failed can be asked for again.
const once = (read) => {
  let result;
  return () => (result ||= read().catch((error) => ((result = undefined), Promise.reject(error))));
};
const files = once(readSource);
const widgets = once(async () => findWidgets(await files()));
const engine = once(async () => {
  const [program, sources] = await Promise.all([readProgram(), files()]);
  return createEngine(
    program,
    Object.fromEntries(Object.entries(sources).map(([name, text]) => [name, adapted(text)])),
  );
});

let look;
const fonts = new Set();
async function open(preview, wanted, saved) {
  const it = await engine();
  it.update({ [file]: source(preview, dataOf(saved)) });
  const show = () =>
    it.call('open_preview', { path: '/project/' + file, root: '/project', preview: 'widget' });
  let answer = show();
  // The engine takes these only while a preview is open, and then keeps them.
  const next = JSON.stringify(wanted);
  if (next !== look && !answer.error) {
    it.call('set_environment', wanted);
    look = next;
    answer = show();
  }
  // The fonts that the texts ask for, such as the one for Japanese names.
  const missing = (answer.state.fonts || []).filter((name) => !fonts.has(name));
  for (const name of missing) {
    fonts.add(name);
    const response = await fetch(`../instant/fonts/${name}.ttf.gz`).catch(() => undefined);
    if (!response?.ok) continue;
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    it.addFont(name, new Uint8Array(await new Response(stream).arrayBuffer()));
    answer = show();
  }
  if (answer.error) throw Error(answer.summary);
  return it;
}
function* every(nodes = []) {
  for (const node of nodes) {
    yield node;
    yield* every(node.children);
  }
}
const treeOf = (it) => it.call('get_ui_tree', { include: ['frames', 'nodes'] }).data;
const cut = new OffscreenCanvas(1, 1);
/**
 * The part of the drawn screen in `frame`, in points. The Lock Screen, Control
 * Centre and a clear or tinted home screen have one colour, so a `clear` picture is white
 * and as solid as the engine's was light. The background of a widget, which is the colour
 * at the middle of its upper edge, counts as nothing.
 */
async function picture(it, [x, y, width, height], scale, clear) {
  const whole = it.draw(scale);
  if (!whole) throw Error('Nothing was drawn.');
  const [left, top, wide, tall] = [x, y, width, height].map((n) => Math.round(n * scale));
  Object.assign(cut, { width: wide, height: tall });
  cut.getContext('2d').putImageData(whole, -left, -top, left, top, wide, tall);
  if (clear) {
    const context = cut.getContext('2d');
    const pixels = context.getImageData(0, 0, wide, tall);
    const { data: colour } = pixels;
    const light = (i) => Math.max(colour[i], colour[i + 1], colour[i + 2]);
    const edge = light(4 * (Math.round(4 * scale) * wide + (wide >> 1)));
    const ground = edge < 128 ? edge : 0;
    for (let i = 0; i < colour.length; i += 4) {
      colour[i + 3] = (Math.max(0, light(i) - ground) * 255) / (255 - ground);
      colour[i] = colour[i + 1] = colour[i + 2] = 255;
    }
    context.putImageData(pixels, 0, 0);
  }
  return cut.convertToBlob();
}

const answers = {
  list: () => widgets(),
  /** One widget as a picture, with its link and what VoiceOver would read. */
  async draw({ type, look: wanted, scale, saved, ...rest }) {
    const widget = (await widgets()).find((one) => one.type === type);
    if (!widget?.families?.includes(rest.family)) throw Error('TCGer no longer has this widget.');
    const it = await open(previewOf(widget, rest), wanted, saved);
    const { nodes, elements } = treeOf(it);
    const all = [...every([nodes.root])];
    // One for the Lock Screen has no background of its own, only the frame of its family.
    const box =
      all.find((node) => node.type === 'Widget') || all.find((node) => node.props?.family === rest.family);
    if (!box) throw Error('This widget could not be drawn.');
    const lost = it
      .call('get_diagnostics', { severity: 'warning' })
      .data.diagnostics?.filter(({ code }) => /^(?:view\.unsupported|runtime\.|asset\.missing)/.test(code));
    // Texts that do not fit, for a test. The phone has no use for them.
    const short =
      rest.tell &&
      it
        .call('get_diagnostics', { category: 'hig', severity: 'info' })
        .data.diagnostics?.filter(({ code }) => code.endsWith('text-truncated'));
    const parts = [...every(elements)];
    const link = parts.map(({ id }) => id).find((id) => id?.startsWith('appPathURL '));
    return {
      image: await picture(it, box.frame, scale, rest.clear || rest.family.startsWith('accessory')),
      link: link?.slice('appPathURL '.length),
      text: parts
        .filter(({ role, label, children }) => label && role !== 'image' && !children?.length)
        .map(({ label }) => label)
        .join(', '),
      lost: lost?.map(({ message }) => message),
      ...(short && { short: short.map(({ message }) => message) }),
    };
  },
  async choices({ type, name, look: wanted, saved }) {
    const widget = (await widgets()).find((one) => one.type === type);
    const parameter = widget.parameters.find((one) => one.name === name);
    const it = await open(choicesPreview(parameter), wanted, saved);
    return [...every(treeOf(it).elements)]
      .filter(({ id }) => id?.startsWith('appPathChoice '))
      .map(({ id, label }) => [id.slice('appPathChoice '.length), label]);
  },
  async symbol({ symbol, look: wanted, scale }) {
    const it = await open(symbolPreview(symbol), wanted);
    const box = [...every(treeOf(it).elements)].find(({ id }) => id === 'appPathSymbol');
    return { image: await picture(it, box.frame, scale, true) };
  },
};
// One after another: they share one screen.
let turn = Promise.resolve();
addEventListener('message', ({ data: { id, ask, ...rest } }) => {
  turn = turn.then(async () => {
    try {
      const answer = await answers[ask](rest);
      postMessage({ id, answer });
    } catch (error) {
      console.warn(error);
      postMessage({ id, error: error.message });
    }
  });
});
