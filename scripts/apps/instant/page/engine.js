// SwiftPeek's engine with its files in memory. It reads Swift source and draws
// the screen itself. Nothing is compiled, so an edit shows at once.
import { ConsoleStdout, Directory, File, OpenFile, PreopenDirectory, WASI } from '@bjorn3/browser_wasi_shim';

const bytes = new TextEncoder();
const text = new TextDecoder();

const packed = 'data:;base64,';
const bytesOf = (content) => {
  if (typeof content !== 'string') return content;
  if (!content.startsWith(packed)) return bytes.encode(content);
  return Uint8Array.from(atob(content.slice(packed.length)), (letter) => letter.charCodeAt(0));
};

export async function createEngine(module, files = {}) {
  const log = [];
  const root = new PreopenDirectory('/', [['project', new Directory(new Map())]]);
  const project = root.dir.contents.get('project');
  const note = ConsoleStdout.lineBuffered((line) => log.push(line));
  const wasi = new WASI([], [], [new OpenFile(new File([])), note, note, root], { debug: false });
  const { exports } = await WebAssembly.instantiate(module, {
    wasi_snapshot_preview1: wasi.wasiImport,
  });
  wasi.initialize({ exports });

  function write(path, content) {
    const parts = path.split('/');
    const name = parts.pop();
    let folder = project;
    for (const part of parts) {
      if (!folder.contents.has(part)) folder.contents.set(part, new Directory(new Map()));
      folder = folder.contents.get(part);
    }
    if (content === null) folder.contents.delete(name);
    else folder.contents.set(name, new File(bytesOf(content)));
  }
  for (const [path, content] of Object.entries(files)) write(path, content);

  function call(name, args = {}) {
    const request = bytes.encode(JSON.stringify({ name, args }));
    const at = exports.reserve(request.length);
    new Uint8Array(exports.memory.buffer, at, request.length).set(request);
    const length = exports.call(at, request.length);
    return JSON.parse(text.decode(new Uint8Array(exports.memory.buffer, exports.answer(), length)));
  }
  // The fonts that a text on the screen needs, and one of them as a file.
  const fonts = ['han', 'korean', 'mono', 'rounded', 'serif', 'system'];
  const put = (file) => {
    const at = exports.reserve(file.length);
    new Uint8Array(exports.memory.buffer, at, file.length).set(file);
    return [at, file.length];
  };
  // `own` says that it is Apple's font and not one that stands in for it. An empty file takes it away.
  function addFont(name, file, own = false) {
    exports.font(fonts.indexOf(name), ...put(file), own ? 1 : 0);
  }
  // The symbols of a pack, see PACKS.md. An empty file brings the built-in ones back.
  const setSymbols = (file) => exports.symbols(...put(file)) === 1;
  return {
    call,
    write,
    addFont,
    setSymbols,
    log,
    // Several files can change together, for example after a git checkout.
    update(changed) {
      for (const [path, content] of Object.entries(changed)) write(path, content);
      return call('reload', { paths: Object.keys(changed).map((path) => '/project/' + path) });
    },
    draw(scale) {
      const width = exports.draw(scale);
      if (!width) return null;
      const length = exports.pixels_len();
      // The memory can move when the engine asks for more, so copy the picture.
      return new ImageData(
        new Uint8ClampedArray(exports.memory.buffer, exports.pixels(), length).slice(),
        width,
        length / 4 / width,
      );
    },
  };
}
