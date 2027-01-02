import { symbols } from './symbols.js';
import { glyphSource } from './controls/glyphs.jsx';
import React, { useState, useEffect, useId, useSyncExternalStore } from 'react';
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
// The symbols that somebody chose for this phone. See packs/web.js.
const look = PEACH ? undefined : globalThis.AppPathDevice?.symbolLook;
const never = () => () => {};
export const useLook = () => {
  useSyncExternalStore(look?.subscribe ?? never, () => look?.version ?? 0);
  return look;
};
const weights = ['ultraLight', 'thin', 'light', 'regular', 'medium', 'semibold', 'bold', 'heavy', 'black'];
const empty = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>';
/** A symbol of the pack, or one of AppPath's own set when the page has no drawing for it. */
function fromLook(look, systemName, name, { weight, ...options }) {
  if (!look || !systemName) return;
  options.weight = (weights.indexOf(weight) + 1 || 4) * 100;
  const chosen = look.chosen(systemName, options);
  if (chosen) return [chosen, 'pack'];
  // Apple draws nothing for a name that it does not have.
  if (look.unknown(systemName)) return [empty, 'none'];
  if (name !== 'Circle' || systemName.startsWith('circle') || glyphSource(systemName)) return;
  const usual = look.usual(systemName, options);
  return usual && [usual, 'usual'];
}
/** A symbol of the chosen pack in the colour of the text around it, or nothing. */
export function PackGlyph({ name, active, size = 25 }) {
  const look = useLook();
  const id = useId().replace(/\W/g, '') + '-';
  // The selected one is filled, if the pack has that.
  const drawn = look && ((active && look.chosen(name + '.fill', { id })) || look.chosen(name, { id }));
  if (!drawn) return null;
  return (
    <span
      data-symbol={name}
      style={{ width: size, height: size, display: 'grid' }}
      dangerouslySetInnerHTML={{ __html: drawn }}
    />
  );
}
function Icon({ name, systemName, variant, weight, type, paints, size = 20, color = '#14161a' }) {
  const [png, set] = useState();
  const fill = typeof color === 'string' && CSS.supports('color', color) ? color : '#14161a';
  const custom = variant && glyphSource(variant + '.' + systemName);
  const [packed, from] = fromLook(useLook(), systemName, name, { weight, type, paints, color: fill }) ?? [];
  const drawing = packed || custom || glyphSource(systemName) || ICON_DATA[name];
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
  if (!PEACH)
    return (
      <img
        src={src}
        alt=""
        data-symbol={systemName}
        data-icon={from ?? name}
        width={size}
        height={size}
        draggable={false}
      />
    );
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
export function SymbolView({ name, tintColor, variant, weight, type, colors, size = 19 }) {
  const key = (name?.ios ?? name ?? '').replace?.(/\.fill$/, '');
  const symbol = symbols[name?.ios ?? name] || symbols[key] || 'Circle';
  return (
    <Icon
      systemName={name?.ios ?? name}
      name={symbol}
      variant={variant ?? (weight === 'medium' ? 'medium' : undefined)}
      weight={weight}
      type={type}
      paints={colors && [colors].flat()}
      size={size}
      color={tintColor || '#136ee9'}
    />
  );
}
