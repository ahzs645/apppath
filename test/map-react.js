import { createRequire } from 'node:module';
export const apps = createRequire(new URL('../scripts/apps/package.json', import.meta.url));

// Exercise the mobile host's real React renderer, batching and effect
// teardown without producing a DOM node, canvas or network request.
export function mapReact(t) {
  const doc = { nodeType: 9, addEventListener() {}, activeElement: null, body: null };
  const win = {
    document: doc,
    HTMLIFrameElement: class {},
    addEventListener() {},
    removeEventListener() {},
  };
  doc.defaultView = win;
  for (const [key, value] of Object.entries({
    window: win,
    document: doc,
    IS_REACT_ACT_ENVIRONMENT: true,
  })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old);
      else delete globalThis[key];
    });
    globalThis[key] = value;
  }
  const { act, createElement } = apps('react');
  const view = apps('react-dom/client').createRoot({
    nodeType: 1,
    nodeName: 'DIV',
    tagName: 'DIV',
    ownerDocument: doc,
    addEventListener() {},
  });

  return { act, createElement, view };
}
