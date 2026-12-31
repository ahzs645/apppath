// Runs in the phone while the hot reload server is on. It fetches each changed
// module, asks the runtime to swap it, and says what happened.
(() => {
  const { app, version } = document.currentScript.dataset;
  let current;
  // Which version the phone shows, for an agent that waits for it.
  const now = (next) => (document.documentElement.dataset.hotVersion = current = Number(next));
  now(version);
  const panel = document.createElement('div');
  panel.setAttribute('role', 'status');
  panel.style.cssText =
    'position:fixed;z-index:2147483600;left:12px;right:12px;bottom:104px;padding:9px 14px;border-radius:14px;font:500 13px/1.4 ui-monospace,Menlo,monospace;white-space:pre-wrap;overflow:auto;max-height:55%;overflow-wrap:anywhere;color:#fff;box-shadow:0 4px 20px #0005;transition:opacity .25s;opacity:0;pointer-events:none';
  let hide;
  function show(text, state = 'done') {
    document.documentElement.dataset.hot = state;
    if (!panel.isConnected) document.documentElement.append(panel);
    panel.textContent = text;
    panel.style.background = state === 'error' ? '#8f1d1df5' : '#14332ff2';
    panel.style.opacity = 1;
    panel.style.pointerEvents = state === 'error' ? 'auto' : 'none';
    clearTimeout(hide);
    if (state === 'done') hide = setTimeout(() => (panel.style.opacity = 0), 1800);
  }
  window.appPathHotSay = show;
  const short = (names) => names.map((name) => name.split('/').at(-1)).join(', ');
  function reload(names) {
    show('Restarting for ' + short(names), 'working');
    // The viewer can take the app back to the same screen.
    if (window.frameElement?.appPathReload) window.frameElement.appPathReload();
    else location.reload();
  }
  let queue = Promise.resolve();
  async function update({ version, ids, names }) {
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/lab/hot/update/' + version + '.js';
      script.onload = resolve;
      script.onerror = () => reject(Error('The update did not arrive'));
      document.head.append(script);
      script.remove();
    });
    now(version);
    let result;
    try {
      result = window.appPathHot.update(ids);
    } catch (error) {
      show(short(names) + '\n' + (error?.stack || error), 'error');
      return;
    }
    document.documentElement.dataset.hotResult = JSON.stringify({ version, ...result });
    if (result.kind === 'reload') return reload(names);
    if (result.kind === 'unused') return show(short(names) + ' is not in use yet');
    show(
      short(names) +
        (result.restarted ? ' · its state started again' : result.kept ? ' · state kept' : ' · updated'),
    );
  }
  // The instant preview reads Swift itself and keeps the screen it is on.
  async function redraw({ version, files, names }) {
    while (document.documentElement.dataset.instant !== 'ready')
      await new Promise((done) => setTimeout(done, 50));
    const { error, ms, used } = window.appPathInstant.update(files);
    now(version);
    document.documentElement.dataset.hotResult = JSON.stringify({ version, error, ms, used });
    if (error) return show(error, 'error');
    show(short(names) + (used ? ' · ' + ms + ' ms' : ' is not on this screen'));
  }
  const events = new EventSource('/lab/hot/events?app=' + app);
  events.onmessage = ({ data }) => {
    const event = JSON.parse(data);
    if (event.type === 'hello') {
      // The computer slept, or a file changed while the page was loading.
      if (event.version !== current) reload(['a newer version']);
      else if (event.working) show(event.working, 'working');
      else if (event.error) show(event.error, 'error');
    } else if (event.type === 'update') {
      queue = queue.then(() => update(event)).catch((error) => show(String(error), 'error'));
    } else if (event.type === 'source') {
      queue = queue.then(() => redraw(event)).catch((error) => show(String(error), 'error'));
    } else if (event.type === 'reload') reload(event.names);
    else if (event.type === 'error') show(event.message, 'error');
    else if (event.type === 'working') show(event.message, 'working');
    else if (event.type === 'done') show(event.message);
  };
})();
