import React, { useEffect, useState } from 'react';
import { paintScene } from '../system/scene.js';
import { listPhotos, photoURL } from '../system/photos.js';
import { caseColours } from './options.js';
import { baseOf, canBlur, gradientOf, homeArt, hslOf, paperOf } from './paper.js';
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
async function averageOf(url) {
  const picture = Object.assign(new Image(), { src: url });
  await picture.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, 0, 0, 1, 1);
  const parts = context.getImageData(0, 0, 1, 1).data.slice(0, 3);
  return '#' + [...parts].map((n) => n.toString(16).padStart(2, '0')).join('');
}
/** A colour as the hue and strength that Customize has. */
export function lookOfHex(hex) {
  const parts = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const most = Math.max(...parts);
  // A grey has little colour to give.
  const strength = 25 + 75 * (most ? (most - Math.min(...parts)) / most : 0);
  return { hue: Math.round(hslOf(hex)[0]), strength: Math.round(strength) };
}

/** A pattern of emoji on a colour, at the size of a common phone. */
function emojiURL({ emoji, colour, style }) {
  const key = [emoji, colour, style].join();
  if (drawn.has(key)) return drawn.get(key);
  const [width, height] = [804, 1748];
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const context = canvas.getContext('2d');
  context.fillStyle = colour;
  context.fillRect(0, 0, width, height);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  // A family or a flag is one sign, although it is made of several.
  const signs = [...new Intl.Segmenter().segment(emoji)].map(({ segment }) => segment);
  let turn = 0;
  const put = (x, y, size, angle = 0) => {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.font = `${size}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    context.fillText(signs[turn++ % signs.length], 0, 0);
    context.restore();
  };
  if (style === 'rings' || style === 'spiral') {
    const [x, y] = [width / 2, height / 2];
    if (style === 'rings') {
      put(x, y, 150);
      for (let ring = 1; ring < 9; ring++)
        for (let i = 0; i < ring * 6; i++) {
          const angle = (i / (ring * 6)) * 2 * Math.PI;
          put(x + Math.sin(angle) * ring * 130, y - Math.cos(angle) * ring * 130, 96, angle);
        }
    } else
      for (let i = 1, angle = 0; i < 190; i++) {
        const far = 34 + angle * 21;
        put(x + Math.sin(angle) * far, y - Math.cos(angle) * far, 44 + far * 0.07, angle);
        angle += (62 + far * 0.1) / far;
      }
  } else {
    const step = { small: 88, medium: 128, large: 210 }[style] || 128;
    for (let row = 0; row * step < height + step; row++)
      for (let column = 0; column * step < width + step; column++) {
        const small = (row + column) % 2;
        put(
          width / 2 + (column - Math.ceil(width / step / 2)) * step,
          row * step,
          step * (small ? 0.34 : 0.78),
        );
      }
  }
  drawn.set(key, canvas.toDataURL('image/jpeg', 0.9));
  return drawn.get(key);
}
/** The address of a picture, or nothing for one that is only colours. */
export function useArtURL(art) {
  const [url, setURL] = useState();
  const { kind, photo } = art;
  useEffect(() => {
    if (kind !== 'photo') return;
    let gone;
    const read = () =>
      listPhotos().then((photos) => {
        const found = photos.find(({ id }) => id === photo);
        if (!gone) setURL(found ? photoURL(found) : sceneURL('dusk', 804, 1748));
      });
    read();
    return () => (gone = true);
  }, [kind, photo]);
  if (kind === 'photo') return url;
  if (kind === 'emoji') return emojiURL(art);
  return kind === 'scene' ? sceneURL(art.scene, 804, 1748) : undefined;
}
/** A picture as the background of an element. */
export function useArt(art) {
  const url = useArtURL(art);
  if (art.kind === 'colour') return { backgroundImage: gradientOf(art.colour, art.style) };
  return {
    backgroundImage: url && `url("${url}")`,
    // The picture gives its light, and the grey under it has no colour.
    ...(art.style === 'mono' && { backgroundColor: '#808080', backgroundBlendMode: 'luminosity' }),
  };
}
/** The colour that a picture has on the whole, as far as it is known. */
export function useMainColour(art) {
  const url = useArtURL(art);
  const [colour, set] = useState();
  useEffect(() => {
    let gone;
    if (url)
      averageOf(url).then(
        (next) => gone || set(next),
        () => {},
      );
    return () => (gone = true);
  }, [url]);
  return baseOf(art) || colour;
}
export function Wallpaper({ place }) {
  const state = useStore();
  const paper = paperOf(state);
  const home = place === 'home';
  const art = home ? homeArt(paper) : paper.art;
  const style = useArt(art);
  const main = useMainColour(art);
  const { look, case: shell } = state;
  // A tinted home screen goes with the wallpaper or the case when one of them changes.
  const from = home && look.style === 'tinted' ? look.from : undefined;
  useEffect(() => {
    const colour = from === 'case' ? caseColours[shell] : from === 'wallpaper' ? main : undefined;
    if (colour) set((now) => ({ look: { ...now.look, ...lookOfHex(colour) } }));
  }, [from, shell, main]);
  return (
    <div
      className="ph-wallpaper"
      data-blur={(home && paper.home?.blur && canBlur(paper)) || undefined}
      style={style}
    />
  );
}
