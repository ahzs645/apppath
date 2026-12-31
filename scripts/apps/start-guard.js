// The first script of a phone page, written into the page itself: it still runs
// when a file does not arrive. Without it, one lost file leaves the phone at
// "Starting" for good, because the script that would say so is the lost one.
(() => {
  const status = document.getElementById('status');
  // Long enough for a slow line. Every file that arrives starts it again.
  const quiet = 15000;
  let timer;
  const say = (text) => {
    const words = document.createElement('span');
    words.textContent = text;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Try again';
    button.onclick = () => location.reload();
    status.replaceChildren(words, ' ', button);
  };
  const fail = () => {
    clearTimeout(timer);
    if (!status.isConnected || status.dataset.error) return;
    say('The phone could not start.');
    // The viewer reads this and offers its own Reload.
    status.dataset.error = 'true';
  };
  const wait = () => {
    clearTimeout(timer);
    if (!status.isConnected || status.dataset.error) return;
    // It may still arrive, so this is not an error yet.
    timer = setTimeout(() => status.isConnected && say('This takes longer than usual.'), quiet);
  };
  addEventListener(
    'error',
    ({ target }) => {
      if (target instanceof HTMLScriptElement) return fail();
      if (!(target instanceof HTMLLinkElement) || target.rel !== 'stylesheet') return;
      // A style can come late without harm, so ask for it once more.
      if (target.dataset.again) return fail();
      const again = target.cloneNode();
      again.dataset.again = 'true';
      target.replaceWith(again);
    },
    true,
  );
  new PerformanceObserver(wait).observe({ type: 'resource' });
  wait();
  window.appPathStart = { fail };
})();
