// Which screens changed between two sets of the board's pictures. The file
// changes.json comes from `npm run compare`, see COMPARE.md.
const kinds = ['added', 'changed', 'gone'];
const numbers = (list) =>
  Array.isArray(list) && list.length === 4 && list.every((n) => Number.isFinite(n)) ? list : undefined;

/**
 * Reads changes.json, as text or already parsed.
 *
 * Returns a Map from the id of a view to what happened to it:
 *   kind   'added', 'changed' or 'gone'
 *   boxes  the changed areas as [x, y, width, height] in points of the phone,
 *          from top to bottom. Empty for an added or a gone screen, and for one
 *          whose words changed only further down than the picture shows.
 *   share  the part of the picture that is different, from 0 to 1
 *   words  what changed, as sentences without a full stop. Show them as text:
 *          they hold words of the app.
 *
 * `scheme` picks the areas of the 'light' or the 'dark' pictures. A screen that
 * only changed in the other one is in the Map too, without areas.
 * Views that did not change are not in the Map. A file of another form gives an
 * empty Map, so the board can always go on.
 */
export function readChanges(json, scheme = 'light') {
  const changes = new Map();
  let file = json;
  if (typeof json === 'string')
    try {
      file = JSON.parse(json);
    } catch {
      return changes;
    }
  if (file?.version !== 1 || !file.screens || typeof file.screens !== 'object') return changes;
  for (const [id, row] of Object.entries(file.screens)) {
    if (!kinds.includes(row?.kind)) continue;
    const seen = row[scheme === 'dark' ? 'dark' : 'light'] || {};
    changes.set(id, {
      kind: row.kind,
      boxes: (Array.isArray(seen.boxes) ? seen.boxes : []).flatMap((box) => (numbers(box) ? [box] : [])),
      share: Number(seen.share) || 0,
      words: (Array.isArray(row.words) ? row.words : []).filter((text) => typeof text === 'string'),
    });
  }
  return changes;
}
