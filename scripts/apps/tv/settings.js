// The settings of an Apple TV or a watch that change how an app looks. They have Apple's names and
// its order, and are kept in the address: ?bold=1&text=accessibility3
import { zoneChanges } from '../instant/page/choices.js';
import { colourFilters, timeZones } from '../views/devices.js';

const sizes = {
  xLarge: 'XL',
  xxLarge: 'XXL',
  xxxLarge: 'XXXL',
  accessibility1: 'Accessibility 1',
  accessibility2: 'Accessibility 2',
  accessibility3: 'Accessibility 3',
  accessibility4: 'Accessibility 4',
  accessibility5: 'Accessibility 5',
};
/** The groups with their rows: name in the address, words, first choice and the others. */
const groups = {
  Text: [
    ['bold', 'Bold Text', 'Off', { 1: 'On' }],
    ['text', 'Text Size', 'Usual', sizes],
  ],
  Contrast: [
    ['transparency', 'Reduce Transparency', 'Off', { reduce: 'On' }],
    ['contrast', 'Increase Contrast', 'Off', { more: 'On' }],
  ],
  Display: [
    ['colour', 'Differentiate Without Colour', 'Off', { 1: 'On' }],
    [
      'filter',
      'Colours',
      'As they are',
      Object.fromEntries(Object.entries(colourFilters).map(([id, [name]]) => [id, name])),
    ],
  ],
  Motion: [['motion', 'Reduce Motion', 'Off', { reduce: 'On' }]],
  'Date and time': [
    ['clock', 'Time', 'From 9:41', { real: 'Of this computer' }],
    ['zone', 'Time Zone', 'UTC', timeZones],
  ],
};
// UTC is the usual one already.
delete groups['Date and time'][1][3].UTC;
const rows = Object.values(groups).flat();
/** The names in the address. */
export const settingNames = rows.map(([name]) => name);
/** What the address asks for, without what is not in the lists. */
export const readSettings = (query) =>
  Object.fromEntries(
    rows.map(([name, , , more]) => [name, Object.hasOwn(more, query.get(name) ?? '') ? query.get(name) : '']),
  );

/** The settings as the engine takes them. `named` are the time zones that the app names. */
export function forEngine({ zone, clock, ...chosen }, named = []) {
  const on = ['bold', 'transparency', 'contrast', 'colour', 'motion'];
  const zones = [...new Set([zone, ...named])].filter(Boolean).map((name) => [name, zoneChanges(name)]);
  return {
    ...Object.fromEntries(on.map((name) => [name, !!chosen[name]])),
    // Without one the app starts at 9:41, as in every picture and test, and its timers go on from there.
    clock: clock ? true : 0,
    zones: Object.fromEntries(zones.filter(([, changes]) => changes)),
    zone: zone || 'GMT',
  };
}

/** A list of them. `change` gets the name and the value of the one that a person chose. */
export function createSettingsPanel({ chosen, change, without = [] }) {
  const panel = document.createElement('div');
  panel.className = 'rows';
  for (const [title, list] of Object.entries(groups)) {
    const shown = list.filter(([name]) => !without.includes(name));
    if (!shown.length) continue;
    panel.appendChild(document.createElement('h2')).textContent = title;
    for (const [name, words, first, more] of shown) {
      const label = panel.appendChild(document.createElement('label'));
      label.append(words);
      const only = Object.keys(more);
      if (first === 'Off' && only.length === 1) {
        const box = Object.assign(document.createElement('input'), { type: 'checkbox', name });
        box.setAttribute('role', 'switch');
        box.checked = !!chosen[name];
        box.addEventListener('change', () => change(name, box.checked ? only[0] : ''));
        label.append(box);
        continue;
      }
      const choice = document.createElement('select');
      choice.name = name;
      choice.append(
        new Option(first, ''),
        ...Object.entries(more).map(([value, text]) => new Option(text, value)),
      );
      choice.value = chosen[name];
      choice.addEventListener('change', () => change(name, choice.value));
      label.append(choice);
    }
  }
  return panel;
}
