// The file store belongs to this frame's module graph. Importing the
// reader alone must not start browser services or require a DOM.
export const files = new Map();

// The day and night picture of a ski hill, in the cache or in a saved copy.
const cover =
  /^memory:(?:cache|documents)\/ski-hills\/(?:[0-9a-f]{64}-|[a-z]+-[0-9a-f]{12}\/)cover-(?:day|night)\.webp$/;
const starts = (bytes, at, text) => [...text].every((c, i) => bytes[at + i] === c.charCodeAt(0));

// Field gives each terrain PNG a fresh UUID. Take a snapshot before a
// filter change deletes it. Never serve document files or general paths.
export function cachedMapPNG(uri) {
  if (cover.test(uri)) {
    const bytes = files.get(uri);
    if (!(bytes instanceof Uint8Array) || !starts(bytes, 0, 'RIFF') || !starts(bytes, 8, 'WEBP')) return;
    return new Blob([bytes], { type: 'image/webp' });
  }
  if (!/^memory:cache\/[a-z][a-z0-9_-]*-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.png$/i.test(uri)) return;
  const bytes = files.get(uri);
  if (
    !(bytes instanceof Uint8Array) ||
    ![137, 80, 78, 71, 13, 10, 26, 10].every((value, i) => bytes[i] === value)
  )
    return;
  return new Blob([bytes], { type: 'image/png' });
}
