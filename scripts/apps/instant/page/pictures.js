// The pictures of a screen. The engine cannot load anything, so it names each
// one that it lacks. This brings it and has the screen drawn again. Pictures of
// the app come from beside its source, others from the web.
const largest = 2000; // pixels on the long side. A smaller picture keeps its size.
const most = 120; // for one phone, as each stays in memory

// A picture from the web, as a PNG that the engine reads like a file of the app.
// The address comes from the app's code or data. A server that does not let
// other sites read its pictures says no, and the placeholder stays.
export async function readWeb(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(20000),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'force-cache',
  });
  if (!response.ok) throw Error('The server answered ' + response.status);
  const blob = await response.blob();
  const picture = await createImageBitmap(blob).catch(async () => {
    // An SVG has to go through an image element.
    const image = new Image();
    image.src = URL.createObjectURL(blob);
    try {
      await image.decode();
      return image;
    } finally {
      URL.revokeObjectURL(image.src);
    }
  });
  const scale = Math.min(1, largest / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close?.();
  const png = await new Promise((next) => canvas.toBlob(next, 'image/png'));
  return new Uint8Array(await png.arrayBuffer());
}

// `wanted` gives [key, read] for each picture that the engine lacks, where `read`
// brings its files. `add` puts files in the engine, or returns false to be asked
// again, as during a touch.
export function createPictures(wanted, add) {
  const asked = new Set();
  let ready = {},
    arrived = 0,
    reading = 0,
    timer;
  const done = (count) => {
    reading -= count;
    if (!reading) delete document.documentElement.dataset.pictures;
  };
  // Pictures that arrive together are drawn together.
  const soon = () => {
    timer ??= setTimeout(() => {
      timer = undefined;
      if (add(ready) === false) return soon();
      ready = {};
      done(arrived);
      arrived = 0;
    }, 150);
  };
  return () => {
    for (const [key, read] of wanted()) {
      if (asked.has(key) || asked.size >= most) continue;
      asked.add(key);
      reading++;
      document.documentElement.dataset.pictures = 'loading';
      read().then(
        (files) => {
          Object.assign(ready, files);
          arrived++;
          soon();
        },
        () => done(1),
      );
    }
  };
}
