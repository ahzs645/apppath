// Adapter for the verified v0.0.1 local release. Keep all release-specific
// selectors here. Use its normal Start, APK picker and device controls.
// No APK contents, shell commands or credentials cross a message channel.
const headers = { 'X-AppPath': 'apk' };

export async function configuration() {
  const response = await fetch('/wasmdroid/config', { headers, cache: 'no-store' });
  if (!response.ok) throw Error('WasmDroid is not available on this server.');
  return response.json();
}

export async function localApk({ name, size, version }, signal) {
  const response = await fetch('/wasmdroid/app.apk', {
    headers: version ? { ...headers, 'X-AppPath-Version': version } : headers,
    signal,
    cache: 'no-store',
  });
  if (response.status === 409 && version) throw Error('A newer APK is building. Waiting for the next build.');
  if (!response.ok) throw Error('Could not read the configured APK. Choose a file instead.');
  const blob = await response.blob();
  if (blob.size !== size) throw Error('The configured APK changed. Choose the file again.');
  return new File([blob], name, { type: 'application/vnd.android.package-archive' });
}

// Show just the guest. Keep WasmDroid's original framebuffer, touch handling,
// keyboard, accessibility and installer. The host supplies the surrounding UI.
const frameStyle = `
  #android-column, .android-notes {display:none!important}
  html, body, #root, #android, #left, .android-frame, .android-screen, #fb {
    width:100%!important;height:100%!important;
    min-height:0!important;max-height:none!important;
    min-width:0!important;max-width:none!important;
    margin:0!important;padding:0!important;border:0!important;border-radius:0!important;
    box-shadow:none!important;display:block!important;overflow:hidden!important
  }
`;

// The release records each attempt in android.apk before returning from
// the picker. Inspect that exact record, even when reinstalling the same file.
function progress(run, report) {
  if (run.result === 'opened') return 'App opened';
  if (run.result === 'no-icon') return 'Installed · No launcher';
  if (run.result === 'running') {
    report(run.installed ? 'Opening app…' : run.sent ? 'Installing APK…' : 'Sending APK…');
    return;
  }
  const detail = (run.message || 'Android could not install this APK.').replace(
    / See "Will my app work\?"$/,
    '',
  );
  if (/EROFS|read.only file system|quotaexceeded/i.test(detail))
    throw Error(
      'Android cannot write to storage. Stop it and try a regular browser window with more free space.',
    );
  if (run.installed) throw Error('The APK installed but did not open. Try launching it from All apps.');
  if (run.result === 'refused' && /manifest|zip|bundle|\.apks|\.xapk/i.test(detail))
    throw Error('Android refused this file. Choose a complete, signed APK with an Android manifest.');
  throw Error(detail.slice(0, 250));
}

export function bootPhone(holder, report, onDrop, theme) {
  const frame = document.createElement('iframe');
  frame.title = 'WasmDroid · Android 17';
  frame.allow = "cross-origin-isolated; camera 'none'; microphone 'none'; geolocation 'none'";
  const url = new URL('/wasmdroid', location.href);
  url.searchParams.set('cpus', '4');
  // Set the theme once. Following later browser theme changes would ask
  // Android to recreate activities while someone compares two previews.
  const dark = theme === 'browser' ? matchMedia('(prefers-color-scheme: dark)').matches : theme === 'dark';
  url.searchParams.set('dark', dark ? '1' : '0');
  // The snapshot includes a network adapter. This server has no relay.
  url.searchParams.set('wisp', 'ws://' + location.host + '/offline');
  frame.src = url.href;
  holder.replaceChildren(frame);

  const find = (selector) => frame.contentDocument?.querySelector(selector);
  const android = () => frame.contentWindow?.android;
  async function waitFor(check, timeout) {
    const end = Date.now() + 5 * 60_000;
    while (frame.isConnected) {
      const stage = android()?.state.stage || '';
      if (/a phone or tablet/i.test(stage)) throw Error('Use desktop Chromium with a mouse or trackpad.');
      if (/another tab|other tab/i.test(stage)) throw Error('Stop Android in the other tab first.');
      if (/^(exited|not started|failed):/.test(stage)) throw Error(stage.slice(0, 200));
      const answer = check();
      if (answer) return answer;
      if (Date.now() > end) throw Error(timeout);
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new DOMException('Phone stopped', 'AbortError');
  }
  let started = false;
  let ownsDisk = false;
  const ready = waitFor(() => {
    const circle = find('.android-circle');
    const kind = circle?.dataset.kind;
    if (kind === 'running' && android()?.apk && find('#fb') && find('#apkfile')) {
      ownsDisk = true;
      const doc = frame.contentDocument;
      const style = doc.createElement('style');
      style.textContent = frameStyle;
      doc.head.append(style);
      // A drop on the screen follows the same checks as the host picker.
      for (const type of ['dragover', 'drop']) {
        doc.addEventListener(
          type,
          (event) => {
            if (!event.dataTransfer.types.includes('Files')) return;
            event.stopPropagation();
            event.preventDefault();
            if (type === 'drop') onDrop(event);
          },
          true,
        );
      }
      return true;
    }
    if (kind === 'ready' && !started && find('#start:enabled')) {
      started = true;
      report('Starting Android…');
      find('#start').click();
    }
    if (!started && kind !== 'ready') {
      const note = circle?.querySelector('[role=status]')?.textContent;
      if (note) report(note);
    }
    if (['error', 'failed', 'unsupported'].includes(kind) || find('#android-boot-msg a'))
      throw Error(circle?.textContent.trim().slice(0, 220) || 'Android could not start in this browser.');
    const doc = frame.contentDocument;
    if (doc?.readyState === 'complete' && doc.URL !== 'about:blank' && !android())
      throw Error('Could not load WasmDroid. Check that the local server is still running.');
  }, 'Android did not finish starting. Check browser memory and WebGL 2, then try again.');

  function install(file, { update }) {
    const view = frame.contentWindow;
    const input = find('#apkfile');
    const attempts = android().apk;
    const next = attempts.length;
    const transfer = new view.DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    // Leave the running activity before replacing its package. Android can
    // otherwise deliver the launch intent to a stale, blank window. Home
    // also lets the app save its state. A failed build never gets this far.
    if (update) find('#row-home').click();
    input.dispatchEvent(new view.Event('change', { bubbles: true }));
    return waitFor(() => {
      const run = attempts[next];
      if (run) return progress(run, report);
    }, 'The APK took too long to open. Check the phone or stop Android and try again.');
  }
  const focus = () => find('#fb')?.focus({ preventScroll: true });
  return {
    ready,
    install,
    focus,
    press(key) {
      find('#row-' + key)?.click();
      focus();
    },
    stop() {
      frame.remove();
      // This release re-seeds the disk on each boot. Reclaim its scratch data
      // now as well, without touching another tab or the cached system image.
      if (ownsDisk)
        navigator.locks
          .request('kwdisk:android', { ifAvailable: true }, (lock) => {
            if (lock) indexedDB.deleteDatabase('kwdisk:android-gpu1');
          })
          .catch(() => {});
    },
  };
}
