// The TV or the watch as a solid that you turn, with the app still running on it. WebGL
// draws the body over the app and leaves an opening where the screen is. The app lies behind
// it on the same plane. ../views/solid.js does the same for the phones.
import {
  Box3,
  BoxGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoBlending,
  PerspectiveCamera,
  PMREMGenerator,
  Raycaster,
  Scene,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { watchBody } from './watch.js';

export const looks = { front: [0, 0], angle: [-32, 12], side: [-72, 8], back: [200, 10] };
const radians = (degrees) => (degrees * Math.PI) / 180;
// Two pixels a point, at 326 pixels an inch.
const pointsInMillimetre = 326 / 25.4 / 2;

function rounded(width, height, r) {
  const [x, y] = [width / 2, height / 2];
  const shape = new Shape().moveTo(-x + r, y).lineTo(x - r, y);
  if (r) shape.absarc(x - r, y - r, r, Math.PI / 2, 0, true);
  shape.lineTo(x, -y + r);
  if (r) shape.absarc(x - r, -y + r, r, 0, -Math.PI / 2, true);
  shape.lineTo(-x + r, -y);
  if (r) shape.absarc(-x + r, -y + r, r, -Math.PI / 2, -Math.PI, true);
  shape.lineTo(-x, y - r);
  if (r) shape.absarc(-x + r, y - r, r, Math.PI, Math.PI / 2, true);
  return shape;
}

// A plain TV of AppPath's own: a thin panel, a box behind its lower half and a stand.
function tvBody([w, h]) {
  const model = new Group();
  const dark = new MeshStandardMaterial({ color: '#1b1b1e', roughness: 0.5, metalness: 0.4 });
  const metal = new MeshStandardMaterial({ color: '#8b8b91', roughness: 0.35, metalness: 0.8 });
  const plate = (shape, depth, material, x, y, z) => {
    const bevel = { bevelSize: 3, bevelThickness: 3, bevelSegments: 3 };
    const mesh = new Mesh(new ExtrudeGeometry(shape, { depth, curveSegments: 16, ...bevel }), material);
    mesh.position.set(x, y, z);
    model.add(mesh);
    return mesh;
  };
  plate(rounded(w + 22, h + 22, 12), 20, dark, 0, 0, -24);
  plate(rounded(w * 0.6, h * 0.42, 20), 62, dark, 0, -h * 0.22, -90);
  const neck = new Mesh(new BoxGeometry(150, 120, 24), metal);
  neck.position.set(0, -h / 2 - 50, -62);
  model.add(neck);
  plate(rounded(620, 300, 30), 8, metal, 0, -h / 2 - 118, -60).rotation.x = -Math.PI / 2;
  return { model };
}

export function createSolid({ stage, glass, device, reduced, turn }) {
  const [w, h] = device.size;
  const tv = !device.case;
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0, 0);
  const canvas = renderer.domElement;
  canvas.className = 'solid';
  canvas.setAttribute('aria-hidden', 'true');
  const scene = new Scene();
  const maker = new PMREMGenerator(renderer);
  scene.environment = maker.fromScene(new RoomEnvironment(), 0.04).texture;
  maker.dispose();
  scene.add(new HemisphereLight('#ffffff', '#8d9096', 1.1));
  const lamp = new DirectionalLight('#fff8ec', 1.7);
  lamp.position.set(-0.4, 0.7, 1);
  scene.add(lamp);

  // What is drawn, in points, and how far the eye is.
  const { model, wheel } = tv
    ? tvBody(device.size)
    : watchBody({ size: device.case, ultra: device.ultra, colour: device.ultra ? '#b8b0a4' : '#8f9095' });
  if (!tv) model.scale.setScalar(pointsInMillimetre);
  const turned = new Group();
  turned.add(model);
  // It turns about the middle of its depth.
  const middle = tv ? 40 : 24 * pointsInMillimetre;
  model.position.z = middle;
  // Clears what is drawn, so the app behind it shows.
  const open = new MeshBasicMaterial({ color: 0, transparent: true, opacity: 0, blending: NoBlending });
  const opening = new Mesh(new ShapeGeometry(rounded(w, h, device.corner), 24), open);
  opening.position.z = middle + (tv ? 2 : 0.6);
  turned.add(opening);
  scene.add(turned);
  // The corners of all of it, to see how much room it needs as it turns.
  const box = new Box3().setFromObject(turned);
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
    (i) =>
      new Vector3(box[i & 1 ? 'max' : 'min'].x, box[i & 2 ? 'max' : 'min'].y, box[i & 4 ? 'max' : 'min'].z),
  );
  const distance = Math.max(w, h) * 6;
  const camera = new PerspectiveCamera(30, 1, distance / 5, distance * 3);
  camera.position.z = distance;

  let yaw = 0,
    pitch = 0,
    toApp,
    frame;
  function draw() {
    frame = undefined;
    const { clientWidth: width, clientHeight: height } = stage;
    if (!width || !height || !canvas.isConnected) return;
    const ratio = Math.min(2, devicePixelRatio);
    if (canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio)) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height);
    }
    turned.rotation.set(radians(pitch), radians(yaw), 0);
    const seen = new Box3();
    for (const corner of corners) {
      const point = corner.clone().applyEuler(turned.rotation);
      // What is nearer to the eye looks larger.
      seen.expandByPoint(point.multiplyScalar(distance / (distance - point.z)).setZ(0));
    }
    const need = seen.getSize(new Vector3()).multiplyScalar(1.04);
    const zoom = Math.min(tv ? 1 : 2, width / need.x, height / need.y);
    // All of it is in the middle, whichever way it is turned.
    turned.position.copy(seen.getCenter(new Vector3()).negate());
    camera.aspect = width / height;
    camera.fov = (2 * Math.atan(height / 2 / zoom / distance) * 180) / Math.PI;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    scene.updateMatrixWorld(true);
    renderer.render(scene, camera);

    // The same camera as a CSS matrix lays the app on its plane.
    const at = (x, y) => new Vector3(x - w / 2, h / 2 - y, middle).applyMatrix4(turned.matrixWorld);
    const origin = at(0, 0),
      u = at(1, 0).sub(origin),
      v = at(0, 1).sub(origin);
    const all = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
    const through = ({ x, y, z }, one) => {
      const row = (i) => all[i] * x + all[4 + i] * y + all[8 + i] * z + all[12 + i] * one;
      const depth = row(3);
      return [((row(0) + depth) * width) / 2, ((depth - row(1)) * height) / 2, depth];
    };
    const [a, b, c] = [through(u, 0), through(v, 0), through(origin, 1)];
    const matrix = [a[0], a[1], 0, a[2], b[0], b[1], 0, b[2], 0, 0, c[2], 0, c[0], c[1], 0, c[2]];
    glass.style.transform = `matrix3d(${matrix.map((n) => +(n / c[2]).toFixed(9)).join()})`;
    // From behind there is no screen.
    const facing = u.clone().cross(v).negate().dot(origin.clone().sub(camera.position)) < 0;
    glass.style.visibility = facing ? '' : 'hidden';
    opening.visible = facing;
    // The other way, for a touch.
    toApp = (clientX, clientY) => {
      const box = stage.getBoundingClientRect();
      const [x, y] = [clientX - box.left, clientY - box.top];
      const p = [a[0] - x * a[2], b[0] - x * b[2], x * c[2] - c[0]];
      const q = [a[1] - y * a[2], b[1] - y * b[2], y * c[2] - c[1]];
      const whole = p[0] * q[1] - p[1] * q[0];
      return [(p[2] * q[1] - p[1] * q[2]) / whole, (p[0] * q[2] - p[2] * q[0]) / whole];
    };
  }
  const redraw = () => (frame ??= requestAnimationFrame(draw));

  let going;
  function swing(toYaw, toPitch) {
    yaw = ((((toYaw + 180) % 360) + 360) % 360) - 180;
    pitch = Math.max(-70, Math.min(70, toPitch));
    redraw();
  }
  function look(name, sudden) {
    cancelAnimationFrame(going);
    const [toYaw, toPitch] = looks[name];
    if (sudden || reduced()) return swing(toYaw, toPitch);
    const from = [yaw, pitch];
    const began = performance.now();
    const way = ((((toYaw - yaw + 180) % 360) + 360) % 360) - 180;
    const next = (now) => {
      const part = Math.max(0, Math.min(1, (now - began) / 600));
      const smooth = part * part * (3 - 2 * part);
      swing(from[0] + way * smooth, from[1] + (toPitch - from[1]) * smooth);
      if (part < 1) going = requestAnimationFrame(next);
    };
    going = requestAnimationFrame(next);
  }

  // Drag the body, or beside it, to turn it. A drag from the crown turns the crown.
  let start;
  const ray = new Raycaster();
  const onCrown = ({ clientX, clientY }) => {
    if (!wheel) return false;
    const box = stage.getBoundingClientRect();
    const at = [((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2];
    ray.setFromCamera(new Vector2(...at), camera);
    const [first] = ray.intersectObjects([model, opening], true);
    return first?.object.parent === wheel;
  };
  const listeners = {
    pointerdown(event) {
      if (event.button || !event.isPrimary || glass.contains(event.target)) return;
      cancelAnimationFrame(going);
      start = { x: event.clientX, y: event.clientY, yaw, pitch, crown: onCrown(event) };
      stage.setPointerCapture(event.pointerId);
    },
    pointermove(event) {
      if (!start) return void (stage.style.cursor = onCrown(event) ? 'ns-resize' : '');
      const { clientX, clientY } = event;
      if (start.crown) {
        turn((start.y - clientY) * 1.5);
        start.y = clientY;
      } else swing(start.yaw + (clientX - start.x) * 0.4, start.pitch + (clientY - start.y) * 0.3);
    },
    pointerup: () => (start = undefined),
    pointercancel: () => (start = undefined),
  };
  const watcher = new ResizeObserver(redraw);
  stage.append(canvas);
  stage.dataset.solid = '';
  for (const [name, listener] of Object.entries(listeners)) stage.addEventListener(name, listener);
  watcher.observe(stage);
  return {
    look,
    place: (x, y) => toApp?.(x, y),
    get view() {
      return [Math.round(yaw), Math.round(pitch)];
    },
    /** The crown turns with what it does. */
    spin(by) {
      if (!wheel) return;
      wheel.rotation.z = by / 60;
      redraw();
    },
    remove() {
      cancelAnimationFrame(going);
      cancelAnimationFrame(frame);
      watcher.disconnect();
      for (const [name, listener] of Object.entries(listeners)) stage.removeEventListener(name, listener);
      canvas.remove();
      renderer.dispose();
      renderer.forceContextLoss();
      delete stage.dataset.solid;
      stage.style.cursor = glass.style.transform = glass.style.visibility = '';
    },
  };
}
