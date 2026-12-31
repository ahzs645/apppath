// What the sample camera sees and the sample photos show. All of it is drawn here,
// so no picture of anybody else is needed. `time` is in seconds.
const kinds = {
  hills: { sky: ['#6fb2e8', '#d9ecf7'], land: ['#8fb3a1', '#5d8f6c', '#33653f'], sun: '#fff6d8' },
  dusk: { sky: ['#3a3f77', '#f08a5d'], land: ['#80577c', '#4d3a63', '#241f3d'], sun: '#ffd9a0' },
  night: {
    sky: ['#070b1e', '#25365f'],
    land: ['#1f2c4d', '#141d36', '#0a0f1f'],
    sun: '#eef2ff',
    stars: true,
  },
  lake: { sky: ['#4f94c9', '#e5f0ee'], land: ['#7e9db0', '#466f7f'], sun: '#ffffff', water: '#3f7f9e' },
  snow: {
    sky: ['#9fb9d6', '#eef3f8'],
    land: ['#e8eef5', '#cfdbe8', '#f8fbff'],
    sun: '#ffffff',
    trees: '#41586a',
  },
  desert: {
    sky: ['#5aa7cf', '#fbe3bd'],
    land: ['#e0a368', '#c77f4c', '#97562f'],
    sun: '#fffbe6',
    bare: true,
  },
  autumn: {
    sky: ['#7fa9c4', '#f2e6d0'],
    land: ['#c69a52', '#b5652d', '#6d3b20'],
    sun: '#fff2cf',
    trees: '#8f3f1c',
  },
  coast: { sky: ['#58b3dd', '#dff3f5'], land: ['#a9c6b0', '#d9c08c'], sun: '#fffdf0', water: '#2c8fb0' },
};
export const sceneNames = Object.keys(kinds);

const noise = (seed) => {
  let n = seed * 9301 + 49297;
  return () => (n = (n * 9301 + 49297) % 233280) / 233280;
};
const ridge = (seed, x) =>
  Math.sin(x * 2.1 + seed) * 0.5 + Math.sin(x * 4.7 + seed * 2.3) * 0.28 + Math.sin(x * 11 + seed * 5) * 0.09;

export function paintScene(context, width, height, { kind = 'hills', seed = 1, time = 0 } = {}) {
  const look = kinds[kind] || kinds.hills;
  const random = noise(seed);
  const sky = context.createLinearGradient(0, 0, 0, height * 0.65);
  sky.addColorStop(0, look.sky[0]);
  sky.addColorStop(1, look.sky[1]);
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);
  if (look.stars) {
    context.fillStyle = '#fff';
    for (let i = 0; i < 90; i++) {
      context.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(time * 0.9 + i));
      context.fillRect(random() * width, random() * height * 0.5, width / 420, width / 420);
    }
    context.globalAlpha = 1;
  }
  const sunX = width * (0.22 + random() * 0.55);
  const sunY = height * (0.14 + random() * 0.12);
  const glow = context.createRadialGradient(sunX, sunY, 0, sunX, sunY, width * 0.42);
  glow.addColorStop(0, look.sun);
  glow.addColorStop(0.13, look.sun + 'dd');
  glow.addColorStop(0.17, look.sun + '55');
  glow.addColorStop(1, look.sun + '00');
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height * 0.8);
  if (!look.stars) {
    context.fillStyle = 'rgb(255 255 255 / .55)';
    for (let i = 0; i < 4; i++) {
      const across = ((random() + (time * (0.004 + 0.002 * i)) / 1) % 1.3) * width - width * 0.15;
      const up = height * (0.08 + random() * 0.22);
      const size = width * (0.05 + random() * 0.05);
      context.beginPath();
      for (const [dx, dy, r] of [
        [-1.2, 0.2, 0.6],
        [-0.4, -0.15, 0.85],
        [0.5, -0.05, 0.75],
        [1.3, 0.22, 0.55],
      ])
        context.ellipse(across + dx * size, up + dy * size, size * r, size * r * 0.55, 0, 0, 7);
      context.fill();
    }
  }
  // The camera is in a hand, so near things move a little more than far ones.
  const sway = Math.sin(time * 0.7) * 0.012;
  look.land.forEach((colour, layer) => {
    const base = 0.46 + layer * 0.15;
    const top = (x) =>
      height * (base - (0.085 - layer * 0.014) * ridge(seed * 3 + layer * 7, x / width + sway * (layer + 1)));
    context.fillStyle = colour;
    context.beginPath();
    context.moveTo(0, height);
    for (let x = 0; x <= width; x += width / 90) context.lineTo(x, top(x));
    context.lineTo(width, height);
    context.fill();
    if (look.bare || layer === 0) return;
    context.fillStyle = look.trees || (look.stars ? '#070b16' : '#1f4a30');
    const last = layer === look.land.length - 1;
    for (let i = 0; i < (last ? 16 : 34); i++) {
      const x = random() * width;
      const size = height * (last ? 0.07 + random() * 0.06 : 0.022 + random() * 0.02);
      const lean = Math.sin(time * 1.4 + i) * size * 0.02;
      const y = top(x) + size * 0.25;
      context.beginPath();
      for (let part = 0; part < 3; part++) {
        const at = y - size * 0.26 * part;
        const wide = size * (0.24 - part * 0.055);
        context.moveTo(x - wide, at);
        context.lineTo(x + lean * part, at - size * 0.48);
        context.lineTo(x + wide, at);
      }
      context.fill();
    }
  });
  if (look.water) {
    const line = height * 0.66;
    const water = context.createLinearGradient(0, line, 0, height);
    water.addColorStop(0, look.sky[1]);
    water.addColorStop(0.18, look.water);
    water.addColorStop(1, '#123c4f');
    context.fillStyle = water;
    context.fillRect(0, line, width, height - line);
    context.strokeStyle = 'rgb(255 255 255 / .3)';
    context.lineWidth = width / 500;
    for (let i = 0; i < 26; i++) {
      const y = line + (height - line) * (i / 26) ** 1.4 + 4;
      const x = ((random() + time * 0.01) % 1) * width;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + width * (0.04 + random() * 0.12), y);
      context.stroke();
    }
  }
}

// The front camera: somebody made of a few shapes, who breathes and blinks.
export function paintFace(context, width, height, { time = 0 } = {}) {
  const wall = context.createLinearGradient(0, 0, width, height);
  wall.addColorStop(0, '#c9d6df');
  wall.addColorStop(1, '#8fa3b1');
  context.fillStyle = wall;
  context.fillRect(0, 0, width, height);
  const x = width * (0.5 + 0.012 * Math.sin(time * 0.8));
  const y = height * (0.46 + 0.006 * Math.sin(time * 1.7));
  const r = Math.min(width * 0.24, height * 0.2);
  const oval = (dx, dy, wide, high, colour) => {
    context.fillStyle = colour;
    context.beginPath();
    context.ellipse(x + dx * r, y + dy * r, wide * r, high * r, 0, 0, 7);
    context.fill();
  };
  oval(0, 2.9, 2, 1.5, '#2f6f73');
  oval(0, 1.35, 0.42, 0.6, '#b97f5a');
  oval(0, -0.28, 1.12, 1.22, '#2b1d17');
  oval(0, 0, 0.94, 1.18, '#d59b74');
  oval(0, -0.86, 0.9, 0.42, '#2b1d17');
  const open = time % 4.2 > 0.14 ? 0.12 : 0.015;
  for (const side of [-1, 1]) {
    oval(side * 0.36, -0.06, 0.17, open, '#fff');
    oval(side * 0.36, -0.06, 0.08, Math.min(open, 0.09), '#30211a');
    oval(side * 0.36, -0.3, 0.2, 0.035, '#2b1d17');
  }
  context.strokeStyle = '#8d4b3a';
  context.lineWidth = r * 0.06;
  context.lineCap = 'round';
  context.beginPath();
  context.arc(x, y + r * 0.38, r * 0.3, 0.25, Math.PI - 0.25);
  context.stroke();
}
