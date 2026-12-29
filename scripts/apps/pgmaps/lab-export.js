// Field's prepareLabImage supplies all marks, including the active project
// legend and credits. Follow PGMaps' web exportRegions.ts canvas renderer.
function paint(context, marks, map, scale) {
  context.scale(scale, scale);
  for (const mark of marks) {
    const { x, y, width, height, color } = mark;
    if (mark.kind === 'map') {
      context.drawImage(map, x, y, width, height);
    } else if (mark.kind === 'text') {
      context.font = (mark.bold ? '600 ' : '400 ') + mark.size + 'px system-ui, sans-serif';
      context.textAlign = mark.align;
      context.fillStyle = color;
      context.fillText(mark.value, x, y, width);
    } else {
      if (mark.kind === 'gradient') {
        const gradient = context.createLinearGradient(x, 0, x + width, 0);
        mark.colors.forEach((stop, i, colors) =>
          gradient.addColorStop(i / Math.max(1, colors.length - 1), stop),
        );
        context.fillStyle = gradient;
      } else if (mark.kind === 'fill') context.fillStyle = color;
      else throw Error('This browser cannot draw the map legend.');
      context.fillRect(x, y, width, height);
    }
  }
}

async function composePng({ marks, width, height, uri }, signal) {
  if (!uri.startsWith('data:image/png;base64,iVBORw0KGgo'))
    throw Error('The map did not return a PNG. Please try again.');
  const map = new Image();
  const canvas = document.createElement('canvas');
  if (!map.decode || !canvas.toBlob) throw Error('This browser cannot create a map image. Use PGMaps Field.');
  const release = () => {
    map.removeAttribute('src');
    canvas.width = canvas.height = 0;
  };
  signal.addEventListener('abort', release, { once: true });
  try {
    map.src = uri;
    await map.decode();
    signal.throwIfAborted();
    const scale = map.naturalWidth / width;
    const rows = Math.round(height * scale);
    if (!(rows > 0 && map.naturalWidth > 0 && rows * map.naturalWidth <= 4096 * 4096))
      throw Error('The map is too large to capture.');
    canvas.width = map.naturalWidth;
    canvas.height = rows;
    const context = canvas.getContext('2d');
    if (!context) throw Error('This browser cannot create a map image.');
    paint(context, marks, map, scale);
    const png = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!png?.size || png.type !== 'image/png') throw Error('The image was not a PNG.');
    return png;
  } finally {
    signal.removeEventListener('abort', release);
    release();
  }
}

function supportsDownload() {
  if (!('download' in document.createElement('a'))) return false;
  // Embedded comparisons can forbid downloading files, including in an ancestor.
  for (let frame = window.frameElement; frame; frame = frame.ownerDocument.defaultView.frameElement) {
    if (frame.hasAttribute('sandbox') && !frame.sandbox.contains('allow-downloads')) return false;
  }
  return true;
}

export async function localMapExport({ image, filename, renderPdf }, signal) {
  signal.throwIfAborted();
  if (!URL.createObjectURL) throw Error('This browser cannot preview a map export. Use PGMaps Field.');
  const map = image.marks.find((mark) => mark.kind === 'map');
  const credit = image.marks.find((mark) => mark.kind === 'text' && mark.y >= map?.y + map?.height)?.value;
  if (!map || !credit) throw Error('Could not prepare the map and its source credits.');
  const png = await composePng(image, signal);
  signal.throwIfAborted();

  const canDownload = supportsDownload();
  let file = png;
  if (canDownload && renderPdf) {
    const bytes = new Uint8Array(await png.arrayBuffer());
    signal.throwIfAborted();
    const report = await renderPdf(bytes);
    signal.throwIfAborted();
    if (!(report instanceof Uint8Array) || String.fromCharCode(...report.subarray(0, 5)) !== '%PDF-')
      throw Error('Could not prepare the PDF report.');
    file = new Blob([report], { type: 'application/pdf' });
  }

  // Preserve the lab's filename and report suffix. Only a visible download
  // link can save a file. The object URLs belong to this one open dialog.
  const stem =
    filename
      .replace(/\.png$/i, '')
      .replace(/[^\w-]+/g, '-')
      .slice(0, 100) || 'pgmaps-map';
  const name = renderPdf ? stem.replace(/-map$/, '') + '-report.pdf' : stem + '.png';
  const preview = URL.createObjectURL(png);
  signal.addEventListener('abort', () => URL.revokeObjectURL(preview), { once: true });
  const href = canDownload ? (file === png ? preview : URL.createObjectURL(file)) : undefined;
  if (href && href !== preview)
    signal.addEventListener('abort', () => URL.revokeObjectURL(href), { once: true });
  return { preview, href, filename: name, credit };
}
