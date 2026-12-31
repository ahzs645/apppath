// The list behind a number of ways at a screen. Pointing at a name draws its line on
// the map, and pressing it goes there.
export function createWays({ titleOf, trace, go }) {
  const list = document.createElement('div');
  list.id = 'ways';
  list.popover = 'auto';
  document.body.append(list);
  const rows = () => [...list.querySelectorAll('button')];
  const pointedAt = ({ target }) => target.closest?.('button')?.link;
  list.addEventListener('pointerover', (event) => trace(pointedAt(event)));
  list.addEventListener('focusin', (event) => trace(pointedAt(event)));
  list.addEventListener('pointerleave', () => trace(undefined));
  list.addEventListener('toggle', ({ newState }) => {
    if (newState === 'closed') trace(undefined);
  });
  list.onclick = (event) => {
    const link = pointedAt(event);
    if (!link) return;
    const { side } = list.dataset;
    list.hidePopover();
    go(link, side);
  };
  list.onkeydown = (event) => {
    const all = rows();
    const at = all.indexOf(document.activeElement);
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    all[(next + all.length) % all.length].focus();
  };
  return {
    get open() {
      return list.matches(':popover-open');
    },
    show(button) {
      const { links, dataset } = button;
      const title = document.createElement('h2');
      title.textContent = button.title;
      list.dataset.side = dataset.side;
      list.replaceChildren(
        title,
        ...links
          .map((link) => [titleOf(dataset.side === 'in' ? link.from : link.to), link])
          .filter(([name]) => name)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([name, link]) => {
            const row = document.createElement('button');
            row.type = 'button';
            row.link = link;
            const how = document.createElement('small');
            how.textContent = link.label;
            row.append(name, how);
            return row;
          }),
      );
      const place = button.parentElement.getBoundingClientRect();
      list.showPopover();
      const { offsetWidth: width, offsetHeight: height } = list;
      // Beside the numbers, so that the screen stays in sight. On a small window, below or above.
      const beside = place.right + 8 + width < innerWidth - 8;
      const under = place.bottom + 6 + height < innerHeight - 8;
      const top = beside ? place.top - height / 3 : under ? place.bottom + 6 : place.top - 6 - height;
      list.style.left = (beside ? place.right + 8 : Math.max(8, innerWidth - width - 8)) + 'px';
      list.style.top = Math.max(8, Math.min(innerHeight - height - 8, top)) + 'px';
      rows()[0]?.focus({ preventScroll: true });
    },
  };
}
