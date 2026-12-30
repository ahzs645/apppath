// The one panel on the right. A strip of tabs at the edge says what it shows:
// the open screen, or one of the phone's tools. The strip stays when it is closed.
const $ = (id) => document.getElementById(id);

export function createPanel({ small, saved, changed }) {
  const strip = $('panel-tabs');
  const tabs = [...strip.querySelectorAll('[role=tab]')];
  const names = tabs.map((tab) => tab.dataset.panel);
  const shown = () => tabs.filter((tab) => tab.getClientRects().length);
  let name = names.includes(saved('tab')) ? saved('tab') : 'details';
  // Until someone chooses, it is open where the window is wide.
  let wanted = saved('details');
  let last;

  function draw() {
    const open = wanted ? wanted === 'show' : innerWidth > 1180;
    $('details').hidden = !open;
    $('details').dataset.tab = name;
    $('open-details').setAttribute('aria-expanded', String(open));
    document.querySelector('main').toggleAttribute('data-details', open);
    for (const tab of tabs) {
      const chosen = tab.dataset.panel === name;
      tab.setAttribute('aria-selected', String(open && chosen));
      tab.tabIndex = chosen ? 0 : -1;
      $(tab.getAttribute('aria-controls')).hidden = !chosen;
      if (chosen) $('panel-name').textContent = tab.title;
    }
    $('tools').hidden = name === 'details';
    const now = open ? name : undefined;
    if (now === last) return;
    last = now;
    changed(now);
  }
  function set(open) {
    wanted = open ? 'show' : 'hide';
    if (!small.matches) saved('details', wanted);
  }
  /** Opens the panel at a tab, or at the one it had. */
  function show(next = name, focus) {
    name = next;
    saved('tab', name);
    set(true);
    draw();
    if (focus) tabs[names.indexOf(name)].focus();
  }
  function close() {
    set(false);
    draw();
  }
  strip.onclick = ({ target }) => {
    const tab = target.closest('[role=tab]');
    if (!tab) return;
    // Beside the phone, a second press on the open tab closes the panel.
    if (tab.ariaSelected === 'true' && !small.matches) return close();
    show(tab.dataset.panel);
  };
  strip.onkeydown = (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    const tab = event.target.closest('[role=tab]');
    if (!step || !tab) return;
    event.preventDefault();
    event.stopPropagation();
    const all = shown();
    show(all.at((all.indexOf(tab) + step) % all.length).dataset.panel, true);
  };
  return {
    draw,
    show,
    close,
    /** The first, second and so on, as they stand in the strip. */
    pick: (number) => shown()[number - 1]?.click(),
    toggle: () => ($('details').hidden ? show() : close()),
    /** A tab that the other kind of phone does not have gives way to its settings. */
    fits() {
      if (
        tabs[names.indexOf(name)].classList.contains('ios-only') &&
        document.body.dataset.kind === 'android'
      )
        show('device');
    },
    get open() {
      return !$('details').hidden;
    },
    get tab() {
      return $('details').hidden ? undefined : name;
    },
  };
}
