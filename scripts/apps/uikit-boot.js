// Both React Native targets use the same compiled Swift host and the exact
// JavaScript bundle used for the RN Web and OpenPeach comparisons.
const status = document.querySelector('#status');
try {
  const kind=location.pathname.includes('pgmaps-')?'pgmaps':'react';
  const classic=new URLSearchParams(location.search).get('controls')==='classic';
  await AppPathDevice.initialize(classic?'classic':kind,{route:new URLSearchParams(location.search).get('page')});
  const { init } = await import('./uikit/index.js');
  await init(kind === 'pgmaps' ? await AppPathDevice.swiftOptions?.('PGMaps') : undefined);
  if (window.appPathUIKit?.name !== 'UIKitWeb') throw Error('UIKitWeb failed to initialize');
  await import('./uikit.js');
  await import(new URL(window.appPathBundle || 'bundle.js', window.mobileBase));
  if(kind==='pgmaps'&&new URL(location.href).searchParams.has('ap-view')){
    await import('../views/open-panel.js').catch(()=>{
      document.documentElement.dataset.shortcut='manual';
    });
  }
  status.remove();
} catch (error) {
  console.error(error);
  status.textContent = 'UIKitWeb could not start. Reload or choose RN Web in AppPath.';
  status.dataset.error = 'true';
}
