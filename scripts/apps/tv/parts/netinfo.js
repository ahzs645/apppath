// The connection of the TV is the browser's.
const state = () => ({
  type: 'wifi',
  isConnected: navigator.onLine,
  isInternetReachable: navigator.onLine,
  details: { ipAddress: null },
});
const NetInfo = {
  fetch: async () => state(),
  refresh: async () => state(),
  configure() {},
  addEventListener(listener) {
    const tell = () => listener(state());
    tell();
    for (const kind of ['online', 'offline']) addEventListener(kind, tell);
    return () => ['online', 'offline'].forEach((kind) => removeEventListener(kind, tell));
  },
};
export const { fetch, refresh, configure, addEventListener: addListener } = NetInfo;
export default NetInfo;
