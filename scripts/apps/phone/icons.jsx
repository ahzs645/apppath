// Icons for the phone's own apps and controls, drawn for AppPath. PGMaps and TCGer have
// their own: build.js copies the files that the two apps give to iOS.
import React from 'react';
import { useNow } from './kit.jsx';

const line = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};
const turned = (count, draw) => Array.from({ length: count }, (_, i) => draw(i, (i * 360) / count));

// Sixty marks along a square with round corners.
const marks = turned(60, (i, angle) => {
  const [x, y] = [Math.sin((angle * Math.PI) / 180), -Math.cos((angle * Math.PI) / 180)];
  const edge = 28.5 / (Math.abs(x) ** 5 + Math.abs(y) ** 5) ** 0.2;
  const long = i % 5 ? 2.6 : 4.6;
  const at = (r) => `${(32 + x * r).toFixed(2)} ${(32 + y * r).toFixed(2)}`;
  return (
    <path
      key={i}
      d={`M${at(edge)}L${at(edge - long)}`}
      stroke={i % 5 ? '#a2a2a8' : '#2c2c2e'}
      strokeWidth={i % 5 ? 0.6 : 0.9}
    />
  );
});
/** The clock's icon shows the time. */
function ClockFace() {
  const now = useNow();
  const minute = now.getMinutes() * 6;
  return (
    <>
      {marks}
      <g fill="#1c1c1e" fontSize="8.500" fontWeight="500" textAnchor="middle">
        <text x="32" y="17.500">
          12
        </text>
        <text x="50" y="35">
          3
        </text>
        <text x="32" y="53">
          6
        </text>
        <text x="14" y="35">
          9
        </text>
      </g>
      <g fill="none" stroke="#111113" strokeLinecap="round">
        <path
          d="M32 32V20"
          strokeWidth="2.800"
          transform={`rotate(${(now.getHours() % 12) * 30 + minute / 12} 32 32)`}
        />
        <path d="M32 32V11.500" strokeWidth="2.200" transform={`rotate(${minute} 32 32)`} />
      </g>
      <path
        d="M32 37V9"
        stroke="#ff9500"
        strokeWidth="1"
        strokeLinecap="round"
        transform={`rotate(${now.getSeconds() * 6} 32 32)`}
      />
      <circle cx="32" cy="32" r="1.700" fill="#ff9500" />
    </>
  );
}
const faces = {
  camera: [
    '#ececf0',
    '#b4b5be',
    <>
      <radialGradient id="face-camera-lens" cx=".42" cy=".36">
        <stop stopColor="#5f8fd6" />
        <stop offset=".38" stopColor="#1f3f7c" />
        <stop offset="1" stopColor="#060a14" />
      </radialGradient>
      <circle cx="32" cy="32" r="22.500" fill="#4b4d56" />
      <circle cx="32" cy="32" r="20.500" fill="#16171b" />
      <circle cx="32" cy="32" r="15" fill="#2c2e36" />
      <circle cx="32" cy="32" r="13" fill="url(#face-camera-lens)" />
      <ellipse cx="27" cy="26" rx="4" ry="2.600" fill="#fff" opacity=".8" transform="rotate(-40 27 26)" />
      <circle cx="37.500" cy="38" r="1.600" fill="#9cc4ff" opacity=".7" />
      <circle cx="52" cy="12" r="1.900" fill="#ffcc33" />
    </>,
  ],
  photos: [
    '#ffffff',
    '#f7f7f9',
    <g style={{ isolation: 'isolate' }}>
      {['#ff9d1e', '#f7d21c', '#9ed23a', '#3fc58a', '#3fa5f5', '#7b78e8', '#d774cf', '#fb5b50'].map(
        (fill, i) => (
          <rect
            key={fill}
            x="25"
            y="8"
            width="14"
            height="22.500"
            rx="7"
            fill={fill}
            opacity=".88"
            style={{ mixBlendMode: 'multiply' }}
            transform={`rotate(${i * 45} 32 32)`}
          />
        ),
      )}
    </g>,
  ],
  clock: ['#ffffff', '#f1f1f4', <ClockFace />],
  notes: [
    '#ffffff',
    '#f1f1f0',
    <>
      <path d="M0 0h64v17H0Z" fill="#ffd22e" />
      <path
        d="M2.500 20.500h60"
        stroke="#b9b9bf"
        strokeWidth="1.500"
        strokeDasharray="0 3.100"
        strokeLinecap="round"
      />
      <path d="M10 34h44M10 47h44" stroke="#cfcfd4" strokeWidth="1.800" strokeLinecap="round" />
    </>,
  ],
  settings: [
    '#a5a7ae',
    '#6f7178',
    <g fill="none" stroke="#e9eaee">
      <circle cx="32" cy="32" r="23.500" strokeWidth="3.600" strokeDasharray="2.200 1.4914" />
      <circle cx="32" cy="32" r="20" strokeWidth="4" />
      <circle cx="32" cy="32" r="5.500" strokeWidth="3" />
      {turned(3, (i, angle) => (
        <path key={i} d="M32 26V13" strokeWidth="3.200" transform={`rotate(${angle + 60} 32 32)`} />
      ))}
      <circle cx="32" cy="32" r="13" strokeWidth="1.200" opacity=".55" />
    </g>,
  ],
  controls: [
    '#fbfbfd',
    '#d9dae0',
    <>
      <rect x="10" y="20.500" width="44" height="23" rx="11.500" fill="#32c759" />
      <rect x="26" y="23" width="25.500" height="18" rx="9" fill="#fff" />
    </>,
  ],
  expo: [
    '#26262b',
    '#050506',
    <path
      d="M32 17 50 47q1.500 3-1.700 3-1.700 0-3-1.900L32 28 18.700 48.100q-1.300 1.900-3 1.900-3.200 0-1.700-3Z"
      fill="#fff"
    />,
  ],
  site: [
    '#ffb36b',
    '#f2643d',
    <path
      d="M18 47q0-17 14-17t14-13M18 47l-5-5m5 5 5-5M46 17l-5 5m5-5 5 5"
      fill="none"
      stroke="#fff"
      strokeWidth="4.500"
      strokeLinecap="round"
      strokeLinejoin="round"
    />,
  ],
};
// The apps with a file. iOS gives one without a dark version a dark ground, and the colour of
// its ground goes to the picture on it. TCGer says that its white icon is the dark one too.
const files = { pgmaps: { night: '#0ea5e9' }, tcger: {} };
const inColour = (hex) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  // What is light in the file stays, as solid as it was light. The red of both grounds is dark.
  return `0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 1.060 0 0 0 -.060`;
};
function FileIcon({ id }) {
  const { night } = files[id];
  const href = new URL(`./icons/${id}.png`, location.href).href;
  const picture = <image href={href} width="64" height="64" />;
  const filter = (name, hex) => (
    <filter id={`file-${id}-${name}`} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
      <feColorMatrix values={inColour(hex)} />
    </filter>
  );
  return (
    <svg className="ap-icon" data-file={id} viewBox="0 0 64 64" aria-hidden="true">
      <linearGradient id={`file-${id}-shade`} x2="0" y2="1">
        <stop offset=".450" stopOpacity="0" />
        <stop offset="1" stopOpacity=".060" />
      </linearGradient>
      <linearGradient id={`file-${id}-ground`} x2="0" y2="1">
        <stop stopColor="#2b2b2d" />
        <stop offset="1" stopColor="#111112" />
      </linearGradient>
      {filter('light', '#ffffff')}
      <g className="ap-icon-day">{picture}</g>
      {night && (
        <g className="ap-icon-night">
          {filter('night', night)}
          <rect width="64" height="64" fill={`url(#file-${id}-ground)`} />
          <g filter={`url(#file-${id}-night)`}>{picture}</g>
        </g>
      )}
      <g className="ap-icon-glass" filter={`url(#file-${id}-light)`}>
        {picture}
      </g>
      <rect width="64" height="64" fill={`url(#file-${id}-shade)`} />
    </svg>
  );
}
export const AppIcon = ({ id }) => {
  if (files[id]) return <FileIcon id={id} />;
  const [from, to, face] = faces[id] || faces.site;
  return (
    <svg className="ap-icon" viewBox="0 0 64 64" aria-hidden="true">
      <linearGradient id={'face-' + id} x2="0" y2="1">
        <stop stopColor={from} />
        <stop offset="1" stopColor={to} />
      </linearGradient>
      <rect className="ap-icon-ground" width="64" height="64" fill={`url(#face-${id})`} />
      {face}
    </svg>
  );
};

const shapes = {
  search: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13Zm4.800 11.300L20 20',
  back: 'm14.500 5-7 7 7 7',
  more: 'm9.500 5.500 6.500 6.500-6.500 6.500',
  add: 'M12 5v14M5 12h14',
  close: 'm6 6 12 12M18 6 6 18',
  done: 'm5 12.500 4.500 4.500L19 7.500',
  delete: 'M5 7h14M10 7V4.500h4V7m-7.500 0 1 12.500h9L17.500 7M10.500 11v5M13.500 11v5',
  share: 'M12 15V4m-3.500 3.500L12 4l3.500 3.500M8 10.500H6V20h12v-9.500h-2',
  plane:
    'm10.500 13-6 2v-2l6-4V5q0-1.500 1.500-1.500T13.500 5v4l6 4v2l-6-2v4l2 1.500V20L12 19l-3.500 1v-1.500l2-1.500Z',
  cloud: 'M7 18.500a4 4 0 0 1-.300-8 5.500 5.500 0 0 1 10.600 1.200A3.500 3.500 0 0 1 16.800 18.500Z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-5v1.500m0 15V21M3 12h1.500m15 0H21M5.600 5.600l1.100 1.100m10.600 10.600 1.100 1.100m0-12.800-1.100 1.100M6.700 17.300l-1.100 1.100',
  moon: 'M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10Z',
  text: 'M4 18 8.500 6 13 18M5.500 14h6M15 18l2.800-7.500 2.700 7.500m-4.500-2.500h3.500',
  bell: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15ZM10.500 20.500h3',
  person: 'M12 4a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM5 20q0-6 7-6t7 6',
  picture: 'M4 5h16v14H4Zm0 11 5-5 4 4 3-3 4 4M15.500 9.200h.100',
  hand: 'M8 13V6.500a1.500 1.500 0 0 1 3 0V11m0 0V4.700a1.500 1.500 0 0 1 3 0V11m0 0V6.500a1.500 1.500 0 0 1 3 0V15q0 5.500-5.500 5.500-3.500 0-5-3L4 13.500a1.500 1.500 0 0 1 2.500-1.500L8 13.500',
  camera:
    'M4 8q0-1.500 1.500-1.500H8L9.500 4.500h5L16 6.500h2.500Q20 6.500 20 8v9q0 1.500-1.500 1.500h-13Q4 18.500 4 17Zm8 1a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7Z',
  face: 'M4 8.500V6q0-2 2-2h2.500M15.500 4H18q2 0 2 2v2.500M4 15.500V18q0 2 2 2h2.500M15.500 20H18q2 0 2-2v-2.500M9 9.500V11m6-1.500V11m-3-1.500v3h-.700M9.500 15q2.500 1.700 5 0',
  place: 'M20 4 4 11l7 2 2 7Z',
  globe:
    'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17Zm0 0c-5 5-5 12 0 17 5-5 5-12 0-17ZM3.500 12h17',
  info: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17Zm0 7v6m0-9v.100',
  lock: 'M6.500 11h11v9h-11Zm2-0V8a3.500 3.500 0 0 1 7 0v3',
  light: 'M9 3.500h6v3L13.500 9v11h-3V9L9 6.500ZM12 12.500v2',
  clock: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17ZM12 7v5l3.500 2',
  still: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17ZM9.500 9v6m5-6v6',
  turtle: 'M12 3.500a8.500 8.500 0 1 0 8.500 8.500M12 7v5l-3 2',
  drop: 'M12 3.500c4 4.500 6 7.300 6 10.500a6 6 0 0 1-12 0c0-3.200 2-6 6-10.500Z',
  stopwatch: 'M12 6a7.300 7.300 0 1 0 0 14.600A7.300 7.300 0 0 0 12 6Zm0 3.500v4M10 3h4',
  timer:
    'M7 3.500h10M7 20.500h10M8 3.500c0 5 8 5.500 8 8.500s-8 3.500-8 8.500m8-17c0 5-8 5.500-8 8.500s8 3.500 8 8.500',
  write:
    'M19 12.500V19q0 1.500-1.500 1.500H5q-1.500 0-1.500-1.500V6.500Q3.500 5 5 5h6.500M9 15l1-3.500L18.500 3l2.500 2.500L12.500 14Z',
  pipette:
    'm13 7.500 3.500 3.500M11.500 9l-6.300 6.300-.700 4.200 4.200-.700L15 12.500M12 6.500l5.500 5.500M14 8.500l2.700-2.700a1.800 1.800 0 0 1 2.600 2.600L16.500 11',
  bellOff: 'M8.500 6.100A6 6 0 0 1 18 11v4M6 10v6.500l-1.500 1.500H16M10.500 20.500h3M4 4l16 16',
  power: 'M12 3.500V11.500M7.500 6.500a7.500 7.500 0 1 0 9 0',
  louder: 'M4 9.500h3L11.500 5.500v13L7 14.500H4ZM15 9.500a3.500 3.500 0 0 1 0 5M17.500 7a7 7 0 0 1 0 10',
  quieter: 'M6 9.500h3L13.500 5.500v13L9 14.500H6ZM17 9.500a3.500 3.500 0 0 1 0 5',
  mute: 'M4 9.500h3L11.500 5.500v13L7 14.500H4ZM15.500 9.500l5 5M20.500 9.500l-5 5',
  home: 'M4 11.500 12 4.500l8 7M6.500 10v9.500h11V10',
  apps: 'M4.500 4.500h5.500v5.500H4.500Zm9.500 0h5.500v5.500H14ZM4.500 14h5.500v5.500H4.500Zm9.500 0h5.500v5.500H14Z',
};
export const Symbol = ({ name, size = 22, width = 2 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...line} strokeWidth={width}>
    <path d={shapes[name]} />
  </svg>
);
