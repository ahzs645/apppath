// Choices about how the phone behaves and what it tells an app. The Device panel, the
// phone's own Settings app, the address and the agent's tools all read this one list,
// so a new behaviour needs a row here and nothing else to be offered everywhere.
//   group   the heading that it is under
//   title   its name on the screen
//   labels  the name of each value
//   unit    what a number counts
//   android whether an Android phone has it too
const packs = {
  group: 'Symbols and letters',
  usual: 'usual',
  labels: {
    usual: 'AppPath’s own',
    material: 'Material',
    lucide: 'Lucide',
    apple: 'Apple’s, from this Mac',
    own: 'From your file',
  },
};
const onOff = { usual: 'on', values: ['on', 'off'], labels: { on: 'On', off: 'Off' } };
export const options = {
  ios: {
    group: 'Look and feel',
    title: 'iOS of the instant preview',
    usual: '27',
    values: ['27', '26', '18'],
    labels: { 27: 'iOS 27', 26: 'iOS 26', 18: 'iOS 18' },
    words:
      'The iOS that the instant Swift preview draws and that `#available` is true for. 26 differs from 27 in a few measures. Other apps stay as they are',
  },
  symbols: {
    ...packs,
    title: 'Symbols',
    values: ['usual', 'material', 'lucide', 'apple', 'own'],
    words:
      'The pack that SF Symbols are drawn with. apple is there after npm run packs -- apple on a Mac, own is a file that was added in this browser',
  },
  fonts: {
    ...packs,
    title: 'Letters',
    values: ['usual', 'material', 'apple', 'own'],
    words: 'The pack that text is written with',
  },
  camera: {
    group: 'Camera and Face ID',
    title: 'Camera sees',
    usual: 'sample',
    values: ['sample', 'photo', 'browser', 'off'],
    labels: {
      sample: 'A drawn scene',
      photo: 'The newest photo',
      browser: 'This computer’s camera',
      off: 'Nothing, not allowed',
    },
    words:
      'What the camera sees: a drawn scene, the newest photo of the phone, or this computer’s own camera. off refuses the app',
  },
  scene: {
    group: 'Camera and Face ID',
    title: 'Drawn scene',
    usual: 'hills',
    values: ['hills', 'dusk', 'night', 'lake', 'snow', 'desert', 'autumn', 'coast'],
    labels: {
      hills: 'Hills',
      dusk: 'Dusk',
      night: 'Night',
      lake: 'Lake',
      snow: 'Snow',
      desert: 'Desert',
      autumn: 'Autumn',
      coast: 'Coast',
    },
    words: 'What the drawn scene of the camera shows',
  },
  face: {
    group: 'Camera and Face ID',
    title: 'Face ID',
    usual: 'yes',
    values: ['yes', 'no', 'off'],
    labels: { yes: 'Knows you', no: 'Does not know you', off: 'Not set up' },
    words: 'Whether Face ID knows you. off is a phone without Face ID set up',
  },
  pick: {
    group: 'Camera and Face ID',
    title: 'Expo photos from',
    usual: 'phone',
    values: ['phone', 'browser'],
    labels: { phone: 'This phone', browser: 'This computer' },
    words:
      'Where the photo picker of an Expo app looks: the photos of the phone, or the files of this computer',
  },
  ask: {
    group: 'Permissions and place',
    title: 'When an app asks',
    usual: 'ask',
    values: ['ask', 'allow', 'refuse'],
    labels: { ask: 'Show the question', allow: 'Always allow', refuse: 'Always refuse' },
    words: 'What happens when an app asks for the camera, photos, notifications or Face ID',
  },
  accuracy: {
    group: 'Permissions and place',
    title: 'Location accuracy',
    usual: 8,
    range: [1, 500],
    unit: 'm',
    words: 'How exact the chosen place is said to be, in metres',
  },
  pace: {
    group: 'Permissions and place',
    title: 'Speed of a moving place',
    usual: 100,
    range: [10, 400],
    unit: '%',
    words: 'How fast walk and drive go, in percent of their usual speed',
  },
  island: {
    group: 'Look and feel',
    title: 'Island and home bar',
    usual: 'auto',
    values: ['auto', 'show', 'hide'],
    labels: { auto: 'Usual', show: 'Show', hide: 'Hide' },
    words: 'The Dynamic Island and the home bar. auto leaves them out of PGMaps, as in its screenshots',
  },
  keys: {
    group: 'Look and feel',
    title: 'Keyboard height',
    usual: 'auto',
    values: ['auto', 'short', 'tall'],
    labels: { auto: 'By width', short: 'Short', tall: 'Tall' },
    words: 'Height of the keyboard. auto is taller on wide iPhones',
  },
  swell: {
    ...onOff,
    group: 'Look and feel',
    title: 'Tab bar grows under a finger',
    words: 'Whether the tab bar and its icon grow while you slide along it',
  },
  tabs: {
    group: 'Look and feel',
    title: 'Selected tab in the dark',
    usual: 'dark',
    values: ['dark', 'light'],
    labels: { dark: 'Darker', light: 'Lighter' },
    words: 'The selected tab in dark mode, against its bar',
  },
  rim: {
    group: 'Look and feel',
    title: 'Edge of the dark tab bar',
    usual: 'faint',
    values: ['faint', 'bright', 'none'],
    labels: { faint: 'Faint', bright: 'Bright', none: 'None' },
    words: 'The line round the tab bar in dark mode',
  },
  back: {
    group: 'Look and feel',
    title: 'Back in a swipe back',
    usual: 'stay',
    values: ['stay', 'move'],
    labels: { stay: 'Stays', move: 'Moves' },
    words: 'The Back button while you swipe back',
  },
  banner: {
    group: 'Look and feel',
    title: 'A notification stays for',
    android: true,
    usual: 6,
    range: [2, 30],
    unit: 's',
    words: 'How long a notification stays on the screen, in seconds',
  },
};
export const optionGroups = [...new Set(Object.values(options).map(({ group }) => group))];
const within = ([least, most], value) =>
  /^\d{1,3}$/.test(value) ? Math.max(least, Math.min(most, Number(value))) : undefined;
/** The value if the option can be that, and what it usually is if not. */
export const optionValue = ({ usual, values, range }, value) =>
  (range ? within(range, value) : values.includes(value) ? value : undefined) ?? usual;
export const sayOption = ({ labels, unit }, value) =>
  labels?.[value] ?? value + (unit === '%' ? '%' : ' ' + unit);
