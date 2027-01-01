// The screens of an Apple TV and an Apple Watch, in points. The TV's numbers are Apple's.
// A watch's size is its pixels by two. Its corners are estimates.
export const screens = {
  'apple-tv': { name: 'Apple TV', size: [1920, 1080], corner: 0, around: 40, scale: 1 },
  'watch-46': { name: 'Watch, 46 mm', size: [208, 248], corner: 52, around: 150, scale: 2, text: 'xLarge' },
  'watch-42': { name: 'Watch, 42 mm', size: [187, 223], corner: 47, around: 150, scale: 2, text: 'large' },
  'watch-49': {
    name: 'Watch Ultra, 49 mm',
    size: [211, 257],
    corner: 54,
    around: 150,
    scale: 2,
    text: 'xLarge',
  },
  'watch-40': { name: 'Watch SE, 40 mm', size: [162, 197], corner: 28, around: 150, scale: 2, text: 'large' },
};
