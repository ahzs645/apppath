// Create a private local build, independent of the site's UIKitWeb preview.
// The generated page contains GPL-3.0 code. Keep it outside public outputs.
const fs = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const { build } = require('esbuild');
const root = process.argv[2];
const target = process.argv[3] || 'dist/TCGer-local.html';
const swift = process.env.SWIFTANYWHERE_SOURCE || '.runtimes/exploration/SwiftAnywhere';
const read = (p) => fs.readFileSync(p, 'utf8');
const result = JSON.parse(read(path.join(root, 'result.json')));
if (!result.ok || !['fast', 'full'].includes(result.bundle) || result.focus || result.name !== 'TCGer') {
  throw Error('Expected a successful full build from the local TCGer test');
}
if (path.resolve(target).startsWith(path.resolve('dist/pages') + path.sep))
  throw Error('Use a private build directory');
const config = JSON.parse(
  read(path.join(root, 'index.html')).split('window.__scConfig = ')[1].split(';</script>')[0],
);
if (!config.visual) throw Error('Use the offline visual preview');
const files = {};
function include(file, mime, data = fs.readFileSync(path.join(root, file))) {
  files[file] = [mime, Buffer.from(data).toString('base64')];
}
// This mode needs only the app icon, in-app imagery and local guides.
// Exclude scanner models, pack opening assets, video and audio.
const mime = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
for (const img of Object.values(config.assets.images)) {
  const type = mime[path.extname(img.src)];
  if (!type || !img.src.startsWith('assets/images/') || img.src.includes('..'))
    throw Error('Unexpected image asset');
  include(img.src, type);
}
if (fs.existsSync(path.join(root, 'assets/appicon.png'))) include('assets/appicon.png', 'image/png');
config.assets.bundle = Object.fromEntries(
  Object.entries(config.assets.bundle).filter(([key]) =>
    ['Info.plist', 'PrivacyInfo.xcprivacy', 'system-guides.json'].includes(key),
  ),
);
for (const file of Object.values(config.assets.bundle)) include(file, 'application/octet-stream');
const fonts = fs.readdirSync(path.join(root, 'host/fonts')).filter((f) => f.endsWith('.woff2'));
const reference = 'dist/new/reference';
const referenceFiles = ['graded.woff2', 'boot.woff2'];
const useReference = process.env.APPPATH_PRIVATE_REFERENCE === '1';
const storeRelease = process.env.APPPATH_TCGER_STORE === '1';
if (storeRelease) config.appPathStore = true;
if (useReference) {
  for (const file of referenceFiles) {
    const bytes = require('./private-files.cjs').reference(reference,file);
    if (bytes.toString('ascii', 0, 4) !== 'wOF2') throw Error('Expected a WOFF2 font in ' + file);
    include('host/fonts/' + file, 'font/woff2', bytes);
  }
  include('tab-art.js', 'text/javascript', read(path.join(__dirname, 'tab-art.js')));
  const {canvas,examples}=require('./walk/launches.cjs').launches();
  if(process.env.APPPATH_SWIFT_EXAMPLES==='1')config.appPathExamples=examples[storeRelease?'release':'project'];
  const routes=canvas[storeRelease?'release':'project'];
  if(Object.keys(routes).length){
    config.previewRoutes=routes;
    const launcher=require('esbuild').buildSync({entryPoints:[path.join(__dirname,'walk/launch-swift.js')],
      bundle:true,write:false,format:'esm',platform:'browser'});
    include('launch-swift.js','text/javascript',launcher.outputFiles[0].contents);
  }
  if(storeRelease)include('navigation.js','text/javascript',read(path.join(__dirname,'store-ios/navigation.js')));
  config.appPathReference = true;
}
for (const font of fonts) include('host/fonts/' + font, 'font/woff2');
const pack = JSON.parse(read(path.join(root, 'host/symbols/default.json')));
const extra = JSON.parse(read(process.env.SYMBOL_PATH || 'dist/new/free-icons.json'));
for (const [name, value] of Object.entries(extra)) pack.symbols[name] ??= value;
Object.assign(pack.symbols, JSON.parse(read(path.join(root, 'host/symbols/app.json'))).symbols);
if(storeRelease)require('./store-ios/symbols.cjs')(pack);
include('sc/symbols.pack.json', 'application/json', JSON.stringify(pack));
config.inline = {
  fonts: useReference ? [...fonts, ...referenceFiles] : fonts,
  symbolPack: 'sc/symbols.pack.json',
};
config.wasm = 'sc/app.wasm.gz';
config.imagePlaceholders = false;
config.scheme = 'light';
const wasm = fs.readFileSync(path.join(root, 'app.wasm'));
if (wasm.length !== result.wasmBytes) throw Error('Build changed. Wait for linking to finish.');
include(config.wasm, 'application/gzip', gzipSync(wasm, { level: 6 }));
// SwiftAnywhere supplies an interchangeable font registry. Set its text
// entry inside this private bundle only. The shared compiler cache and all
// ordinary builds keep their original free font set. Both the Swift layout
// pass and the canvas painter read the same metrics from this registry.
let appliedReference = false;
const referenceHost = {
  name: 'local-reference-host',
  setup(b) {
    // On accelerated devices the host can use its glass shader. If the
    // browser would have to emulate WebGL in software, let the host use
    // its CPU filter instead of blocking startup to compile the shader.
    b.onLoad({filter:/[\\/]host[\\/]glass-gl\.js$/},({path:file})=>{
      const source=read(file);
      const create="c.getContext('webgl2', {";
      const start='return new GlassGL(c, gl);';
      if(!source.includes(create)||!source.includes(start))throw Error('Check SwiftAnywhere glass context');
      return {loader:'js',contents:source.replace(create,create+' failIfMajorPerformanceCaveat: true,')
        .replace(start,()=>'const info=gl.getExtension("WEBGL_debug_renderer_info");\n'+
          'if(info && /swiftshader|llvmpipe|software rasterizer|softpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))){\n'+
          '  gl.getExtension("WEBGL_lose_context")?.loseContext(); return null;\n}\n'+start)};
    });
    b.onLoad({filter:/[\\/]host[\\/]glass\.js$/},({path:file})=>{
      const source=read(file);
      const start='if (renderer.glassGL && !op.g?.brev && ops && opBounds) {';
      if(!source.includes(start))throw Error('Check SwiftAnywhere glass renderer');
      return {loader:'js',contents:source.replace(start,
        'if(gestureGlass(renderer,ctx,op,root,background,makePaint,m))return true;\n  '+start)
        +'\n'+read(path.join(__dirname,'gesture-glass.js'))};
    });
    // Restrict the source of a shadow to its enclosing clip. Preserve the
    // full compositor for other blend modes and general display lists.
    b.onLoad({filter:/[\\/]host[\\/]renderer\.js$/},({path:file})=>{
      const source=read(file);
      const check='cover = reach === null ? null : false;';
      const blit='else if (L.cover) { const [x, y, w, h] = L.cover;';
      if(![check,blit,'L.cover = cover;'].every(k=>source.includes(k)))throw Error('Check SwiftAnywhere shadow layers');
      return {loader:'js', contents:source
        .replace(check,'cover = reach === null ? null : ctx.globalCompositeOperation === "source-over" ? clippedSource(ops,i,m,this.canvas.width,this.canvas.height) : false;')
        .replace('L.cover = cover;', 'L.cover = cover; L.shadowSource = !!(cover && parentShadow);')
        .replace(blit,'else if (L.shadowSource) { ctx.drawImage(L.canvas, ...L.cover, ...L.cover); }\n          '+blit)
        +'\n'+read(path.join(__dirname,'clip-shadow.js')).replace('export function','function')};
    });
    // The release images predate the host's iOS 27 device preset. Its
    // solid battery and cellular bars differ from the iOS 26 Simulator.
    if(storeRelease)b.onLoad({filter:/[\\/]host[\\/]device\.js$/},({path:file})=>{
      const source=read(file);
      const start='const right = d.width - 32.0;';
      const end='drawBatteryIOS27(ctx, bx, 25.33, fg, opts);';
      if(!source.includes(start)||!source.includes(end))throw Error('Check simulator status bar');
      return {loader:'js',contents:source.replace(start,`
        if(d.width===440){
          ctx.save();
          ctx.globalAlpha*=.2;
          for(let i=0;i<4;i++){
            ctx.beginPath();
            ctx.arc(d.width-126+i*6.05,37.25,2,0,2*Math.PI);
            ctx.fill();
          }
          ctx.restore();
          drawWifiGlyph(ctx,d.width-98,25,19.33,14,opts);
          ctx.save();
          ctx.translate(d.width-71.5,25.25);
          ctx.scale(1.13,1.08);
          drawBattery(ctx,0,0,fg,{battery:1});
          ctx.restore();
        }else{
      `+start).replace(end,end+'}').replace("d.island.y, d.island.w", "(d.width===440?14:d.island.y), d.island.w")};
    });
    b.onLoad({ filter: /[\\/]host[\\/]host\.js$/ }, ({ path: file }) => {
      // The SE's CSS makes room for the earpiece and home button using 110
      // points on each end. Using its 14-point side bezel here instead lets
      // the phone overlap the toolbar and the bottom of a narrow viewport.
      const source = read(file);
      const height = 'availH / (d.height + bezel * 2)';
      const frame = 'Object.assign(this.phone.style,';
      const commit = 'this.frameTimes.shift();\n    this.redraw();';
      if (!source.includes(height) || !source.includes(frame) || !source.includes(commit))
        throw Error('Check SwiftAnywhere host.js frame sizing');
      // CSS custom properties require setProperty. Object.assign puts --z
      // on the JS object but leaves the CSS bezel at its unscaled size.
      return {
        contents: source
          .replace(commit,'this.frameTimes.shift();\n    if(this.renderer.movingGlass && !this.keyboard?.visible && !this.inputs.els.size) this.requestRedraw(); else this.redraw();')
          .replace(height, 'availH / (d.height + (opt.frame && d.homeButton ? 220 : bezel * 2))')
          .replace(frame, "this.phone.style.setProperty('--z',String(z)); " + frame),
        loader: 'js',
      };
    });
    b.onLoad({filter:/[\\/]host[\\/]fonts\.js$/},({path:file})=>{
      const original=read(file);
      const face='new FontFace(family, `url(${JSON.stringify(url)})`, ';
      let output=original;
      for(const desc of ['desc',"{ style, weight, display: 'block' }"]){
        const expr=face+desc+').load()';
        if(output.split(expr).length!==2)throw Error('Check the SwiftAnywhere font loader');
        output=output.replace(expr,'appPathFont(family,url,'+desc+')');
      }
      return {loader:'js',contents:read(path.join(__dirname,'mono.js'))+'\n'+output};
    });
    b.onLoad({ filter: /[\\/]host[\\/]fontset\.js$/ }, ({ path: file }) => {
      const source = read(file);
      if (!source.includes("export const KIND = 'free';") || !source.includes('export const TRAK ='))
        throw Error('Check SwiftAnywhere fontset.js before substituting a face');
      // The header metrics and named weight instances come from the two
      // supplied SF Pro faces. Their subsets omit the CoreText trak table.
      // SwiftAnywhere expects tracking in font units, scaled at point size.
      const tracking = [
        [10, 0.12],
        [11, 0.06],
        [12, 0],
        [13, -0.08],
        [14, -0.15],
        [15, -0.23],
        [16, -0.32],
        [17, -0.43],
        [19, -0.49],
        [20, -0.45],
        [22, -0.26],
        [24, 0.07],
        [28, 0.32],
        [34, 0.4],
        [48, 0.3],
        [96, 0],
      ].map(([pt, space]) => [pt, Math.round((2048 * space) / pt)]);
      const metrics = Object.fromEntries(
        Object.entries({
          ascent: 1950,
          descent: 494,
          leading: 0,
          capHeight: 1443,
          xHeight: 1040,
          underlinePos: -310,
          underlineThick: 120,
          strikePos: 620,
          strikeThick: 120,
        }).map(([name, value]) => [name, value / 2048]),
      );
      // These 32 characters are covered by the boot subset only.
      const range =
        'U+2298-229B, U+229E-22A1, U+2393, U+25C9, U+25D0-25D3, U+25E7-25E8, U+25ED-25EE, U+2602, U+262E, U+2680-2685, U+271A, U+2744, U+2766, U+277F, U+2789, U+2793';
      const override = `
FILES.text='graded.woff2';
RANGE.text='1 1000';
METRICS.text=${JSON.stringify(metrics)};
WGHT.text={100:30.9,200:110.7,300:274.3,400:400,500:510,600:590,700:700,800:860,900:1000};
TRAK.text=${JSON.stringify(tracking)};
SCRIPTS.unshift(['AppPath SF Pro Boot','boot.woff2','1 1000',${JSON.stringify(range)}]);`;
      appliedReference = true;
      return {
        contents: source.replace("export const KIND = 'free';", "export const KIND = 'own';") + override,
        loader: 'js',
      };
    });
  },
};

async function writeBundle() {
  for (const file of ['host/host.js', 'sc/boot.mjs']) {
    const js = await build({
      entryPoints: [path.join(root, file)],
      bundle: true,
      format: 'esm',
      target: 'es2022',
      write: false,
      legalComments: 'inline',
      plugins: useReference && file === 'host/host.js' ? [referenceHost] : [],
    });
    include(file, 'text/javascript', js.outputFiles[0].contents);
  }
  if (useReference && !appliedReference) throw Error('SwiftAnywhere did not use the local font registry');
  // Set supported host options without changing the renderer's implementation.
  // Avoid a 3× allocation on a standard-density display. On a Retina
  // screen, match the physical pixel grid up to the phone's own scale.
  include(
    'local.mjs',
    'text/javascript',
    `
export async function createHost(options) {
  const core = await import(globalThis.__scResolveURL("host/host.js"));
  const host = await core.createHost({
    ...options,
    ...(globalThis.__appPathEmbedded ? {chrome:false,frame:false} : {}),
    ...(globalThis.__appPathRelease ? {device:'iphone17promax',time:globalThis.__appPathRelease.time,
      homeIndicator:false,battery:.88,charging:false} : {}),
    backingScale: Math.max(${useReference ? '2' : '1.5'}, globalThis.__appPathScreen.density),
    reduceMotion: globalThis.__appPathScreen.reduceMotion,
    reduceTransparency: globalThis.__appPathScreen.reduceTransparency,
    resolveAsset: globalThis.__scResolveURL
  });
  if (globalThis.__appPathInstall) await globalThis.__appPathInstall(host);
  return host;
}`,
  );
  config.host = 'local.mjs';
  const legalFiles = [
    'LICENSE',
    'THIRD_PARTY.md',
    ...fs.readdirSync(path.join(swift, 'LICENSES')).map((x) => 'LICENSES/' + x),
  ];
  for (const dir of [
    'Sources/Combine',
    'Tools/sc/vendor/JavaScriptKit',
    'Sources/zlib',
    'Sources/SCCompression',
    'Tools/sc/web',
  ]) {
    const dirPath = path.join(swift, dir);
    if (!fs.existsSync(dirPath)) continue;
    for (const local of fs.readdirSync(dirPath, { recursive: true }))
      if (
        /^(?:NOTICE|LICENSE|COPYING)(?:\W.*)?$/i.test(path.basename(local)) &&
        fs.statSync(path.join(dirPath, local)).isFile()
      )
        legalFiles.push(dir + '/' + local);
  }
  const phosphor = process.env.PHOSPHOR_LICENSE || '.runtimes/exploration/work/phosphor/package/LICENSE';
  const notices =
    'Additional glyphs · Phosphor Icons 2.1.1\n' +
    read(phosphor) +
    '\n\n' +
    legalFiles.map((f) => f + '\n' + read(path.join(swift, f))).join('\n\n');
  const blobs=Object.fromEntries(Object.entries(files).map(([key,[,encoded]])=>[key,encoded]));
  const {ids,wrap}=require('./resource-archive.cjs')(blobs,'swift');
  for(const key of Object.keys(ids))files[key][1]=null;
  const template = read(path.join(__dirname, 'tcger.html')).replace('/*__APP__*/', () =>
    JSON.stringify({ config, files, notices, ids }).replaceAll('<', '\\u003c'),
  );
  require('./private-files.cjs').write(target,wrap(template));
  console.log(
    'Built',
    target,
    Math.round(fs.statSync(target).size / 1048576) + ' MiB,',
    Object.keys(files).length,
    'local resources',
  );
}
writeBundle().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
