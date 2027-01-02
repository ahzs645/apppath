// The 3D bodies of the phones, the TV and the watches, for the two pages that turn them. The
// models and the code that loads them are Devicer, which is in vendor/devicer.
import { genericPhone, genericTv, loadDevice } from '../../../vendor/devicer/src/index.js';
export { light } from '../../../vendor/devicer/src/light.js';
import models from './models.json';

// Android's dp and the TV's width, in millimetres.
const dp = 25.4 / 160;
// What an Android phone has on its right side: [name, up from the middle, length], in dp.
const sides = [
  ['volume', 210, 120],
  ['side', 95, 60],
];

/**
 * The body of a device by its name here, and how many points a millimetre of it is. `size` and
 * `corner` are the screen's, in points.
 */
export async function loadBody(id, { size: [width, height], corner }) {
  const model = Object.hasOwn(models, id) && models[id];
  let body;
  // A page's code is in lab/views or lab/tv, and the models are in lab/devices.
  if (model) body = await loadDevice(new URL(`../devices/${model}.glb`, import.meta.url));
  else if (id === 'apple-tv') body = genericTv();
  else
    body = genericPhone({
      screen: { width: width * dp, height: height * dp, corner: corner * dp },
      buttons: sides.map(([name, y, length]) => ({ name, edge: 'right', y: y * dp, length: length * dp })),
    });
  const scale = width / body.screens.main.width;
  body.object.scale.setScalar(scale);
  // What covers a part of the screen is drawn by the app, where the real one can hide it.
  for (const { cutout } of Object.values(body.screens)) if (cutout) cutout.visible = false;
  return { body, scale };
}
