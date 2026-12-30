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
