// The screens of an Apple TV and an Apple Watch, in points. The TV's numbers are Apple's.
// A watch's size is its pixels, from Apple's comparison of watches, by two. Its corners are
// estimates; the one of 46 mm fits Apple's simulator. `case` is the width, height and thickness in millimetres, from Apple's specifications.
const watch = (name, size, corner, text, body, ultra = false) => ({
  name,
  size,
  corner,
  around: 150,
  scale: 2,
  text,
  case: body,
  ultra,
});
export const screens = {
  'apple-tv': { name: 'Apple TV', size: [1920, 1080], corner: 0, around: 40, scale: 1 },
  'watch-46': watch('Watch, 46 mm', [208, 248], 52, 'xLarge', [40, 46, 9.7]),
  'watch-42': watch('Watch, 42 mm', [187, 223], 47, 'large', [37, 42, 9.7]),
  'watch-49': watch('Watch Ultra 3, 49 mm', [211, 257], 54, 'xLarge', [44, 49, 12], true),
  'watch-ultra-2': watch('Watch Ultra 2, 49 mm', [205, 251], 52, 'xLarge', [44, 49, 14.4], true),
  'watch-45': watch('Watch Series 9, 45 mm', [198, 242], 46, 'xLarge', [38, 45, 10.7]),
  'watch-41': watch('Watch Series 9, 41 mm', [176, 215], 41, 'large', [35, 41, 10.7]),
  'watch-44': watch('Watch SE, 44 mm', [184, 224], 32, 'xLarge', [38, 44, 10.7]),
  'watch-40': watch('Watch SE, 40 mm', [162, 197], 28, 'large', [34, 40, 10.7]),
};
