// Both React Native targets use the same compiled Swift host and the exact
// JavaScript bundle used for the RN Web and OpenPeach comparisons.
const status = document.querySelector('#status');
try {
  const { init } = await import('./uikit/index.js');
  await init();
  if (window.appPathUIKit?.name !== 'UIKitWeb') throw Error('UIKitWeb failed to initialize');
  await import('./uikit.js');
  await import(new URL('bundle.js', window.mobileBase));
  status.remove();
} catch (error) {
  console.error(error);
  status.textContent = 'UIKitWeb could not start. Reload or choose RN Web in AppPath.';
  status.dataset.error = 'true';
}
