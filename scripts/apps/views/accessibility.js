// What VoiceOver would say for each part of the screen, in the order of the
// app's own elements. It is read from the names and roles that the app gives.
import { appOn, inside } from '../atlas/screen.js';

const spoken = {
  button: 'button',
  link: 'link',
  tab: 'tab',
  switch: 'switch button',
  slider: 'adjustable',
  searchbox: 'search field',
  textbox: 'text field',
  img: 'image',
  image: 'image',
  heading: 'heading',
  menuitem: 'button',
  menuitemradio: 'button',
  radio: 'radio button',
  checkbox: 'tick box',
  combobox: 'pop-up button',
};
const own = {
  button: 'button',
  a: 'link',
  textarea: 'textbox',
  select: 'combobox',
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
  h4: 'heading',
};
const inputs = {
  checkbox: 'checkbox',
  radio: 'radio',
  range: 'slider',
  search: 'searchbox',
  button: 'button',
  submit: 'button',
};
const single = new Set(Object.keys(spoken).filter((role) => role !== 'heading'));
const clean = (text) => (text || '').replace(/\s+/g, ' ').trim();

const roleOf = (el) =>
  el.getAttribute('role') ||
  (el.localName === 'input'
    ? inputs[el.type] || 'textbox'
    : el.localName === 'a' && !el.href
      ? ''
      : own[el.localName]) ||
  '';
// A picture's file name is what a person hears if nobody wrote a label.
const symbol = (name) => /^[a-z0-9]+(?:\.[a-z0-9]+)+$/.test(name) || /^[\uE000-\uF8FF]+$/.test(name);

function state(el, role) {
  const get = (name) => el.getAttribute('aria-' + name);
  const parts = [];
  // Compose filter chips use the checkbox role but expose only aria-selected.
  // A missing checked state does not mean that a selected filter is unticked.
  const selectionOnly =
    role === 'checkbox' && get('selected') !== null && get('checked') === null && el.checked === undefined;
  if (role === 'switch' || (role === 'checkbox' && !selectionOnly)) {
    const on = get('checked') === 'true' || el.checked;
    parts.push(role === 'switch' ? (on ? 'on' : 'off') : on ? 'ticked' : 'not ticked');
  } else if (get('checked') === 'true') parts.push('selected');
  if (get('selected') === 'true') parts.unshift('selected');
  if (get('expanded')) parts.push(get('expanded') === 'true' ? 'expanded' : 'collapsed');
  if (role === 'slider') parts.push(get('valuetext') || get('valuenow') || el.value);
  if (/textbox|searchbox/.test(role) && el.type !== 'password' && el.value)
    parts.push(clean(el.value).slice(0, 80));
  if (el.disabled || get('disabled') === 'true') parts.push('dimmed');
  return parts.filter(Boolean);
}

export function readAloud(view) {
  if (view.appPathInstant) return view.appPathInstant.speech();
  const doc = inside(view.document);
  const { innerWidth: w, innerHeight: h } = view;
  const items = [];
  const shown = (el) => el.getClientRects().length && !el.closest('[aria-hidden=true],[inert],[hidden]');
  const modal = [...doc.querySelectorAll('dialog[open],[aria-modal=true]')].filter(shown).at(-1);

  function add(el, name, role) {
    const { left, top, width, height } = el.getBoundingClientRect();
    if (left >= w || top >= h || left + width <= 0 || top + height <= 0 || width < 1 || height < 1) return;
    const issues = [];
    if (!name && single.has(role))
      issues.push(`It has no name, so a screen reader says only “${spoken[role]}”.`);
    else if (symbol(name)) issues.push('This is the name of a symbol, not a label for a person.');
    let words = [name, ...(role === 'tab' ? tabPlace(el) : [spoken[role]]), ...state(el, role)];
    if (role === 'tab' && el.getAttribute('aria-selected') === 'true')
      words = ['selected', ...words.filter((word) => word !== 'selected')];
    items.push({
      box: [left, top, width, height],
      speech: words.filter(Boolean).join(', '),
      role: role || 'text',
      issues,
      el,
    });
  }
  function tabPlace(el) {
    const all = [...(el.closest('[role=tablist]')?.querySelectorAll('[role=tab]') || [])];
    return ['tab', all.length > 1 && all.indexOf(el) + 1 + ' of ' + all.length];
  }
  function walk(el) {
    if (/^(?:script|style|noscript|template|svg)$/.test(el.localName)) return;
    if (el.matches('[aria-hidden=true],[inert],[hidden],.ap-status,.ap-home')) return;
    const style = view.getComputedStyle(el);
    if (style.display === 'none') return;
    const role = roleOf(el);
    const label = clean(el.getAttribute('aria-label') || el.getAttribute('alt'));
    if (style.visibility === 'visible') {
      if (single.has(role)) {
        if (role !== 'img' || label) add(el, label || clean(el.innerText) || clean(el.placeholder), role);
        return;
      }
      // The app that is open on the whole phone is read as a part of it.
      if (el.localName === 'iframe' && el.contentDocument && el.contentDocument === appOn(view.document)) {
        const { left, top } = el.getBoundingClientRect();
        for (const item of readAloud(el.contentWindow)) {
          const [x, y, ...size] = item.box;
          items.push({ ...item, box: [x + left, y + top, ...size] });
        }
        return;
      }
      if (el.localName === 'iframe') return add(el, clean(el.title) || 'Untitled', 'web view');
      const texts = [...el.childNodes].some((node) => node.nodeType === 3 && node.data.trim());
      if (texts)
        return add(
          el,
          label || clean(el.innerText),
          el.closest('h1,h2,h3,h4,[role=heading]') ? 'heading' : '',
        );
      // One element with a label speaks for what is in it.
      if (label && !el.querySelector('button,a[href],input,textarea,select,[role],iframe'))
        return add(el, label, role);
    }
    for (const child of el.children) walk(child);
  }
  walk(modal || doc.body || doc.getElementById('cmp_a11y_root'));
  return items;
}
