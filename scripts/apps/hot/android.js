// Save a source file to rebuild Compose, an APK, or both. Only a trusted
// local checkout selected on the command line can supply a Gradle wrapper.
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { checkout } from '../checkout.js';
import { selectedApk } from '../wasmdroid/serve.js';
import { watchTree } from './tree.js';

// The standard mobile checkout can be sparse, with only Swift and React.
// Never fetch, reset or check out files in a developer's working tree.
export function androidCheckout() {
  const mobile = checkout('tcger');
  return resolve(
    process.env.TCGER_ANDROID ||
      (existsSync(join(mobile, 'mobile-apps/android/app/src/main')) ? mobile : '.sources/tcger-android'),
  );
}

// A fresh mobile-lab checkout can have Swift only. The two bundled examples
// also work in that case. Honor an explicit project, even when it has moved.
export function composeCheckout() {
  const root = androidCheckout();
  return process.env.TCGER_ANDROID || existsSync(join(root, 'mobile-apps/android/app/src/main'))
    ? root
    : 'scripts/apps/compose/samples';
}

// Android Studio and other editors can save several files at once, or
// rename a temporary file. Finish one Gradle task before starting another.
// A superseded build must never replace the working app on the phone.
export function watchAndroid(project, jobs, delay = 350) {
  const source = join(project, 'app/src');
  if (!existsSync(join(source, 'main'))) throw Error('No app/src/main under ' + project);
  let timer,
    running = false,
    closed = false,
    serial = 0;
  const pending = new Set();
  function changed(name) {
    pending.add(name);
    serial++;
    clearTimeout(timer);
    timer = setTimeout(build, delay);
  }
  async function build() {
    if (closed || running || !pending.size) return;
    const turn = serial;
    const names = [...pending];
    pending.clear();
    running = true;
    for (const job of jobs) {
      job.start(names);
      try {
        const result = await job.build();
        if (!closed && turn === serial) job.ready(result, names);
      } catch (error) {
        if (!closed && turn === serial) job.failed(error);
      } finally {
        job.finish?.();
      }
      if (closed || turn !== serial) break;
    }
    running = false;
    if (!closed && pending.size) {
      clearTimeout(timer);
      timer = setTimeout(build, delay);
    }
  }
  const unwatch = watchTree(source, (name) => {
    if (!name || !/^(main|debug)\//.test(name) || /(^|\/)\.|(~|\.tmp|\.swp)$/.test(name)) return;
    changed('app/src/' + name);
  });
  console.log('Android watching', source);
  changed('Android');
  return () => {
    closed = true;
    clearTimeout(timer);
    unwatch();
  };
}

// Fit a useful diagnostic on the phone. Leave paths, stack traces and
// Gradle's troubleshooting tips in the terminal.
export function buildError(output) {
  const lines = output.trim().split('\n');
  const issues = lines
    .filter((line) => /^(e: |.*error: |.*no longer fits TCGer:)/i.test(line))
    .map((line) => line.replace(/^e: file:\/\/.*?\/([^/]+\.(?:kts?|java):\d+)/, '$1'));
  if (issues.length) return issues.slice(0, 5).join('\n').slice(0, 900);
  const reason = lines.find(
    (line) => line.startsWith('> ') && !/^> (Task|Run with|Get more help)/.test(line),
  );
  return reason?.slice(2, 260) || 'Gradle stopped. Check the terminal for details.';
}

function gradle(cwd, executable, args, env = process.env) {
  return new Promise((done, fail) => {
    const child = spawn(executable, ['--max-workers=2', '--console=plain', ...args], {
      cwd,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    for (const stream of [child.stdout, child.stderr])
      stream.on('data', (chunk) => (output = (output + chunk).slice(-24000)));
    child.on('error', (error) =>
      fail(error.code === 'ENOENT' ? Error('Could not find ' + executable) : error),
    );
    child.on('close', (code) => {
      if (code === 0) return done();
      console.error(output);
      fail(Error(buildError(output)));
    });
  });
}

// Skip the size optimizer during development. These files stay out of
// dist/pages. The generated JS imports must match this exact Wasm module.
export async function buildPreview(checkout) {
  const folder = resolve('scripts/apps/android-ui');
  await gradle(folder, process.env.GRADLE || 'gradle', [
    'compileDevelopmentExecutableKotlinWasmJs',
    '-Ptcger=' + checkout,
  ]);
  const out = join(folder, 'build/compileSync/wasmJs/main/developmentExecutable/kotlin');
  const files = {};
  for (const name of await readdir(out)) {
    if (name === 'custom-formatters.js' || (name.startsWith('app.') && name.endsWith('.mjs')))
      files[name] = await readFile(join(out, name));
  }
  if (!files['app.mjs']) throw Error('Gradle did not produce app.mjs.');
  files['app.wasm.gz'] = gzipSync(await readFile(join(out, 'app.wasm')), { level: 1 });
  return files;
}

// One fresh debug build. The viewer follows it only after a person starts
// that build. Manually chosen APKs never opt into later installs.
export function liveApk(project) {
  const wrapper = join(project, 'gradlew');
  const executable = existsSync(wrapper) ? wrapper : process.env.GRADLE || 'gradle';
  const file = join(project, 'app/build/outputs/apk/debug/app-debug.apk');
  const current = { state: 'building', id: randomUUID() };
  let began;
  return {
    current,
    start(names) {
      began = Date.now();
      current.state = 'building';
      console.log('Building APK for', names.map((name) => basename(name)).join(', '));
    },
    async build() {
      const env = { ...process.env };
      if (env.ANDROID_JAVA_HOME) env.JAVA_HOME = env.ANDROID_JAVA_HOME;
      await gradle(
        project,
        executable,
        [':app:assembleDebug', '-Pkotlin.compiler.execution.strategy=in-process'],
        env,
      );
      const apk = await selectedApk(file);
      const hash = createHash('sha256');
      for await (const chunk of createReadStream(file)) hash.update(chunk);
      return { ...apk, version: hash.digest('hex') };
    },
    ready(apk) {
      current.apk = apk;
      current.state = 'ready';
      console.log('APK ready in', Date.now() - began, 'ms');
    },
    failed(error) {
      current.state = 'error';
      console.error('APK did not compile\n' + error.message);
    },
  };
}
