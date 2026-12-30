// Compares two PNGs inside a browser page, which already has a decoder. The
// second picture is scaled to the first.
// similarity: mean structural similarity (SSIM) of the luminance in 8 px
// blocks. 1 is identical.
// changed: the share of pixels where a colour channel differs by more than 24
// of 255, which leaves out most text antialiasing.
export async function compareImages(page, first, second) {
  const result = await page.evaluate(
    async (pictures) => {
      const [a, b] = await Promise.all(
        pictures.map(async (data) =>
          createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob()),
        ),
      );
      const { width, height } = a;
      const read = (image) => {
        const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
        context.fillStyle = '#fff';
        context.fillRect(0, 0, width, height);
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, 0, 0, width, height);
        return context.getImageData(0, 0, width, height);
      };
      const x = read(a).data,
        y = read(b).data;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      const difference = context.createImageData(width, height);
      const luma = (data, i) => 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      let changed = 0;
      for (let i = 0; i < x.length; i += 4) {
        const d = Math.max(
          Math.abs(x[i] - y[i]),
          Math.abs(x[i + 1] - y[i + 1]),
          Math.abs(x[i + 2] - y[i + 2]),
        );
        if (d > 24) changed++;
        // A faint copy of the first picture, with the differences in red.
        const base = 255 - (255 - luma(x, i)) * 0.15;
        const mark = Math.min(1, d / 64);
        difference.data.set([base + (225 - base) * mark, base * (1 - mark), base * (1 - mark), 255], i);
      }
      let total = 0,
        blocks = 0;
      for (let top = 0; top + 8 <= height; top += 8)
        for (let left = 0; left + 8 <= width; left += 8) {
          let sx = 0,
            sy = 0,
            xx = 0,
            yy = 0,
            xy = 0;
          for (let row = top; row < top + 8; row++)
            for (let column = left; column < left + 8; column++) {
              const i = (row * width + column) * 4;
              const p = luma(x, i),
                q = luma(y, i);
              sx += p;
              sy += q;
              xx += p * p;
              yy += q * q;
              xy += p * q;
            }
          const mx = sx / 64,
            my = sy / 64;
          const vx = xx / 64 - mx * mx,
            vy = yy / 64 - my * my,
            both = xy / 64 - mx * my;
          const c1 = 6.5025,
            c2 = 58.5225;
          total += ((2 * mx * my + c1) * (2 * both + c2)) / ((mx * mx + my * my + c1) * (vx + vy + c2));
          blocks++;
        }
      context.putImageData(difference, 0, 0);
      return {
        similarity: total / blocks,
        changed: changed / (width * height),
        resized: a.width !== b.width || a.height !== b.height,
        difference: canvas.toDataURL('image/png').split(',')[1],
      };
    },
    [first, second].map((data) => data.toString('base64')),
  );
  return { ...result, difference: Buffer.from(result.difference, 'base64') };
}
