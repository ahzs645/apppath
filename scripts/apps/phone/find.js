// Finds rows by words, for the search of the phone and of the gallery.
export const plain = (text) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
/** The rows with all of the words, those whose title starts with the first one before the rest. */
export function matching(rows, text, most = 6) {
  const words = plain(text).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return rows
    .filter(({ key }) => words.every((word) => key.includes(word)))
    .map((row) => [plain(row.title).startsWith(words[0]) ? 0 : 1, row])
    .sort(([a], [b]) => a - b)
    .slice(0, most)
    .map(([, row]) => row);
}
