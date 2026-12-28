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
function Icon({ name, size = 20, color = '#14161a' }) {
  const [png, set] = useState();
  const fill = typeof color === 'string' && CSS.supports('color', color) ? color : '#14161a';
  const src = 'data:image/svg+xml,' + encodeURIComponent(ICON_DATA[name].replaceAll('currentColor', fill));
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
  if (!PEACH) return <img src={src} alt="" width={size} height={size} draggable={false} />;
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
const symbols = {
  safari: 'Compass',
  map: 'Map',
  'square.grid.2x2': 'Grid2x2',
  bookmark: 'Bookmark',
  magnifyingglass: 'Search',
  'square.3.layers.3d': 'Layers',
  'location.fill': 'LocateFixed',
  location: 'LocateFixed',
  plus: 'Plus',
  'info.circle': 'Info',
  'chevron.down': 'ChevronDown',
  ellipsis: 'Ellipsis',
  ruler: 'Ruler',
  'point.topleft.down.to.point.bottomright.curvepath': 'Route',
  gearshape: 'Settings',
  'slider.horizontal.3': 'SlidersHorizontal',
  'list.bullet': 'List',
  folder: 'Folder',
  bus: 'Bus',
  'fork.knife': 'Utensils',
  leaf: 'Trees',
  'tree.circle': 'Trees',
  'tree.fill': 'Trees',
  parkingsign: 'SquareParking',
  'xmark.circle': 'CircleX',
  trash: 'Trash2',
  clock: 'Clock',
  star: 'Star',
  'figure.walk': 'Footprints',
  photo: 'Image',
  'tray.full': 'Inbox',
  internaldrive: 'HardDrive',
  'cloud.rain': 'CloudRain',
  pin: 'MapPin',
  'building.2': 'Building2',
  'map.circle': 'Map',
  tree: 'Trees',
  bolt: 'Zap',
  'bolt.car': 'Zap',
  'figure.skiing.downhill': 'Mountain',
  'mountain.2': 'Mountain',
  'building.columns': 'School',
  wind: 'Wind',
  'sun.max': 'Sun',
  drop: 'Droplet',
  globe: 'Globe',
  'chevron.forward': 'ChevronRight',
  'chevron.right': 'ChevronRight',
  checkmark: 'Check',
  xmark: 'X',
  minus: 'Minus',
  'mappin.and.ellipse': 'MapPin',
  camera: 'Camera',
  'arrow.down.circle': 'Download',
  book: 'BookOpen',
  'chart.bar': 'ChartBar',
  'line.3.horizontal.decrease.circle': 'SlidersHorizontal',
  'square.and.arrow.up': 'Share',
  'location.north.line.fill': 'Navigation',
  'location.north': 'Navigation',
  viewfinder: 'Scan',
  scope: 'Crosshair',
};
export function SymbolView({ name, tintColor, size = 19 }) {
  const key = (name?.ios ?? name ?? '').replace?.(/\.fill$/, '');
  const symbol = symbols[name?.ios ?? name] || symbols[key] || 'Circle';
  return <Icon name={symbol} size={size} color={tintColor || '#136ee9'} />;
}
