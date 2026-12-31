// The live events of one app for this page. See events.js.
window.appPathHotListen = (app, hear) => {
  // Chrome on Android has no shared workers.
  if (!window.SharedWorker) {
    const stream = new EventSource('/lab/hot/events?app=' + app);
    stream.onmessage = ({ data }) => hear(JSON.parse(data));
    return;
  }
  const { port } = new SharedWorker('/lab/hot/events.js', 'apppath-hot');
  port.onmessage = ({ data }) => hear(JSON.parse(data));
  port.postMessage({ app });
  addEventListener('pagehide', () => port.postMessage({ leave: true }));
  // The browser can show the same page again when you go back.
  addEventListener('pageshow', ({ persisted }) => persisted && port.postMessage({ app }));
};
