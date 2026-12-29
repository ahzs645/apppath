// Test-only Playwright probe. The transparent modal backdrop intercepts
// every tap, even where the phone screenshot clearly shows a marker.
// Measure its exposed interior and painted contrast separately from hits.
export async function markerExposure(image) {
  const source = new Image();
  source.src = 'data:image/png;base64,' + image;
  await source.decode();
  const canvas = document.createElement('canvas');
  const width = (canvas.width = source.width);
  const height = (canvas.height = source.height);
  const sx = width / innerWidth,
    sy = height / innerHeight;
  const context = canvas.getContext('2d');
  context.drawImage(source, 0, 0);
  const { data } = context.getImageData(0, 0, width, height);
  const visible = (node) => node.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const panels = [...document.querySelectorAll('[data-ios-surface=floor], .pg-sheet')]
    .filter(visible)
    .map((node) => node.getBoundingClientRect());
  const results = {};
  for (const marker of document.querySelectorAll('.maplibregl-marker[data-map-marker^="campus-"]')) {
    if (!marker.innerText || !visible(marker)) continue;
    const { left, top, right, bottom } = marker.getBoundingClientRect();
    const hit = marker.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2));
    // Avoid sampling the drop shadow. Count pixel centres, then normalize
    // paint areas into square CSS pixels for both 1x and Retina captures.
    const x0 = Math.round((left + 2) * sx),
      x1 = Math.round((right - 2) * sx);
    const y0 = Math.round((top + 2) * sy),
      y1 = Math.round((bottom - 2) * sy);
    let exposed = 0,
      dark = 0,
      light = 0;
    for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
        const px = (x + 0.5) / sx,
          py = (y + 0.5) / sy;
        if (panels.some((p) => p.left <= px && px < p.right && p.top <= py && py < p.bottom)) continue;
        exposed++;
        const i = (y * width + x) * 4;
        const brightness = (data[i] + data[i + 1] + data[i + 2]) / 3;
        if (brightness < 145) dark++;
        if (brightness > 210) light++;
      }
    }
    const area = Math.max(1, (x1 - x0) * (y1 - y0));
    results[marker.innerText] = {
      exposed: Math.round((exposed * 1000) / area) / 1000,
      dark: Math.round(dark / sx / sy),
      light: Math.round(light / sx / sy),
      hit,
    };
  }
  return results;
}
