import { symbols } from './symbols.js';
import { glyphSource } from './controls/glyphs.jsx';
import React, { useState, useEffect } from 'react';
import { Image as NativeImage, View } from 'react-native-web';
// Rasterize only the icon for the OpenPeach Fabric image primitive.
const cache = new Map();
function rasterize(uri) {
  if (!cache.has(uri)) {
    const img = new window.Image();
    img.src = uri;
    const task = img.decode().then(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 72;
      canvas.getContext('2d').drawImage(img, 0, 0, 72, 72);
      return canvas.toDataURL();
    });
    cache.set(uri, task);
  }
  return cache.get(uri);
}
function Icon({ name, systemName, variant, size = 20, color = '#14161a' }) {
  const [png, set] = useState();
  const fill = typeof color === 'string' && CSS.supports('color', color) ? color : '#14161a';
  const custom = variant && glyphSource(variant + '.' + systemName);
  const drawing = custom || glyphSource(systemName) || ICON_DATA[name];
  const src = 'data:image/svg+xml,' + encodeURIComponent(drawing.replaceAll('currentColor', fill));
  useEffect(() => {
    if (PEACH) {
      let live = true;
      rasterize(src).then((p) => {
        if (live) set(p);
      });
      return () => {
        live = false;
      };
    }
  }, [src]);
  if (!PEACH) return <img src={src} alt="" data-symbol={systemName} data-icon={name} width={size} height={size} draggable={false} />;
  const style = { width: size, height: size };
  return png ? (
    <NativeImage style={style} source={{ uri: png }} imageBase64={png.split(',')[1]} />
  ) : (
    <View style={style} />
  );
}
export const lucide = Object.fromEntries(
  Object.keys(ICON_DATA).map((name) => [name, (props) => <Icon {...props} name={name} />]),
);
export function SymbolView({ name, tintColor, variant, weight, size = 19 }) {
  const key = (name?.ios ?? name ?? '').replace?.(/\.fill$/, '');
  const symbol = symbols[name?.ios ?? name] || symbols[key] || 'Circle';
  return (
    <Icon
      systemName={name?.ios ?? name}
      name={symbol}
      variant={variant ?? (weight === 'medium' ? 'medium' : undefined)}
      size={size}
      color={tintColor || '#136ee9'}
    />
  );
}
