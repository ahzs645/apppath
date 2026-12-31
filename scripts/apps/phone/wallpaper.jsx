import React, { useEffect, useState } from 'react';
import { paintScene } from '../system/scene.js';
import { listPhotos, photoURL } from '../system/photos.js';
import { useStore } from './state.js';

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
export function Wallpaper() {
  const { wallpaper } = useStore();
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
  return <div className="ph-wallpaper" style={url && { backgroundImage: `url("${url}")` }} />;
}
