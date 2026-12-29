import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Field's watchdog runs on wall time. The browser may still be painting
// the map when the isolated wheel reports ready or delivers its winner.
// Allow for both delays without changing the spin or hiding the manual pick.
export function browserWheel(source) {
  const watchdog = 'spinning ? 10500 : 9000';
  if (source.split(watchdog).length !== 2) throw Error('Check PGMaps Wheel timeout');
  return source.replace(watchdog, 'spinning ? 70000 : 45000');
}

// WheelDOM can report ready before its first paint. Both face and colour
// effects schedule an idle draw that would stop whatever wheel is active
// when it runs. A real spin installs a new Winwheel, so leave that one alone.
export function guardWheelIdle(source) {
  const draw = `const rafId = requestAnimationFrame(() => {
        startIdleSpin();`;
  if (source.split(draw).length !== 3) throw Error('Check PGMaps wheel idle effects');
  return source.replaceAll(
    draw,
    `const previousWheel = wheelRef.current;
      const rafId = requestAnimationFrame(() => {
        if (wheelRef.current === previousWheel) startIdleSpin();`,
  );
}

export function installWheel(build, root) {
  build.onLoad({ filter: /\/widgets\/Wheel\.tsx$/ }, ({ path }) => {
    if (path !== join(root, 'src/widgets/Wheel.tsx')) return;
    return { contents: browserWheel(readFileSync(path, 'utf8')), loader: 'tsx' };
  });
}
