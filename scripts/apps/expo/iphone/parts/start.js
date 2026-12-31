// A web page can hold more than the app, such as a picture while it loads that only the
// app's web version takes away. An iPhone app has none of it.
for (const part of [...document.body.children])
  if (
    part.id !== 'root' &&
    !/^(?:SCRIPT|STYLE|LINK|NOSCRIPT)$/.test(part.tagName) &&
    !/\bap-/.test(part.className)
  )
    part.remove();

// React Native has these two and a browser has not.
globalThis.setImmediate ??= (act, ...values) => setTimeout(act, 0, ...values);
globalThis.clearImmediate ??= clearTimeout;

// On an iPhone, 100% of a box without a height of its own is the room that the box has.
// In a browser it is nothing. The rule is weak: every style of the app wins.
const full = ':is([style*="height: 100%"]:not([style*="-height: 100%"]), .r-height-1pi2tsx)';
const style = document.createElement('style');
style.textContent = `/* A view is no taller than its place when a list in it can scroll. A browser's grows. */
:where([class*="css-view"]:has(> [class*="r-overflowY-1rnoaur"], > * > [class*="r-overflowY-1rnoaur"])) { max-height: 100%; }
:where([class*="css-view"]:has(> ${full}):not([class*="r-overflowY-"] *)) { height: 100%; }
/* The clear bar of React Navigation lets taps through, as UINavigationBar does. */
:where(.r-position-u8s1d):has(> .r-pointerEvents-12vffkv:only-child) { pointer-events: none; }
/* A field of an iPhone has no ring round it. */
input:focus, textarea:focus { outline: none; }`;
document.head.append(style);

// react-native-gesture-handler stops the browser's scrolling on every part that has a
// gesture. On an iPhone a list there still scrolls, so the ways that one can move are free.
const scrollers = '[class*="r-overflowY-"], [data-pager]';
let waiting;
function freeScrolling() {
  waiting = undefined;
  const lists = [...document.querySelectorAll(scrollers)].map((list) => ({
    list,
    ways: [
      list.scrollHeight > list.clientHeight + 1 && 'pan-y',
      list.scrollWidth > list.clientWidth + 1 && 'pan-x',
    ].filter(Boolean),
  }));
  for (const part of document.querySelectorAll('[style*="touch-action: none"], [data-freed]')) {
    const ways = new Set();
    for (const { list, ways: own } of lists)
      if (own.length && (part.contains(list) || list.contains(part))) own.forEach((way) => ways.add(way));
    const next = [...ways].sort().join(' ') || 'none';
    if (part.style.touchAction === next) continue;
    part.dataset.freed = '';
    part.style.touchAction = next;
  }
}
new MutationObserver(() => (waiting ??= setTimeout(freeScrolling, 150))).observe(document.body, {
  childList: true,
  subtree: true,
});
