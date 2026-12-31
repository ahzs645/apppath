// Icons for the phone's own apps and controls. All of them were drawn for AppPath.
import React from 'react';

const line = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};
const gear = Array.from({ length: 8 }, (_, i) => (
  <rect key={i} x="28" y="9" width="8" height="12" rx="2.5" transform={`rotate(${i * 45} 32 32)`} />
));
const faces = {
  pgmaps: [
    '#e9f3ec',
    '#bfe0cf',
    <>
      <path d="M-2 45 18 31l16 9 32-19v45H-2Z" fill="#7fc4a4" />
      <path d="M-2 21q22-2 28 14t40 13" fill="none" stroke="#5aa9e6" strokeWidth="7" />
      <path
        d="M32 13a11.500 11.500 0 0 1 11.500 11.500C43.500 34 32 46 32 46S20.500 34 20.500 24.500A11.500 11.500 0 0 1 32 13Z"
        fill="#0d6b57"
      />
      <circle cx="32" cy="24.500" r="4.600" fill="#fff" />
    </>,
  ],
  tcger: [
    '#34257a',
    '#7a4fd8',
    <>
      <rect x="15" y="17" width="24" height="33" rx="4" fill="#cfc1ff" transform="rotate(-13 27 33)" />
      <rect x="26" y="15" width="24" height="33" rx="4" fill="#fff" transform="rotate(8 38 32)" />
      <path
        d="m39.500 22 2.700 6 6.300.700-4.700 4.200 1.300 6.300-5.600-3.200-5.600 3.200 1.300-6.300-4.700-4.200 6.300-.700Z"
        fill="#7a4fd8"
        transform="rotate(8 38 32) translate(-1.500 .500)"
      />
    </>,
  ],
  camera: [
    '#e7e7ec',
    '#c9c9d1',
    <>
      <path d="M13 24q0-5 5-5h5l3-4.500h12L41 19h5q5 0 5 5v18q0 5-5 5H18q-5 0-5-5Z" fill="#3a3a40" />
      <circle cx="32" cy="32.500" r="9" fill="none" stroke="#e7e7ec" strokeWidth="3" />
      <circle cx="45" cy="25" r="1.800" fill="#ffd60a" />
    </>,
  ],
  photos: [
    '#ffffff',
    '#f3f3f6',
    <g>
      {['#ff9f0a', '#ff6b5e', '#d65bd6', '#7d7aff', '#40a9ff', '#37c8a6', '#8fd14f', '#ffd60a'].map(
        (fill, i) => (
          <ellipse
            key={fill}
            cx="32"
            cy="20"
            rx="6.500"
            ry="10"
            fill={fill}
            opacity=".86"
            transform={`rotate(${i * 45} 32 32)`}
          />
        ),
      )}
    </g>,
  ],
  clock: [
    '#1c1c1e',
    '#000000',
    <>
      <circle cx="32" cy="32" r="22" fill="#fff" />
      {Array.from({ length: 12 }, (_, i) => (
        <rect
          key={i}
          x="31.200"
          y="12.500"
          width="1.600"
          height="4.500"
          fill="#1c1c1e"
          transform={`rotate(${i * 30} 32 32)`}
        />
      ))}
      <path
        d="M32 32 23.500 26.500M32 32l9.500-9.500"
        stroke="#1c1c1e"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M32 36V17" stroke="#ff9f0a" strokeWidth="1.200" transform="rotate(200 32 32)" />
      <circle cx="32" cy="32" r="2" fill="#ff9f0a" />
    </>,
  ],
  notes: [
    '#ffffff',
    '#f4f4f0',
    <>
      <path d="M0 0h64v18H0Z" fill="#ffd34d" />
      <path d="M12 30h40M12 39h40M12 48h26" stroke="#c9c9cf" strokeWidth="2.400" strokeLinecap="round" />
    </>,
  ],
  settings: [
    '#a9adb8',
    '#6d717c',
    <g fill="#f4f5f8">
      {gear}
      <circle cx="32" cy="32" r="15.500" />
      <circle cx="32" cy="32" r="6.500" fill="#7f838e" />
    </g>,
  ],
  controls: [
    '#1f8fff',
    '#0a5fe0',
    <g>
      <rect x="13" y="15" width="38" height="14" rx="7" fill="#fff" opacity=".95" />
      <circle cx="44" cy="22" r="5" fill="#34c759" />
      <rect x="13" y="42" width="38" height="4" rx="2" fill="#fff" opacity=".6" />
      <circle cx="26" cy="44" r="7" fill="#fff" />
    </g>,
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
export const AppIcon = ({ id }) => {
  const [from, to, face] = faces[id] || faces.site;
  return (
    <svg className="ap-icon" viewBox="0 0 64 64" aria-hidden="true">
      <linearGradient id={'face-' + id} x2="0" y2="1">
        <stop stopColor={from} />
        <stop offset="1" stopColor={to} />
      </linearGradient>
      <rect width="64" height="64" fill={`url(#face-${id})`} />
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
  apps: 'M4.500 4.500h5.500v5.500H4.500Zm9.500 0h5.500v5.500H14ZM4.500 14h5.500v5.500H4.500Zm9.500 0h5.500v5.500H14Z',
};
export const Symbol = ({ name, size = 22, width = 2 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...line} strokeWidth={width}>
    <path d={shapes[name]} />
  </svg>
);
