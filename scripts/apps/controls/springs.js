// The three ways Apple's public APIs describe one mass-spring-damper system.
// Paste the numbers from a withAnimation, UIView or CASpringAnimation call
// and get the natural frequency and damping ratio used by motion.js.
//   Spring(duration:bounce:)            perceptual duration, seconds
//   Spring(response:dampingRatio:)      also .spring(response:dampingFraction:)
//   Spring(mass:stiffness:damping:)     also CASpringAnimation
// https://developer.apple.com/documentation/swiftui/spring
export function spring({
  duration,
  bounce = 0,
  response,
  dampingFraction = 1,
  mass = 1,
  stiffness,
  damping,
}) {
  if (stiffness !== undefined) {
    const omega = Math.sqrt(stiffness / mass);
    return { omega, damping: damping / (2 * Math.sqrt(stiffness * mass)) };
  }
  if (response !== undefined) return { omega: (2 * Math.PI) / response, damping: dampingFraction };
  return { omega: (2 * Math.PI) / duration, damping: bounce < 0 ? 1 / (1 + bounce) : 1 - bounce };
}

// Solve for elapsed time from a unit displacement. velocity is measured in
// whole travels per second, positive towards the target.
export function springStep({ omega, damping }, time, velocity = 0) {
  if (time <= 0) return 0;
  const decay = damping * omega;
  const delta = decay * decay - omega * omega;
  const rate = Math.sqrt(Math.abs(delta));
  const a = decay - velocity;
  if (rate < 1e-6) return 1 - (1 + a * time) * Math.exp(-decay * time);
  if (delta > 0) {
    return 1 - Math.exp(-decay * time) * (Math.cosh(rate * time) + (a / rate) * Math.sinh(rate * time));
  }
  return 1 - Math.exp(-decay * time) * (Math.cos(rate * time) + (a / rate) * Math.sin(rate * time));
}

// A perceptual duration ends before the spring does. Find when the remaining
// travel stays under one part in a hundred, in milliseconds.
export function settlingTime(profile, tolerance = 0.01) {
  let last = 0;
  for (let ms = 1; ms <= 4000; ms++) {
    if (Math.abs(1 - springStep(profile, ms / 1000)) > tolerance) last = ms;
  }
  return last + 1;
}

// UIScrollView's resistance past an edge. The result approaches, and never
// reaches, the extent. A sheet passes the room left above it.
export function rubberBand(distance, extent, constant = 0.55) {
  if (!(extent > 0) || !distance) return 0;
  const travel = Math.abs(distance);
  return Math.sign(distance) * (1 - 1 / ((travel * constant) / extent + 1)) * extent;
}

// One axis of a scroll view pulled past its edge. Matches RubberBand in
// uikit/patches: a critically damped spring (response 0.575 s)
// solved exactly, so the return does not depend on the frame rate.
export function createBand() {
  const frequency = spring({ response: 0.575 }).omega;
  let travel = 0,
    velocity = 0;
  return {
    get active() {
      return travel !== 0 || velocity !== 0;
    },
    pull(delta) {
      // Pushing the other way first returns the content to its edge.
      travel =
        travel && Math.sign(delta) !== Math.sign(travel) && Math.abs(delta) > Math.abs(travel)
          ? 0
          : travel + delta;
    },
    distance: (extent) => rubberBand(travel, extent),
    advance(seconds) {
      const b = velocity + frequency * travel;
      const decay = Math.exp(-frequency * seconds);
      const next = (travel + b * seconds) * decay;
      velocity = (b - frequency * (travel + b * seconds)) * decay;
      if ((Math.abs(next) < 0.25 && Math.abs(velocity) < 12) || next * travel < 0) travel = velocity = 0;
      else travel = next;
      return travel !== 0;
    },
    reset() {
      travel = velocity = 0;
    },
  };
}
