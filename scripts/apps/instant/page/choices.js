// What a person chose on the phone, as the Swift engine takes it: accessibility, glass, the
// time and the time zones. The engine has no list of zones, so the browser's is read here.

const minute = 60000;
/** How far a zone is ahead of UTC at a time, in seconds. */
function reader(zone) {
  const format = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' });
  return (time) => {
    const said = format.formatToParts(time).find(({ type }) => type === 'timeZoneName')?.value || '';
    const [, sign, hours, minutes = 0, seconds = 0] =
      said.match(/([+-])(\d{1,2})(?::?(\d{2}))?(?::?(\d{2}))?/) || [];
    return hours ? (sign === '-' ? -1 : 1) * (hours * 3600 + minutes * 60 + Number(seconds)) : 0;
  };
}

const known = new Map();
/**
 * The changes of a zone from 1990 to 2040 as `[since, seconds ahead of UTC]`, the times in seconds
 * since 1970. The first holds for all before it too. Undefined for a name that is not a zone.
 */
export function zoneChanges(zone) {
  if (known.has(zone)) return known.get(zone);
  let changes;
  try {
    const ahead = reader(zone);
    const step = 20 * 1440 * minute;
    let time = Date.UTC(1990, 0, 1);
    let now = ahead(time);
    changes = [[0, now]];
    for (const end = Date.UTC(2040, 0, 1); time < end; time += step) {
      const next = ahead(time + step);
      if (next === now) continue;
      // The minute of the change is between the two.
      let [before, after] = [time, time + step];
      while (after - before > minute) {
        const middle = before + Math.floor((after - before) / minute / 2) * minute;
        if (ahead(middle) === now) before = middle;
        else after = middle;
      }
      changes.push([after / 1000, (now = next)]);
    }
  } catch {
    // A text that only looks like a zone.
  }
  known.set(zone, changes);
  return changes;
}

const named =
  /"((?:Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Europe|Indian|Pacific)\/[\w+/-]+)"/g;
/** The zones that Swift files name. */
export const zonesIn = (files) =>
  new Set(
    Object.entries(files)
      .filter(([path, text]) => path.endsWith('.swift') && typeof text === 'string')
      .flatMap(([, text]) => [...text.matchAll(named)].map(([, zone]) => zone)),
  );

const asks = (query) => matchMedia(query).matches;
/**
 * @param chosen the settings of the phone. `auto` follows the browser.
 * @param still  the time at which a phone with the test clock stands still
 * @param zones  zones that the app names
 */
export function choices({ motion, contrast, transparency, glass, tint, clock, zone }, { still, zones = [] }) {
  const here = zone && zone !== 'auto' ? zone : Intl.DateTimeFormat().resolvedOptions().timeZone;
  const all = [...new Set([here, ...zones])].map((name) => [name, zoneChanges(name)]);
  const tables = Object.fromEntries(all.filter(([, changes]) => changes));
  return {
    motion: motion === 'reduce' || asks('(prefers-reduced-motion: reduce)'),
    contrast: contrast === 'more' || asks('(prefers-contrast: more)'),
    transparency: transparency === 'reduce' || asks('(prefers-reduced-transparency: reduce)'),
    tint: glass === 'tinted' ? tint : 0,
    clock: clock === 'test' ? still : true,
    zones: tables,
    ...(tables[here] && { zone: here }),
  };
}
