import { colourFilters } from '../views/devices.js';

// Shows the whole phone, or one part of a page, in other colours.
export function paintFilter(document, name, on = document.documentElement) {
  const id = 'ap-colour-filter';
  document.getElementById(id)?.closest('svg').remove();
  on.style.filter = name === 'none' ? '' : `url(#${id})`;
  if (name === 'none') return;
  const rows = colourFilters[name][1];
  const values = [0, 3, 6].map((at) => rows.slice(at, at + 3).join(' ') + ' 0 0').join(' ') + ' 0 0 0 1 0';
  const box = document.createElement('div');
  box.innerHTML = `<svg width="0" height="0" aria-hidden="true" style="position:fixed"><filter id="${id}" x="0" y="0" width="1" height="1"><feColorMatrix values="${values}"/></filter></svg>`;
  document.documentElement.append(box.firstChild);
}
