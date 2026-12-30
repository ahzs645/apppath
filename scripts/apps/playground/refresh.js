// React DOM looks for this hook once, as it loads. Import this file first.
import * as Refresh from 'react-refresh/runtime';

Refresh.injectIntoGlobalHook(globalThis);
export { Refresh };

// Remember a component under its name, with the hooks it and its own hooks
// call. The compiler adds a call to this for each one.
export function sign(type, name, hooks, custom) {
  if (!type || (typeof type !== 'function' && typeof type !== 'object')) return;
  // memo and forwardRef wrap the function that calls the hooks.
  let inner = type;
  while (inner && typeof inner === 'object') inner = inner.type ?? inner.render;
  if (typeof inner === 'function') Refresh.setSignature(inner, hooks, false, custom);
  if (!/(?:^|\s)use[A-Z]\w*$/.test(name)) Refresh.register(type, name);
}
