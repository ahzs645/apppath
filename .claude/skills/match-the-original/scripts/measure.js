// Measures a picture: node measure.js <picture.png> <what> … Needs CHROME_PATH or Chrome.
//   h:y[:t]          runs of one colour along the row y
//   v:x[:t]          the same along the column x
//   b:x0,y0,x1,y1[:t]  the box of what differs from the colour at x0,y0
//   p:x,y            one pixel
// t is how different two colours have to be, from 0 to 255. Name more pictures to go on with them.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { chromePath } from '../../../../src/runtimes/web.js';

const words = process.argv.slice(2);
if (!words.length) throw Error('Name a picture and what to measure, such as h:300');
const browser = await chromium.launch({ executablePath: chromePath() });
const page = await browser.newPage();
for (const word of words) {
  if (!/^[hvbp]:/.test(word)) {
    const address = 'data:image/png;base64,' + readFileSync(word, 'base64');
    const size = await page.evaluate(async (address) => {
      const image = new Image();
      image.src = address;
      await image.decode();
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
      context.drawImage(image, 0, 0);
      window.picture = context.getImageData(0, 0, image.width, image.height);
      return image.width + ' × ' + image.height;
    }, address);
    console.log(`\n${word} ${size}`);
    continue;
  }
  const answer = await page.evaluate((word) => {
    if (!window.picture) return 'Name a picture first';
    const { data, width, height } = window.picture;
    const [kind, where, most] = word.split(':');
    const at = (x, y) => [...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 3)];
    const apart = (a, b) => Math.max(...a.map((value, i) => Math.abs(value - b[i])));
    const numbers = where.split(',').map(Number);
    if (kind === 'p') return at(...numbers).join();
    if (kind === 'b') {
      const [x0, y0, x1, y1] = numbers;
      const ground = at(x0, y0);
      let [left, top, right, bottom] = [Infinity, Infinity, -1, -1];
      for (let y = y0; y < Math.min(y1, height); y++)
        for (let x = x0; x < Math.min(x1, width); x++)
          if (apart(at(x, y), ground) > (most ?? 40)) {
            [left, top] = [Math.min(left, x), Math.min(top, y)];
            [right, bottom] = [Math.max(right, x + 1), Math.max(bottom, y + 1)];
          }
      if (right < 0) return 'nothing';
      return `${left},${top} to ${right},${bottom}: ${right - left} × ${bottom - top}`;
    }
    const length = kind === 'h' ? width : height;
    const spot = (i) => (kind === 'h' ? at(i, numbers[0]) : at(numbers[0], i));
    const runs = [];
    let start = 0;
    for (let i = 1; i <= length; i++)
      if (i === length || apart(spot(i), spot(i - 1)) > (most ?? 14)) {
        if (i - start > 2) runs.push(`${start}-${i} (${spot((start + i) >> 1).join()})`);
        start = i;
      }
    return runs.slice(0, 60).join('  ');
  }, word);
  console.log(word, answer);
}
await browser.close();
