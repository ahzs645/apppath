// Every key of the viewer, once. The page answers them, its buttons name them,
// and Settings and the table in VIEWS.md list them.
//   keys    what to press. The first is the one that is shown
//   button  the button that does the same
//   map     only while the map is open
export const keys = [
  { group: 'Views', keys: ['j', 'ArrowRight'], words: 'Next view', button: 'next' },
  { group: 'Views', keys: ['k', 'ArrowLeft'], words: 'Previous view', button: 'prev' },
  { group: 'Views', keys: ['/'], words: 'Search', act: 'search' },
  { group: 'Views', keys: ['l'], words: 'Reload the view', button: 'reload' },
  { group: 'Map', keys: ['m'], words: 'Map or phone', act: 'map' },
  { group: 'Map', keys: ['f', 'Escape'], words: 'Show the whole map', button: 'board-overview', map: true },
  { group: 'Map', keys: ['+', '='], words: 'Zoom in', button: 'board-in', map: true },
  { group: 'Map', keys: ['-'], words: 'Zoom out', button: 'board-out', map: true },
  { group: 'Phone', keys: ['p'], words: 'Take a picture', bar: 'shot' },
  { group: 'Phone', keys: ['n'], words: 'Draw on the screen', bar: 'draw' },
  { group: 'Phone', keys: ['r'], words: 'Record, or stop', bar: 'record' },
  { group: 'Phone', keys: ['t'], words: 'Turn the phone', bar: 'rotate' },
  { group: 'Phone', keys: ['d'], words: 'Dark appearance', bar: 'scheme' },
  { group: 'Phone', keys: ['h'], words: 'First screen of the app', bar: 'home' },
  {
    group: 'Phone',
    keys: ['c'],
    words: 'Your files or the last commit, with `apppath open`',
    act: 'code',
  },
  { group: 'AppPath', keys: ['i'], words: 'Show or hide the panel', button: 'open-details' },
  { group: 'AppPath', keys: ['1–8'], words: 'A tab of the panel', act: 'tab' },
  { group: 'AppPath', keys: [','], words: 'Settings', button: 'open-settings' },
  { group: 'AppPath', keys: ['?'], words: 'These keys', act: 'keys' },
];
const names = { ArrowRight: '→', ArrowLeft: '←', Escape: 'Esc' };
export const nameOf = (key) => names[key] || (/^[a-z]$/.test(key) ? key.toUpperCase() : key);
const buttonOf = ({ button, bar }) =>
  button ? document.getElementById(button) : bar && document.querySelector(`#phone-bar [data-act="${bar}"]`);

export const findKey = (key, map) =>
  /^[1-8]$/.test(key)
    ? keys.find(({ act }) => act === 'tab')
    : keys.find((item) => item.keys.includes(key) && (map || !item.map));

/** Presses the button of a key, or calls the one of `acts` that it names. */
export function pressKey(key, { map, acts }) {
  const item = findKey(key, map);
  if (!item) return false;
  const button = buttonOf(item);
  if (button) button.click();
  else acts[item.act](key);
  return true;
}
/** Each button says its key when you point at it. */
export function nameKeys() {
  for (const item of keys) {
    const button = buttonOf(item);
    if (button?.title) button.title += ` (${nameOf(item.keys[0])})`;
  }
}
/** The table of the guide. A test compares it. */
export const keysTable = () => [
  '| Key | What it does |',
  ...keys.map((item) => `| ${item.keys.map((key) => '`' + nameOf(key) + '`').join(' ')} | ${item.words} |`),
];
