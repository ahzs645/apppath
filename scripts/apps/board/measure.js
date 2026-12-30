// What the board knows about a screen besides its picture: findings of the
// design checks, the components on it and the controls that can be pressed.
import { describe } from '../atlas/screen.js';
import { checkScreen } from '../views/checks.js';
import { partsOf } from '../views/parts.js';

const round = (box) => box.map((n) => Math.round(n));

export function measure(view, settings, index) {
  const { items, notes } = checkScreen(view, settings);
  return {
    findings: items.map(({ kind, text, box }) => [kind, text, round(box)]),
    notes,
    // Nothing for an app that cannot say.
    parts: partsOf(view, index)?.map(({ name, file, line, box }) => [name, file, line, box]),
    controls: describe(view.document)
      .filter(({ name, off, box: [, , w, h] }) => name && !off && w > 1 && h > 1)
      .map(({ kind, name, nth, box }) => [kind, name, nth, box]),
  };
}
