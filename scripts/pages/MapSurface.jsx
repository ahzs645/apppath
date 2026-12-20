// Browser substitute for the native MapLibre surface. Render the real bus geometry
// in map coordinates, leaving selection, tab state and persistence to Field.
import { useEffect } from 'react';
import { View } from 'react-native';
export function MapSurface({ routes, points, selected, zoom, choose }) {
  useEffect(() => {
    const screen = document.getElementById('sim-canvas');
    const host = screen.parentElement;
    const canvas = document.createElement('canvas');
    canvas.width = 1068;
    canvas.height = 654;
    canvas.setAttribute('aria-label', 'Prince George bus routes. Select a stop on the map.');
    canvas.setAttribute('role', 'img');
    Object.assign(canvas.style, {
      position: 'absolute',
      zIndex: '2',
      borderRadius: '14px',
      cursor: 'crosshair',
      width: (356 / 402) * 100 + '%',
      height: (218 / 874) * 100 + '%',
      left: (23 / 402) * 100 + '%',
      top: (144 / 874) * 100 + '%',
    });
    host.append(canvas);
    const ctx = canvas.getContext('2d');
    ctx.scale(3, 3);
    const [lon, lat] = selected?.geometry.coordinates ?? [-122.765, 53.911];
    const project = ([x, y]) => [178 + (x - lon) * 1850 * zoom, 109 - (y - lat) * 3140 * zoom];
    ctx.fillStyle = '#e3f0ed';
    ctx.fillRect(0, 0, 356, 218);
    ctx.strokeStyle = '#cddfdb';
    ctx.lineWidth = 0.5;
    for (let i = 0; i < 360; i += 24) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 218);
      ctx.moveTo(0, i);
      ctx.lineTo(356, i);
      ctx.stroke();
    }
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const f of routes.features) {
      ctx.beginPath();
      f.geometry.coordinates.forEach((point, i) => {
        const [x, y] = project(point);
        if (!i) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.lineWidth = 1.7;
      ctx.strokeStyle = f.properties.routeColor || '#217d89';
      ctx.stroke();
    }
    const targets = [];
    for (const p of points) {
      const [x, y] = project(p.geometry.coordinates);
      if (x < 0 || x > 356 || y < 0 || y > 218) continue;
      targets.push({ x, y, p });
      ctx.beginPath();
      ctx.arc(x, y, zoom === 1 ? 1.5 : 2.75, 0, Math.PI * 2);
      ctx.fillStyle = 'white';
      ctx.fill();
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = '#17576a';
      ctx.stroke();
    }
    if (selected) {
      ctx.fillStyle = '#142f4b';
      ctx.beginPath();
      ctx.arc(178, 109, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = '#18394d';
    ctx.beginPath();
    ctx.roundRect(10, 10, 129, 23, 7);
    ctx.fill();
    ctx.font = 'bold 11px sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText('PRINCE GEORGE   ' + zoom + '×', 18, 25);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.roundRect(208, 190, 140, 20, 5);
    ctx.fill();
    ctx.fillStyle = '#244758';
    ctx.font = '10px sans-serif';
    ctx.fillText('BC Transit • City of Prince George', 213, 203, 130);
    canvas.onclick = (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) * 356) / rect.width,
        y = ((e.clientY - rect.top) * 218) / rect.height;
      const d = (t) => Math.hypot(t.x - x, t.y - y);
      const nearest = targets.sort((a, b) => d(a) - d(b))[0];
      if (nearest) choose(nearest.p);
    };
    return () => canvas.remove();
  }, [routes, points, selected, zoom, choose]);
  return (
    <View
      style={{ height: 218, width: 356, backgroundColor: '#dcece9', borderRadius: 14, marginBottom: 10 }}
    />
  );
}
