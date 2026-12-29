// Only the fresh, local TCGer sample is eligible. An actual touch, click,
// scroll or keystroke takes priority over the rest of the boot sequence.
const state = document.documentElement.dataset;
const key = new URL(location.href).searchParams.get('ap-view');
const input = new AbortController();
state.shortcut = 'opening';
for (const kind of ['pointerdown', 'touchstart', 'wheel', 'keydown', 'pagehide']) {
  addEventListener(
    kind,
    (e) => {
      if (e.isTrusted) input.abort();
    },
    { capture: true, passive: true, signal: input.signal },
  );
}
try {
  const opened = allowed.has(key) && (await window.launchUIKit(key, input.signal));
  state.shortcut = opened && !input.signal.aborted ? 'ready' : 'manual';
} catch {
  state.shortcut = 'manual';
} finally {
  input.abort();
  delete window.launchUIKit;
}
