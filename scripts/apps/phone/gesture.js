/** What a finger that lets go at the bottom means. `velocity` is up, in points a millisecond. */
export function letGo({ up, across, velocity, height, apps }) {
  if (apps > 1 && Math.abs(across) > 70 && up < 90) return across > 0 ? 'before' : 'after';
  if (up < 24 && velocity < 0.3) return 'back';
  if (velocity > 0.45) return 'home';
  if (up > height * 0.08 && velocity > -0.2) return up > height * 0.55 ? 'home' : 'switcher';
  return 'back';
}
