// The edges of the list and of the panel, which you can drag. A double click puts the
// usual width back. The width stays in this browser.
const root = document.documentElement;

export function createSizers({ saved, sized }) {
  const make = ({ name, words, host, usual, least, toRight }) => {
    const edge = document.createElement('div');
    edge.className = 'sizer';
    edge.dataset.side = name;
    edge.tabIndex = 0;
    edge.title = 'Drag to change the width. Double click for the usual one.';
    edge.setAttribute('role', 'separator');
    edge.setAttribute('aria-orientation', 'vertical');
    edge.setAttribute('aria-label', words);
    host.append(edge);
    // The phone keeps at least 45% of the window.
    const most = () => Math.max(least, Math.min(720, innerWidth * (name === 'side' ? 0.4 : 0.45)));
    const now = () => host.getBoundingClientRect().width;
    const set = (width, keep) => {
      const wide = Math.round(Math.max(least, Math.min(most(), width)));
      root.style.setProperty('--' + name + '-width', wide + 'px');
      edge.setAttribute('aria-valuenow', wide);
      if (keep) saved(name + '-width', String(wide));
    };
    const reset = () => {
      root.style.removeProperty('--' + name + '-width');
      edge.setAttribute('aria-valuenow', usual);
      saved(name + '-width', '');
      sized(name);
    };
    edge.setAttribute('aria-valuemin', least);
    edge.setAttribute('aria-valuemax', 720);
    if (Number(saved(name + '-width'))) set(Number(saved(name + '-width')));
    else edge.setAttribute('aria-valuenow', usual);
    let from;
    edge.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      event.preventDefault();
      event.stopPropagation();
      edge.focus({ preventScroll: true });
      edge.setPointerCapture(event.pointerId);
      from = { x: event.clientX, width: now() };
      document.body.dataset.sizing = '';
    });
    edge.addEventListener('pointermove', (event) => {
      if (from) set(from.width + (event.clientX - from.x) * (toRight ? 1 : -1));
    });
    for (const type of ['pointerup', 'pointercancel'])
      edge.addEventListener(type, () => {
        if (!from) return;
        from = undefined;
        delete document.body.dataset.sizing;
        set(now(), true);
        sized(name);
      });
    edge.addEventListener('dblclick', reset);
    edge.addEventListener('keydown', (event) => {
      const by = { ArrowRight: 16, ArrowLeft: -16 }[event.key];
      if (event.key !== 'Home' && !by) return;
      event.preventDefault();
      event.stopPropagation();
      if (!by) return reset();
      set(now() + by * (toRight ? 1 : -1), true);
      sized(name);
    });
  };
  make({
    name: 'side',
    words: 'Width of the list',
    host: document.getElementById('library'),
    usual: 304,
    least: 260,
    toRight: true,
  });
  make({
    name: 'details',
    words: 'Width of the panel',
    host: document.getElementById('details'),
    usual: 340,
    least: 280,
    toRight: false,
  });
}
