import '../start.js';
import Web from 'react-native-web/dist/exports/Platform';

const version = '27.2';
const pick = (choices) => {
  for (const name of ['ios', 'native', 'default']) if (name in choices) return choices[name];
};
export default {
  ...Web,
  OS: 'ios',
  Version: version,
  isPad: false,
  isTV: false,
  isVision: false,
  constants: {
    forceTouchAvailable: false,
    interfaceIdiom: 'phone',
    isTesting: false,
    osVersion: version,
    systemName: 'iOS',
    reactNativeVersion: { major: 0, minor: 88, patch: 0 },
  },
  select: pick,
};
