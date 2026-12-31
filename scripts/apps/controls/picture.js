// Still pictures of parts of the page, for what is on its way out. They keep the
// place of what was scrolled and the pixels of canvases, and nothing can use them.
export function picture(source) {
  if (!source) return null;
  const node = source.cloneNode(true);
  const all = (root) => [root, ...root.querySelectorAll('*')];
  const from = all(source);
  const to = all(node);
  const scrolled = [];
  from.forEach((old, i) => {
    const copy = to[i];
    for (const name of ['id', 'data-testid', 'data-enter', 'data-entering', 'autofocus'])
      copy.removeAttribute(name);
    if (old.scrollTop || old.scrollLeft) scrolled.push([copy, old.scrollLeft, old.scrollTop]);
    if (old.localName === 'canvas' && old.width && old.height)
      try {
        copy.getContext('2d').drawImage(old, 0, 0);
      } catch {}
  });
  return {
    node,
    // An element has a scroll position only once it is in the page.
    scroll: () => scrolled.forEach(([copy, left, top]) => copy.scrollTo({ left, top, behavior: 'instant' })),
  };
}

// iOS leaves the Back button in its place while the pages move below it. It comes
// and goes through a blur, unless both pages have one: then it just stays.
// Returns what puts the real buttons back.
export function holdBack(page, front, under, { arriving, leaving } = {}) {
  if (document.documentElement.dataset.back === 'move') return;
  const button = front.querySelector('[data-bar-item=back]');
  if (!button?.animate) return;
  const other = under?.querySelector('[data-bar-item=back]');
  const bounds = button.getBoundingClientRect();
  const moved = front.getBoundingClientRect().left;
  const area = page.getBoundingClientRect();
  const { node } = picture(button);
  node.classList.add('pg-back-still');
  node.setAttribute('aria-hidden', 'true');
  node.tabIndex = -1;
  Object.assign(node.style, { left: bounds.left - moved + 'px', top: bounds.top - area.top + 'px' });
  page.append(node);
  for (const real of [button, other]) if (real) real.style.opacity = 0;
  const away = { opacity: 0, filter: 'blur(7px)' };
  const here = { opacity: 1, filter: 'blur(0px)' };
  if (arriving && !other) node.animate([away, away, here], { duration: 230, easing: 'ease-out' });
  if (leaving && !other)
    node.animate([here, here, away], { duration: leaving, easing: 'ease-in', fill: 'forwards' });
  return () => {
    node.remove();
    for (const real of [button, other]) real?.style.removeProperty('opacity');
  };
}
