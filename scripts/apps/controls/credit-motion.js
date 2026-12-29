// RN Web creates the native layout config but doesn't animate deletions.
// The legend makes the same request as MapCreditSession. Only animate if
// React actually removes the credit label from the live information button.
export function withCreditMotion(layout) {
  return {
    ...layout,
    configureNext(config, ...callbacks) {
      if (
        config?.delete?.property === 'opacity' &&
        config.update?.type === 'easeInEaseOut' &&
        config.duration > 0
      ) {
        watchCredit(config.duration);
      }
      return layout.configureNext(config, ...callbacks);
    },
  };
}

function watchCredit(duration) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches) return;
  const glass = document.querySelector('#mobile [aria-label="Map information"] > [data-testid="glass"]');
  if (!glass?.animate || glass.closest('[aria-hidden="true"]')) return;
  const label = [...glass.children].find(
    (child) => child.ariaHidden !== 'true' && child.textContent.startsWith('©'),
  );
  if (!label || !label.offsetWidth) return;
  const width = parseFloat(getComputedStyle(glass).width);
  const observer = new MutationObserver(() => {
    if (label.parentNode) return;
    observer.disconnect();
    clearTimeout(expiry);
    if (!glass.isConnected || reduced.matches) return;
    const icon = parseFloat(getComputedStyle(glass).width);
    if (!(icon > 0 && width > icon)) return;

    // Keep the painted UIKit canvas during the fade. Equal and opposite
    // padding and margin keep the real button and its hit box at icon size.
    const extra = width - icon;
    label.setAttribute('aria-hidden', 'true');
    Object.assign(label.style, {
      position: 'absolute',
      right: icon + 'px',
      width: extra + 'px',
      boxSizing: 'border-box',
      pointerEvents: 'none',
    });
    glass.append(label);
    const timing = { duration, easing: 'ease-in-out' };
    glass.animate(
      {
        paddingLeft: [extra + 'px', '0px'],
        marginLeft: [-extra + 'px', '0px'],
        overflow: ['hidden', 'hidden'],
        pointerEvents: ['none', 'none'],
      },
      timing,
    );
    const fade = label.animate({ opacity: [1, 0] }, { ...timing, fill: 'forwards' });
    fade.onfinish = fade.oncancel = () => label.remove();
  });
  observer.observe(glass, { childList: true });
  // Bound an unrelated request without watching the rest of the app.
  const expiry = setTimeout(() => observer.disconnect(), duration);
}
