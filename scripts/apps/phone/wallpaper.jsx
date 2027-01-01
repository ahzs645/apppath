import React, { useEffect, useState } from 'react';
import { paintScene } from '../system/scene.js';
import { listPhotos, photoURL } from '../system/photos.js';
import { caseColours } from './options.js';
import { set, useStore } from './state.js';

const drawn = new Map();
/** A scene as a small picture, drawn the first time that it is asked for. */
export function sceneURL(kind, width = 402, height = 874) {
  const key = [kind, width].join();
  if (!drawn.has(key)) {
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    paintScene(canvas.getContext('2d'), width, height, { kind, seed: 3, time: 0 });
    drawn.set(key, canvas.toDataURL('image/jpeg', 0.9));
  }
  return drawn.get(key);
}
/** The main colour of a wallpaper, as the hue and strength that Customize has. */
async function wallpaperColour(url) {
  const picture = Object.assign(new Image(), { src: url });
  await picture.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, 0, 0, 1, 1);
  return lookOfColour(context.getImageData(0, 0, 1, 1).data);
}
const partsOf = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
export const lookOfHex = (hex) => lookOfColour(partsOf(hex));
function lookOfColour([r, g, b]) {
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
  const range = most - least;
  const sixth = !range
    ? 0
    : most === r
      ? ((g - b) / range + 6) % 6
      : most === g
        ? (b - r) / range + 2
        : (r - g) / range + 4;
  // A grey has little colour to give.
  return { hue: Math.round(sixth * 60), strength: Math.round(25 + 75 * (most ? range / most : 0)) };
}
export function Wallpaper() {
  const { wallpaper, look, case: shell } = useStore();
  const [url, setURL] = useState();
  useEffect(() => {
    let gone;
    if (!wallpaper.startsWith('photo:')) return setURL(sceneURL(wallpaper, 804, 1748));
    listPhotos().then((photos) => {
      const photo = photos.find(({ id }) => 'photo:' + id === wallpaper);
      if (!gone) setURL(photo ? photoURL(photo) : sceneURL('dusk', 804, 1748));
    });
    return () => (gone = true);
  }, [wallpaper]);
  // A tinted home screen goes with the wallpaper or the case when one of them changes.
  const from = look.style === 'tinted' ? look.from : undefined;
  useEffect(() => {
    if (!['case', 'wallpaper'].includes(from) || !url) return;
    let gone;
    const ready = from === 'case' ? Promise.resolve(lookOfHex(caseColours[shell])) : wallpaperColour(url);
    ready.then(
      (next) => gone || set((state) => ({ look: { ...state.look, ...next } })),
      () => {},
    );
    return () => (gone = true);
  }, [from, shell, url]);
  return <div className="ph-wallpaper" style={url && { backgroundImage: `url("${url}")` }} />;
}
