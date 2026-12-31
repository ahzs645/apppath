// A full APK is one independent, opt-in Android session. The catalogue,
// shelf, recorder and links still belong to the original preview.
import { bootPhone, configuration, localApk } from './wasmdroid.js';

const $ = (id) => document.getElementById(id);
const browserNeeded = 'Use desktop Chromium with a mouse or trackpad, WebAssembly JSPI and WebGL 2.';

export function createApk({ pause, closeMenu }) {
  const pane = $('apk-window');
  const source = $('compose-window');
  const choice = $('android-runtime');
  const resume = $('apk-resume');
  const input = $('apk-file');
  const intro = $('apk-intro');
  let configured,
    project,
    available = false,
    session,
    loading,
    pendingReload;
  const active = () => !pane.hidden;
  const covered = () => active() || !source.hidden;
  const warn = (message = '') => {
    const error = $('apk-error');
    if (message) {
      if (session?.live) $('apk-footer').before(error);
      else if (!available) $('apk-command').after(error);
      else $('apk-local').querySelector('.apk-hint').after(error);
    }
    error.hidden = !message;
    error.textContent = message;
    for (const item of [pane, resume]) item.toggleAttribute('data-error', !!message);
  };
  function status(text) {
    if ($('apk-state').textContent === text) return;
    $('apk-state').textContent = text;
    resume.querySelector('span').textContent = text.split(' · ')[0];
    resume.title = $('apk-title').textContent + ' · ' + text;
  }
  // Sending a large APK can take minutes. Keep the clock separate from
  // the live region so a screen reader only announces changes of stage.
  let timer;
  function timing(on) {
    clearInterval(timer);
    const clock = $('apk-elapsed');
    clock.textContent = '';
    if (!on) return;
    const start = performance.now();
    timer = setInterval(() => {
      const seconds = Math.floor((performance.now() - start) / 1000);
      clock.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    }, 1000);
  }
  function draw() {
    const live = !!session?.live;
    const busy = !!session?.busy;
    pane.toggleAttribute('data-live', live);
    pane.toggleAttribute('data-busy', busy);
    $('apk-stop').hidden = !session;
    $('apk-another').hidden = !live;
    $('apk-another').disabled = busy;
    $('apk-bar').hidden = !live;
    $('apk-loading').hidden = !busy || live;
    $('apk-local').hidden = !available || !!session;
    $('apk-run').hidden = !configured;
    $('apk-run').disabled = !!project && project.state !== 'ready';
    $('apk-choose').classList.toggle('main', !configured);
    $('apk-licenses').hidden = !available;
    intro.hidden = live;
    resume.hidden = !session || active();
    resume.toggleAttribute('data-busy', busy);
    if (!session) {
      $('apk-title').textContent = 'WasmDroid';
      status('Android 17 · Offline');
    }
  }
  // Only a project explicitly started with Run and watch follows builds.
  // A picked file and a different server on the same port must never
  // replace a running application without another click.
  function applyBuild(config) {
    configured = config.apk;
    project = config.watch;
    if (configured) {
      const text = project ? 'Run and watch' : 'Run ' + configured.name;
      if ($('apk-run').textContent !== text) $('apk-run').textContent = text;
    }
    if (project) {
      const hints = {
        offline: 'Waiting for the local build server…',
        preview: 'Building Android Preview first. The debug APK will follow.',
        building: 'Building the debug APK. You can use Preview while it builds.',
        error: 'The APK build failed. Check the terminal, fix the error and save again.',
      };
      const hint =
        hints[project.state] ||
        'Run and watch reinstalls ' +
          configured.name +
          ' after edits. The app restarts. Choosing a file stops updates.';
      if ($('apk-hint').textContent !== hint) $('apk-hint').textContent = hint;
    }
    if (!session) return draw();
    if (!session.follow || session.busy) return;
    if (session.follow !== project?.id) {
      session.follow = undefined;
      status('Updates stopped · Android 17');
      return warn('The build server changed. Stop Android and choose a build to follow again.');
    }
    if (project.state === 'ready' && configured.version !== session.version) return run();
    if (session.buildState === project.state) return;
    session.buildState = project.state;
    if (project.state === 'offline') {
      status('Build server offline');
      warn('Waiting for the local build server. Android is still running.');
    } else if (project.state === 'error') {
      status('Build failed · Android 17');
      warn('The last app is still running. Check the terminal, fix the error and save again.');
    } else {
      warn();
      const stages = { preview: 'Building Preview…', building: 'Building APK…' };
      status(stages[project.state] || 'Watching edits · Android 17');
    }
  }
  // Poll only the small build record. Leave connections free for the
  // preview's live events and the phone's concurrent disk reads.
  async function checkBuild() {
    if (active() || session?.follow) {
      try {
        applyBuild(await configuration());
      } catch {
        applyBuild({ apk: configured, watch: { ...project, state: 'offline' } });
      }
    }
    if (project) setTimeout(checkBuild, 1500);
  }
  async function setup() {
    let reason = 'In your built AppPath folder, run this command to start the local APK viewer.';
    const local = ['127.0.0.1', 'localhost'].includes(location.hostname) && window.crossOriginIsolated;
    if (local) {
      try {
        const config = await configuration();
        const gl = document.createElement('canvas').getContext('webgl2');
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
        // WasmDroid v0.0.1 refuses non-Android phones and touch-first tablets.
        const touch =
          matchMedia('(pointer: coarse)').matches || /iPhone|iPad|Mobi/i.test(navigator.userAgent);
        const unsupported = touch && !/Android/i.test(navigator.userAgent);
        if (unsupported || !gl || typeof WebAssembly.Suspending !== 'function') {
          reason = browserNeeded;
          for (const id of ['apk-command', 'apk-instructions', 'apk-link']) $(id).hidden = true;
        } else {
          available = true;
          applyBuild(config);
          if (project) setTimeout(checkBuild, 1500);
        }
      } catch {
        // An isolated site without the optional local server still supports Preview.
      }
    }
    $('apk-reason').textContent = reason;
    $('apk-heading').textContent = available
      ? 'Run a full APK'
      : reason === browserNeeded
        ? 'Check your browser'
        : 'Start WasmDroid locally';
    $('apk-setup').hidden = available;
    draw();
  }
  function show(mode) {
    const full = mode === 'apk';
    const quick = mode === 'source';
    if (active() === full && !source.hidden === quick) return;
    pause();
    closeMenu();
    pane.hidden = !full;
    source.hidden = !quick;
    document.body.toggleAttribute('data-compose', quick);
    document.body.toggleAttribute('data-apk', full);
    for (const element of pane.parentElement.children)
      element.inert = covered() && element !== (quick ? source : pane);
    $('apk-preview').setAttribute('aria-pressed', String(!covered()));
    $('compose-open').setAttribute('aria-pressed', String(quick));
    $('apk-open').setAttribute('aria-pressed', String(full));
    draw();
    if (quick) {
      if (!source.src) {
        const local =
          document.documentElement.hasAttribute('data-compose-watch') ||
          new URLSearchParams(location.search).get('source') === '1';
        source.src = './lab/compose/?embedded=1' + (local ? '&watch=1' : '');
      }
      source.focus({ preventScroll: true });
    } else if (full) {
      loading ||= setup();
      $('apk-title').focus({ preventScroll: true });
      if (session?.live) session.phone.focus();
    } else {
      if (!session) warn();
      if (pane.contains(document.activeElement) || document.activeElement === document.body) {
        const action = $('browse').offsetWidth ? $('browse') : choice.hidden ? resume : $('apk-preview');
        action.focus({ preventScroll: true });
      }
      // A catalogue click can also close this pane. Let that click finish
      // selecting a view before deciding whether the old one needs a restart.
      if (pendingReload) {
        queueMicrotask(pendingReload);
        pendingReload = undefined;
      }
    }
  }

  function leave(event) {
    event.preventDefault();
    event.returnValue = true;
  }
  function stop() {
    timing(false);
    session?.abort.abort();
    session?.phone?.stop();
    session = undefined;
    window.removeEventListener('beforeunload', leave);
    window.removeEventListener('pagehide', stop);
    $('apk-heading').textContent = 'Run a full APK';
    warn();
    draw();
  }

  async function run(file) {
    if (!available || session?.busy) return;
    warn();
    const current = (session ||= { abort: new AbortController() });
    const follow = !file && project?.id;
    const build = configured;
    if (follow) current.version = build.version;
    current.busy = true;
    timing(true);
    $('apk-heading').textContent = 'Reading APK…';
    status('Reading APK…');
    draw();
    try {
      file ||= await localApk(build, current.abort.signal);
      if (!/\.apk$/i.test(file.name) || (await file.slice(0, 4).text()) !== 'PK\u0003\u0004')
        throw Error('Choose a single signed Android .apk file.');
      if (session !== current) return;
      current.follow = follow;
      current.buildState = 'ready';
      $('apk-title').textContent = file.name;
      if (!current.phone) {
        const report = (text) => {
          if (session !== current) return;
          status(text);
          if (!current.live && $('apk-heading').textContent !== text) $('apk-heading').textContent = text;
        };
        report('Loading Android…');
        window.addEventListener('beforeunload', leave);
        window.addEventListener('pagehide', stop);
        current.phone = bootPhone($('apk-phone'), report, pane.ondrop, $('apk-theme').value);
        await current.phone.ready;
        if (session !== current) return;
        current.live = true;
        draw();
      }
      status('Sending APK…');
      const result = await current.phone.install(file, { update: !!follow && !!current.installed });
      if (session !== current) return;
      current.installed = true;
      status((follow && result === 'App opened' ? 'Watching edits' : result) + ' · Android 17');
      if (active()) current.phone.focus();
    } catch (error) {
      if (session !== current) return;
      if (!current.live) stop();
      else status('Check APK · Android 17');
      warn(error.message);
    } finally {
      if (current === session) {
        timing(false);
        current.busy = false;
        draw();
      }
    }
  }

  $('apk-open').onclick = () => show('apk');
  $('compose-open').onclick = () => show('source');
  $('apk-preview').onclick = $('apk-return').onclick = () => show('preview');
  window.addEventListener('message', ({ origin, source: sender, data }) => {
    if (source.hidden || origin !== location.origin || sender !== source.contentWindow) return;
    if (data?.compose === 'preview' || data?.compose === 'apk') show(data.compose);
  });
  // Comparing with a Swift preview should not replace that preview either.
  resume.onclick = () => show('apk');
  $('apk-run').onclick = () => run();
  $('apk-choose').onclick = $('apk-another').onclick = () => input.click();
  input.onchange = () => {
    const file = input.files[0];
    input.value = '';
    if (file) run(file);
  };
  pane.ondragover = (event) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    const accept = available && !session?.busy;
    event.dataTransfer.dropEffect = accept ? 'copy' : 'none';
    $('apk-space').toggleAttribute('data-drop', accept);
  };
  pane.ondragleave = (event) => {
    if (!pane.contains(event.relatedTarget)) $('apk-space').removeAttribute('data-drop');
  };
  pane.ondrop = (event) => {
    event.preventDefault();
    $('apk-space').removeAttribute('data-drop');
    if (!available || session?.busy) return;
    if (event.dataTransfer.files.length !== 1) return warn('Drop one APK at a time.');
    run(event.dataTransfer.files[0]);
  };
  $('apk-bar').onclick = ({ target }) => {
    const key = target.closest('button')?.dataset.key;
    if (key) session?.phone?.press(key);
  };
  $('apk-copy').onclick = async () => {
    const code = $('apk-command').querySelector('code');
    warn();
    try {
      await navigator.clipboard.writeText(code.textContent);
      $('apk-copy').textContent = 'Copied';
    } catch {
      if (!active()) return;
      window.getSelection()?.selectAllChildren(code);
      warn('Copy the selected command with your keyboard or browser menu.');
    }
  };
  const confirm = $('apk-confirm');
  $('apk-stop').onclick = () => {
    confirm.returnValue = '';
    confirm.showModal();
  };
  confirm.onclose = () => {
    if (confirm.returnValue !== 'stop') return;
    stop();
    $('apk-choose').focus();
  };
  return {
    get active() {
      return covered();
    },
    preview() {
      show('preview');
    },
    reloadPreview(restart) {
      if (covered()) pendingReload = restart;
      else restart();
    },
    choose(app) {
      choice.hidden = app !== 'Android';
    },
  };
}
