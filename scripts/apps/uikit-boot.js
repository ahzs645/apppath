// Both React Native targets use the same compiled Swift host and the exact
// JavaScript bundle used for the RN Web and OpenPeach comparisons.
const status = document.querySelector('#status');
try {
  // The page's own scripts ran before this one. Without one of them the app only looks started.
  if (status.dataset.error) throw Error('A script of this page did not load');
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
  // start-guard.js, written into the page, says so and has the button.
  appPathStart.fail();
}
