// The named colours of UIKit on iOS 27.2, in light and dark. They were read
// from pictures of the Simulator, each over white and over black.
const ink = (alpha, dark = alpha) => [`rgba(60,60,67,${alpha})`, `rgba(235,235,245,${dark})`];
const fill = (light, dark) => [`rgba(120,120,128,${light})`, `rgba(120,120,128,${dark})`];
const colors = {
  label: ['#000000', '#ffffff'],
  secondaryLabel: ink(0.6),
  tertiaryLabel: ink(0.3),
  quaternaryLabel: ink(0.18, 0.16),
  placeholderText: ink(0.3),
  systemFill: fill(0.2, 0.36),
  secondarySystemFill: fill(0.16, 0.32),
  tertiarySystemFill: ['#7676801f', '#7676803d'],
  quaternarySystemFill: fill(0.08, 0.18),
  systemBackground: ['#ffffff', '#000000'],
  secondarySystemBackground: ['#f2f2f7', '#1c1c1e'],
  tertiarySystemBackground: ['#ffffff', '#2c2c2e'],
  systemGroupedBackground: ['#f2f2f7', '#000000'],
  secondarySystemGroupedBackground: ['#ffffff', '#1c1c1e'],
  tertiarySystemGroupedBackground: ['#f2f2f7', '#2c2c2e'],
  separator: ['rgba(60,60,67,0.12)', 'rgba(84,84,88,0.5)'],
  opaqueSeparator: ['#e7e7e8', '#2a2a2c'],
  link: ['#007aff', '#0984ff'],
  darkText: ['#000000', '#000000'],
  lightText: ['rgba(255,255,255,0.6)', 'rgba(255,255,255,0.6)'],
  clear: ['transparent', 'transparent'],
  systemBlue: ['#0088ff', '#0091ff'],
  systemBrown: ['#ac7f5e', '#b78a66'],
  systemCyan: ['#00c0e8', '#3cd3fe'],
  systemGreen: ['#34c759', '#30d158'],
  systemIndigo: ['#6155f5', '#6d7cff'],
  systemMint: ['#00c8b3', '#00dac3'],
  systemOrange: ['#ff8d28', '#ff9230'],
  systemPink: ['#ff2d55', '#ff375f'],
  systemPurple: ['#cb30e0', '#db34f2'],
  systemRed: ['#ff383c', '#ff4245'],
  systemTeal: ['#00c3d0', '#00d2e0'],
  systemYellow: ['#ffcc00', '#ffd600'],
  systemGray: ['#8e8e93', '#8e8e93'],
  systemGray2: ['#aeaeb2', '#636366'],
  systemGray3: ['#c7c7cc', '#48484a'],
  systemGray4: ['#d1d1d6', '#3a3a3c'],
  systemGray5: ['#e5e5ea', '#2c2c2e'],
  systemGray6: ['#f2f2f7', '#1c1c1e'],
};
// The first name iOS knows, with or without the word Color. It gives no
// colour for others.
export function platformColor(dark, ...names) {
  for (const name of names) {
    const found = colors[name] ?? colors[String(name).replace(/Color$/, '')];
    if (found) return found[Number(dark)];
  }
}
