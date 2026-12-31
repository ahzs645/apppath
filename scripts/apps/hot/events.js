// The live events for all phones, in every tab, over a connection that they
// share. A browser opens six at most to one server, and an event stream takes
// one for as long as it is open. With a stream for each phone, the sixth left
// none for anything else, so the next phone never opened.
const pages = new Map();
// The viewers have a stream of their own, so the server knows that one is open.
const streamOf = (app) => (app === 'versions' ? 'versions' : '*');
const streams = new Map();
const onStream = (name) => [...pages.values()].filter(({ app }) => streamOf(app) === name);

// Tells new pages where their app is now, so that one that is behind can load
// again. What arrives until then waits, unless the greeting has it already.
async function greet(app) {
  try {
    const greeting = await (await fetch('/lab/hot/hello?app=' + encodeURIComponent(app))).text();
    const { version } = JSON.parse(greeting);
    for (const page of pages.values()) {
      if (page.app !== app || !page.waiting) continue;
      page.port.postMessage(greeting);
      for (const { data, event } of page.waiting)
        if (!(event.version <= version)) page.port.postMessage(data);
      page.waiting = undefined;
    }
  } catch {
    setTimeout(greet, 1000, app);
  }
}

function connect(name) {
  const stream = new EventSource('/lab/hot/events?app=' + name);
  streams.set(name, stream);
  // Again after the computer slept or the server started once more.
  stream.onopen = () => {
    const open = onStream(name);
    for (const page of open) page.waiting ??= [];
    new Set(open.map(({ app }) => app)).forEach(greet);
  };
  stream.onmessage = ({ data }) => {
    const event = JSON.parse(data);
    for (const { app, port, waiting } of onStream(name)) {
      if (event.app && event.app !== app) continue;
      if (waiting) waiting.push({ data, event });
      else port.postMessage(data);
    }
  };
}

onconnect = ({ ports: [port] }) => {
  port.onmessage = ({ data: { app, leave } }) => {
    if (leave) {
      const name = streamOf(pages.get(port)?.app);
      pages.delete(port);
      if (onStream(name).length) return;
      streams.get(name)?.close();
      streams.delete(name);
      return;
    }
    pages.set(port, { port, app, waiting: [] });
    const stream = streams.get(streamOf(app));
    if (stream?.readyState === EventSource.OPEN) greet(app);
    else if (!stream || stream.readyState === EventSource.CLOSED) connect(streamOf(app));
  };
};
