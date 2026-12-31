// In the place of a package's file that only says "Not available on web". A view is an
// empty box with its children, and a function does nothing.
const { requireNativeViewManager } = require('./expo-modules-core.js');

const made = {};
// The file can hold a view or a module, so its value is both.
const both = (name) =>
  new Proxy(requireNativeViewManager(name), {
    get: (own, key) =>
      key in own ||
      typeof key === 'symbol' ||
      !/^[a-z]/.test(key) ||
      /^(?:default|then|type|displayName|get|prop|context)/.test(key)
        ? own[key]
        : async () => null,
  });
module.exports = new Proxy(made, {
  get(_, name) {
    if (name === '__esModule') return true;
    if (typeof name === 'symbol') return undefined;
    return (made[name] ??= /^(?:[A-Z]|default$)/.test(name) ? both(name) : () => null);
  },
});
