import { keyboardHeight, onKeyboard } from '../keyboard-height.js';

export default {
  addListener: onKeyboard,
  removeAllListeners() {},
  dismiss: () => document.activeElement?.blur(),
  isVisible: () => keyboardHeight() > 0,
  metrics: () =>
    keyboardHeight()
      ? { screenX: 0, screenY: innerHeight - keyboardHeight(), width: innerWidth, height: keyboardHeight() }
      : undefined,
  scheduleLayoutAnimation() {},
};
