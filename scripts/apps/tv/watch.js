// The body of a watch in 3D, in millimetres, with the middle of its screen at 0, 0, 0.
// Adapted from https://github.com/zhuba-Ahhh/threejs-iphone-18 (MIT, © 2026 zhuba-Ahhh). See
// ../licenses/threejs-iphone-18.txt. It is built from sizes alone: no model file, no
// picture and no logo. What is on the screen and on the back was left out.
import {
  BufferGeometry,
  CubicBezierCurve3,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three';

const surface = (color, roughness, metalness = 0) =>
  new MeshStandardMaterial({ color, roughness, metalness });
function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function group(parent, x = 0, y = 0, z = 0) {
  const node = new Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}
function shape(positions, indices, normals) {
  const geometry = new BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  if (normals) geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  else geometry.computeVertexNormals();
  return geometry;
}
const signed = (n, power) => Math.sign(n) * Math.abs(n) ** power;
const disc = (radius, depth) => new CylinderGeometry(radius, radius, depth, 64).rotateX(Math.PI / 2);

/** A slab with round corners and round edges. Its rings of points share one smooth edge. */
function slab(width, height, depth, radius, bevel, lower = bevel) {
  const positions = [],
    normals = [],
    indices = [];
  const steps = Math.min(20, Math.max(6, Math.ceil(6 * Math.sqrt(radius))));
  const count = 4 * (steps + 1);
  const quarter = Math.PI / 2;
  // Corners that start more softly than a part of a circle.
  const curve = Math.min(width, height) > 2 * radius ? 0.82 : 1;
  for (const side of [-1, 1]) {
    const edge = side < 0 ? lower : bevel;
    const rows = Math.min(6, Math.max(2, Math.ceil(5 * Math.sqrt(edge))));
    for (let row = 0; row <= rows; row++) {
      const angle = (row / rows - (side < 0 ? 1 : 0)) * quarter;
      const r = radius - edge * (1 - Math.cos(angle));
      const z = side * (depth / 2 - edge) + edge * Math.sin(angle);
      const start = positions.length / 3;
      for (let i = 0; i < count; i++) {
        const corner = Math.floor(i / (steps + 1));
        const a = (corner + (i % (steps + 1)) / steps) * quarter;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        positions.push(
          (corner === 0 || corner === 3 ? 1 : -1) * (width / 2 - radius) + r * signed(c, curve),
          (corner < 2 ? 1 : -1) * (height / 2 - radius) + r * signed(s, curve),
          z,
        );
        const [nx, ny] = [signed(c, 2 - curve), signed(s, 2 - curve)];
        const scale = Math.cos(angle) / Math.hypot(nx, ny);
        normals.push(nx * scale, ny * scale, Math.sin(angle));
        if (!start) continue;
        const here = start + i,
          next = start + ((i + 1) % count);
        indices.push(here - count, next - count, here, next - count, next, here);
      }
    }
  }
  const last = positions.length / 3 - count;
  for (let i = 1; i < count - 1; i++) indices.push(0, i + 1, i, last, last + i, last + i + 1);
  return shape(positions, indices, normals);
}

/** A skin over rings of points: `u` goes round a ring and `v` from one ring to the next. */
function sweep(columns, rows, point) {
  const positions = [],
    indices = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i < columns; i++) {
      positions.push(...point(i / columns, j / rows));
      if (j === rows) continue;
      const a = j * columns + i,
        next = j * columns + ((i + 1) % columns);
      indices.push(a, next, a + columns, a + columns, next, next + columns);
    }
  return shape(positions, indices);
}

function crown(parent, metal, dark, radius, length, ultra) {
  const wheel = group(parent);
  const count = ultra ? 24 : 68;
  const depth = ultra ? 0.31 : 0.1;
  // [radius, height, how deep the grooves are]
  const profile = [
    [0, 0.08, 0],
    [radius - 0.36, 0.08, 0],
    [radius - 0.09, 0.23, 0.6],
    [radius, 0.52, 1],
    [radius, length - 0.52, 1],
    [radius - 0.09, length - 0.22, 0.81],
    [radius - 0.32, length - 0.08, 0.29],
    [radius - 0.62, length, 0],
    [0, length, 0],
  ];
  const grooves = sweep(count * (ultra ? 8 : 4), profile.length - 1, (u, v) => {
    const a = 2 * Math.PI * u;
    const [r, z, scale] = profile[Math.round(v * (profile.length - 1))];
    const size = r - depth * scale * (0.5 + 0.5 * Math.cos(count * a));
    return [size * Math.cos(a), size * Math.sin(a), z];
  });
  add(wheel, grooves, metal);
  add(wheel, disc(radius * 0.81, 0.07), ultra ? surface('#ff6417', 0.35) : dark, 0, 0, length - 0.015);
  add(wheel, disc(radius * (ultra ? 0.7 : 0.77), 0.06), metal, 0, 0, length + 0.012);
  return wheel;
}

function strap(parent, height, ultra, metal) {
  const rubber = surface(ultra ? '#31405c' : '#2b2b30', 0.72, 0.02);
  const width = ultra ? 23 : height < 44 ? 20 : 22;
  const reach = height < 44 ? 54 : 59;
  const thick = ultra ? 1.8 : 1.28;
  const path = new CubicBezierCurve3(
    new Vector3(0, height / 2 - 2, -1.1),
    new Vector3(0, height / 2 + 19, -10),
    new Vector3(0, height / 2 + 18, -reach),
    new Vector3(0, 0, -reach),
  );
  const p = new Vector3(),
    t = new Vector3();
  const loop = sweep(48, ultra ? 200 : 64, (u, v) => {
    if (!u) {
      path.getPointAt(v, p);
      path.getTangentAt(v, t);
    }
    const a = 2 * Math.PI * u;
    // It is wider where it meets the case.
    const flare = (ultra ? 2.4 : 4.5) * Math.max(0, 1 - 7 * v) ** 2;
    const r = ultra ? 1.83 + 0.56 * Math.cos(2 * Math.PI * 14 * v) : thick;
    const z = -r * signed(Math.sin(a), 0.7);
    return [(width / 2 + flare) * signed(Math.cos(a), 0.19), p.y - t.z * z, p.z + t.y * z];
  });
  for (const side of [-1, 1]) add(parent, loop, rubber).scale.y = side;
  add(parent, slab(width + 0.3, 18, 1.9, 6.2, 0.9), rubber, 0, 0, -reach - thick - 0.6);
  add(parent, disc(3.95, 0.57), metal, 0, 0, -reach - thick - 1.7);
}

/** `size` is the case's width, height and thickness in millimetres. */
export function watchBody({ size: [w, h, t], ultra, colour }) {
  const model = new Group();
  const metal = surface(colour, ultra ? 0.44 : 0.35, 0.74);
  const dark = surface('#121116', 0.5, 0.14);
  const glass = surface('#050509', 0.14, 0.16);
  const head = group(model, 0, 0, -t / 2);
  const r = w * (ultra ? 0.305 : 0.316);
  // The glass lies on the case, and is flat on an Ultra.
  const lip = ultra ? 0.48 : 2.66;
  const border = ultra ? 3.8 : 0.5;
  add(head, slab(w, h, t - lip, r, ultra ? 1.75 : 1.12, ultra ? 1.93 : 3.36), metal, 0, 0, -lip / 2);
  const cover = slab(w - border, h - border, lip + 0.4, r - border / 2, ultra ? 0.31 : 2.92, 0.09);
  add(head, cover, glass, 0, 0, t / 2 - (lip + 0.4) / 2 - 0.02);
  const right = group(head, w / 2, 0, -0.42);
  right.rotation.y = Math.PI / 2;
  const at = h * 0.184;
  if (ultra) {
    add(right, slab(8.53, 29.8, 2.57, 4.25, 1.14), metal, 0, -0.17, 0.52);
    add(right, slab(9.1, 12.4, 3.36, 4.54, 1.29), metal, 0, at, 0.75);
    const left = group(head, -w / 2, 0, -0.42);
    left.rotation.y = -Math.PI / 2;
    add(left, slab(4.4, 13.5, 0.29, 2.19, 0.12), dark, 0, -3.5);
    add(left, slab(3.96, 13, 0.82, 1.97, 0.28), surface('#f85807', 0.29, 0.46), 0, -3.5, 0.22);
  }
  const wheel = crown(right, metal, dark, ultra ? 4.97 : 3.7, 2.5, ultra);
  wheel.position.set(0, at, ultra ? 2.18 : 0);
  const base = ultra ? 1.8 : 0;
  add(right, slab(3.54, 13.5, 0.19, 1.76, 0.07), dark, 0, -7.46, base);
  add(right, slab(3.17, 13.05, 0.52, 1.57, 0.18), metal, 0, -7.46, base + 0.14);
  // The sensors are behind a round window on the back.
  const back = group(head, 0, 0, -t / 2);
  add(back, disc(13.3, 0.5), dark, 0, 0, -0.1);
  add(back, disc(11.4, 1.2), glass, 0, 0, -0.1);
  strap(group(model, 0, 0, -t / 2), h, ultra, metal);
  return { model, wheel };
}
