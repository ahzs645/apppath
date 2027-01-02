// The phone as a solid you can turn round, with the app still running on it.
// WebGL draws only the body, on a clear layer over the app. It leaves openings
// where the lit screen is, and the app lies behind them on the same plane, so
// it can be touched as usual. The bodies are Devicer's: see ../devices/body.js.
import {
  BoxGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoBlending,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { createBend, seenAt } from './bend.js';
import { body as flat, createShades, usesCover } from './fold.js';
import { light, loadBody } from '../devices/body.js';

const distance = 3479;
export const looks = { front: [0, 0], angle: [-32, 14], side: [-68, 8], back: [205, 10] };
const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));
const smooth = (n) => n * n * (3 - 2 * n);
const radians = (degrees) => (degrees * Math.PI) / 180;

export function createSolid(stage, host, glass, reduced) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0, 0);
  const canvas = renderer.domElement;
  canvas.className = 'solid-body';
  canvas.setAttribute('aria-hidden', 'true');
  const ground = document.createElement('i');
  ground.className = 'solid-ground';
  const scene = new Scene();
  light(scene, renderer);
  const camera = new PerspectiveCamera(30, 1, 800, 9000);
  camera.position.z = distance;

  const black = new MeshStandardMaterial({ color: '#07090a', metalness: 0.2, roughness: 0.22 });
  // Clears what is drawn, so the app behind shows.
  const open = new MeshBasicMaterial({ color: 0, transparent: true, opacity: 0, blending: NoBlending });

  const model = new Group();
  const turned = new Group();
  // Turns with the half of the phone that folds.
  const leaf = new Group();
  turned.add(leaf);
  model.add(turned);
  scene.add(model);

  // The buttons of an iPhone can be pressed. Each has a larger box that is not drawn.
  const caps = [];
  const unseen = new MeshBasicMaterial({ visible: false });
  let body, scale, shown, wanted, loading;
  /** Gets the body of a device. What is on the stage stays until it is there. */
  function prepare(device, id) {
    if (wanted === id) return loading;
    wanted = id;
    loading = loadBody(id, device.screens ? device.screens.inner : device).then(
      (next) => {
        if (wanted !== id) return next.body.dispose();
        body?.dispose();
        for (const { grip } of caps) {
          grip.removeFromParent();
          grip.geometry.dispose();
        }
        caps.length = 0;
        ({ body, scale } = next);
        shown = id;
        turned.add(body.object);
        if (device.maker === 'android') return;
        for (const { name, edge, x, y, z, length } of body.buttons) {
          const grip = new Mesh(new BoxGeometry(34, length * scale + 16, 40), unseen);
          grip.position.set(x, y, z).multiplyScalar(scale);
          if (edge === 'top') grip.rotation.z = Math.PI / 2;
          turned.add(grip);
          caps.push({ name, grip, set: (down) => body.press(name, down) });
        }
      },
      (error) => {
        if (wanted === id) wanted = undefined;
        throw error;
      },
    );
    return loading;
  }

  // The app's plane: where its point u, v is in the phone's own space.
  function plane(device, angle, isTurned) {
    const cover = device.screens && usesCover(angle);
    const [w, h] = device.screens ? device.screens[cover ? 'cover' : 'inner'].size : device.size;
    // From behind, its left is where x is larger.
    const { x: across, y: up, z: deep } = body.screens[cover ? 'cover' : 'main'];
    return (u, v) => {
      const x = (isTurned ? v : u) - w / 2,
        y = isTurned ? u - h / 2 : h / 2 - v;
      return new Vector3(across * scale + (cover ? -x : x), up * scale + y, deep * scale).applyMatrix4(
        (cover ? leaf : turned).matrixWorld,
      );
    };
  }

  const bend = createBend(glass);
  const shades = createShades(glass);
  let yaw = 0,
    pitch = 0,
    // While you turn the phone, its bent half is out of focus as if it folds.
    swinging = 0,
    swung = -1000,
    handled = false,
    frameId,
    repaint = () => {};
  function settle(now) {
    frameId = undefined;
    if (!handled && now - swung > 60)
      swinging = reduced() ? 0 : Math.min(swinging, clamp(1 - (now - swung - 60) / 300));
    repaint();
    if (swinging && !handled) frameId = requestAnimationFrame(settle);
  }
  function swing(nextYaw, nextPitch) {
    yaw = ((((nextYaw + 180) % 360) + 360) % 360) - 180;
    pitch = clamp(nextPitch, -75, 75);
    swung = performance.now();
    swinging = reduced() ? 0 : Math.min(1, swinging + 0.2);
    repaint();
    frameId ??= requestAnimationFrame(settle);
  }
  let going;
  function look(name, sudden) {
    cancelAnimationFrame(going);
    const [toYaw, toPitch] = looks[name];
    if (sudden || reduced()) return swing(toYaw, toPitch);
    const from = [yaw, pitch],
      began = performance.now();
    const way = ((((toYaw - yaw + 180) % 360) + 360) % 360) - 180;
    const next = (now) => {
      const part = smooth(clamp((now - began) / 650));
      swing(from[0] + way * part, from[1] + (toPitch - from[1]) * part);
      if (part < 1) going = requestAnimationFrame(next);
    };
    going = requestAnimationFrame(next);
  }

  const ray = new Raycaster();
  let press, pressed;
  /** The button of the phone under the pointer, if it can be pressed. */
  function capAt({ clientX, clientY }) {
    if (!press || !canvas.isConnected) return;
    const { left, top, width, height } = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new Vector2(((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2),
      camera,
    );
    const hit = ray.intersectObjects(
      caps.map(({ grip }) => grip),
      false,
    )[0];
    return hit && caps.find(({ grip }) => grip === hit.object);
  }
  // Drag beside the phone, or on its body, to turn it.
  let start;
  const down = (event) => {
    if (event.button || glass.contains(event.target)) return;
    if (event.target.closest('button,a,input')) return;
    const cap = capAt(event);
    if (cap) {
      pressed = { ...cap, x: event.clientX, y: event.clientY };
      cap.set(true);
      stage.setPointerCapture(event.pointerId);
      press(cap.name, 'down');
      return repaint();
    }
    cancelAnimationFrame(going);
    start = [event.clientX, event.clientY, yaw, pitch];
    handled = true;
    stage.setPointerCapture(event.pointerId);
    stage.dataset.turning = '';
  };
  const move = (event) => {
    const { clientX, clientY } = event;
    if (pressed) {
      const [x, y] = [clientX - pressed.x, pressed.y - clientY];
      return press?.(pressed.name, 'slide', Math.abs(x) > Math.abs(y) ? x : y);
    }
    if (!start) stage.toggleAttribute('data-button', !glass.contains(event.target) && !!capAt(event));
    if (start) swing(start[2] + (clientX - start[0]) * 0.4, start[3] + (clientY - start[1]) * 0.3);
  };
  const up = () => {
    if (pressed) {
      pressed.set(false);
      press?.(pressed.name, 'up');
      pressed = undefined;
      return repaint();
    }
    if (!start) return;
    start = undefined;
    handled = false;
    swung = performance.now();
    delete stage.dataset.turning;
    frameId ??= requestAnimationFrame(settle);
  };
  const listeners = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up };
  for (const [name, listener] of Object.entries(listeners)) stage.addEventListener(name, listener);

  const local = new Matrix4();
  return {
    look,
    prepare,
    /** Whether the body of this device is there to be drawn. */
    has: (id) => shown === id,
    set repaint(next) {
      repaint = next;
    },
    /** Where a button is on the stage, for tests. */
    spot(name) {
      const { grip } = caps.find((cap) => cap.name === name);
      const { x, y } = grip.getWorldPosition(new Vector3()).project(camera);
      return [((x + 1) / 2) * canvas.clientWidth, ((1 - y) / 2) * canvas.clientHeight];
    },
    get view() {
      return [Math.round(yaw), Math.round(pitch)];
    },
    // `size` is the app's, and the stage's own size comes from its box.
    /** The names of the buttons on the body. */
    get buttons() {
      return caps.map(({ name }) => name);
    },
    draw(
      device,
      angle,
      isTurned,
      size,
      { moving = 0, still = true, level = false, room = stage.clientWidth, press: act } = {},
    ) {
      press = act;
      const folds = !!device.screens;
      const onCover = folds && usesCover(angle);
      const width = room,
        height = stage.clientHeight;
      if (!canvas.isConnected) {
        stage.append(canvas, ground);
        host.dataset.solid = '';
        stage.dataset.solid = '';
      }
      const ratio = Math.min(2, devicePixelRatio);
      if (canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio)) {
        renderer.setPixelRatio(ratio);
        renderer.setSize(width, height);
      }
      const tilt = radians(180 - angle);
      leaf.rotation.y = folds ? tilt : 0;
      turned.rotation.z = isTurned ? -Math.PI / 2 : 0;
      // The middle of the folded phone stays in the middle of the stage.
      const middle = folds
        ? [(flat.half / 4) * (1 - Math.cos(tilt)), 0, (flat.half / 4) * Math.sin(tilt)]
        : [0, 0, 0];
      const centre = new Vector3(...middle);
      turned.position.set(0, 0, 0);
      turned.updateMatrixWorld();
      turned.position.copy(centre.applyEuler(turned.rotation).negate());
      model.rotation.set(radians(pitch), radians(yaw), 0);
      body.fold(angle);
      const long = folds ? flat.half * (1 + Math.max(0.12, Math.cos(tilt))) : body.spec.body.width * scale;
      const high = body.spec.body.height * scale;
      const [across, tall] = isTurned ? [high, long] : [long, high];
      const zoom = Math.min(1, (width - 36) / (across * 1.16), (height - 40) / (tall * 1.17));
      camera.aspect = width / height;
      camera.fov = (2 * Math.atan(height / 2 / zoom / distance) * 180) / Math.PI;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      scene.updateMatrixWorld(true);

      // The openings for the screen that is lit.
      for (const [name, { meshes }] of Object.entries(body.screens))
        for (const mesh of meshes) mesh.material = (name === 'cover') === onCover ? open : black;
      renderer.render(scene, camera);
      const lowest = height / 2 + (tall / 2) * zoom * 1.06;
      Object.assign(ground.style, {
        width: across * zoom * 1.05 + 'px',
        left: (width - across * zoom * 1.05) / 2 + 'px',
        top: Math.min(height - 26, lowest) + 'px',
      });

      // Lays the app on its plane: the same camera, written as a CSS matrix.
      const at = plane(device, angle, isTurned);
      const origin = at(0, 0),
        u = at(1, 0).sub(origin),
        v = at(0, 1).sub(origin);
      const all = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
      const through = ({ x, y, z }, w) => {
        const row = (i) => all[i] * x + all[4 + i] * y + all[8 + i] * z + all[12 + i] * w;
        const depth = row(3);
        return [((row(0) + depth) * width) / 2, ((depth - row(1)) * height) / 2, depth];
      };
      const [a, b, c] = [through(u, 0), through(v, 0), through(origin, 1)];
      const n = c[2];
      const matrix = [a[0], a[1], 0, a[2], b[0], b[1], 0, b[2], 0, 0, n, 0, c[0], c[1], 0, c[2]].map(
        (x) => x / n,
      );
      host.style.transform = `matrix3d(${matrix.map((x) => +x.toFixed(9)).join()})`;
      const facing = u.clone().cross(v).negate().dot(origin.clone().sub(camera.position)) < -1;
      host.style.visibility = facing ? '' : 'hidden';

      // The other way, for a touch on the bent half.
      const toApp = (clientX, clientY) => {
        const box = stage.getBoundingClientRect();
        const [x, y] = [clientX - box.left, clientY - box.top];
        const p = [a[0] - x * a[2], b[0] - x * b[2], x * c[2] - c[0]];
        const q = [a[1] - y * a[2], b[1] - y * b[2], y * c[2] - c[1]];
        const whole = p[0] * q[1] - p[1] * q[0];
        return [(p[2] * q[1] - p[1] * q[2]) / whole, (p[0] * q[2] - p[2] * q[0]) / whole];
      };

      const blur = Math.max(moving, swinging);
      // The app is a rectangle. A little less round than the opening before it,
      // it stays behind the frame and does not stick out at the corners.
      const less = (r) => Math.max(0, r - 3);
      if (!folds || onCover) {
        const corners = folds ? device.screens.cover.corners : [device.corner];
        glass.style.clipPath = `inset(0 round ${(isTurned && folds ? [0] : corners).map((r) => less(r) + 'px').join(' ')})`;
        bend.draw({ turn: 0, eye: [0, 0, 1], sign: 1 }, size, '0', 1, 0, true);
        const away = onCover ? smooth(clamp(angle / 90)) : 0;
        shades.draw({ shade: { from: 0, to: size[isTurned ? 1 : 0] }, away, onCover }, isTurned, 1, moving);
        return;
      }
      local.copy(turned.matrixWorld).invert();
      const eye = camera.position.clone().applyMatrix4(local);
      const [w, h] = device.screens.inner.size;
      const lie = {
        turn: radians(angle),
        eye: [-eye.x, isTurned ? eye.y : -eye.y, eye.z],
        turned: isTurned,
        hinge: w / 2,
        sign: -1,
        middle: h / 2,
        toApp,
      };
      const [ex, , ez] = lie.eye;
      this.lie = lie;
      const away = angle > 179.9 ? 0 : smooth(clamp((180 - angle) / 90));
      // The bent half must face you, and not be nearly edge on.
      const seen =
        ez * Math.abs(Math.cos(lie.turn)) - ex * Math.sin(lie.turn) > distance * 0.06 &&
        ez > 1.3 * (w / 2) * Math.sin(lie.turn);
      const place = ([along, sideways]) => {
        const point = [w / 2 - along, h / 2 + sideways];
        if (isTurned) point.reverse();
        return point.map((n) => n.toFixed(1) + 'px').join(' ');
      };
      const r = less(device.corner);
      // A round corner from its middle, from one angle on for a quarter turn.
      const round = (along, across, from) =>
        Array.from({ length: 7 }, (_, i) => {
          const at = from + (i * Math.PI) / 12;
          return [along * (w / 2 - r) + r * Math.cos(at), across * (h / 2 - r) + r * Math.sin(at)];
        });
      const quarter = Math.PI / 2;
      const outline = [...round(-1, -1, 2 * quarter), [0, -h / 2]];
      if (seen)
        outline.push(
          ...[...round(1, -1, 3 * quarter), ...round(1, 1, 0)].map(([along, across]) =>
            seenAt(lie, along, across),
          ),
        );
      outline.push([0, h / 2], ...round(-1, 1, quarter));
      glass.style.clipPath = away ? `polygon(${outline.map(place).join()})` : `inset(0 round ${r}px)`;
      const corners = seen ? [seenAt(lie, w / 2, -h / 2), seenAt(lie, w / 2, h / 2)] : [[w / 2, 0]];
      const far = Math.max(...corners.map(([along]) => along));
      const side = Math.max(h / 2, ...corners.map(([, y]) => Math.abs(y))) - h / 2 + 2;
      const inset = isTurned
        ? `${w / 2 - far}px ${-side}px 50%`
        : `${-side}px 50% ${-side}px ${w / 2 - far}px`;
      const calm = still && !handled && performance.now() - swung > 60;
      const amount = away && seen && !level && (calm || blur) ? smooth(1 - blur) : 0;
      bend.draw(lie, size, inset, 1, amount, calm);
      shades.draw(
        { shade: { from: w / 2, to: w / 2 - far, room: side + 110 }, away, onCover },
        isTurned,
        1,
        blur,
      );
    },
    remove() {
      if (!canvas.isConnected) return;
      cancelAnimationFrame(going);
      cancelAnimationFrame(frameId);
      frameId = undefined;
      swinging = 0;
      canvas.remove();
      ground.remove();
      bend.remove();
      shades.remove();
      delete host.dataset.solid;
      delete stage.dataset.solid;
      stage.removeAttribute('data-button');
      host.style.transform = host.style.visibility = glass.style.clipPath = '';
    },
  };
}
