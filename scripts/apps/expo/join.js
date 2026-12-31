// The first thing on the page of an Expo app inside AppPath's phone.
(() => {
  const phone = window.AppPathDevice;
  if (!phone) return;
  try {
    // The settings that the phone around this page has.
    phone.settings.set(parent.AppPathDevice.settings.get());
  } catch {
    // Opened on its own.
  }
  const style = document.createElement('style');
  style.textContent = `:root {
  --safe-area-inset-top: var(--ap-top, 0px);
  --safe-area-inset-right: var(--ap-right, 0px);
  --safe-area-inset-bottom: var(--ap-bottom, 0px);
  --safe-area-inset-left: var(--ap-side, 0px);
}`;
  document.head.append(style);
  phone.system.fileFields();
  phone.initialize('expo', {});
  // In a native app the keyboard also comes when the app itself chooses a field, such
  // as the first one of a sign-in page. A browser leaves it out.
  addEventListener('focusin', ({ target }) => window.appPathKeyboard?.show(target));
  // react-native-safe-area-context reads the safe area from a box of its own, whose
  // padding the browser fills in. It looks again when that changes.
  const sides = ['Top', 'Right', 'Bottom', 'Left'];
  new MutationObserver((changes) => {
    for (const { addedNodes } of changes)
      for (const { style: box } of addedNodes)
        if (box?.paddingTop.startsWith('env('))
          for (const side of sides) box['padding' + side] = `var(--safe-area-inset-${side.toLowerCase()})`;
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
