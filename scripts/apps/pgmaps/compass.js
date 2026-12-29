// Use MapLibre's rotating, keyboard-accessible reset control. The 36-point
// face sits inside a 44-point tap target and follows FieldMap's margins.
const needle = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36">
  <path d="M3.5 18h3M29.5 18h3" stroke="#8e8e93" stroke-width="1.25" stroke-linecap="round"/>
  <path fill="#ff3b30" d="M18 3.5 22.8 18h-9.6Z"/>
  <path fill="#636366" d="M18 32.5 13.2 18h9.6Z"/>
  <circle cx="18" cy="18" r="1.5" fill="#fff"/>
</svg>`;

export function attachCompass(map, NavigationControl, position, hideNorth = true) {
  const control = new NavigationControl({ showZoom: false, showCompass: true, visualizePitch: false });
  map.addControl(control, 'top-right');
  const button = map.getContainer().querySelector('.maplibregl-ctrl-compass');
  const group = button.parentElement;
  Object.assign(group.style, {
    margin: (position.top - 4) + 'px ' + (position.right - 4) + 'px 0 0',
    background: 'transparent',
    boxShadow: 'none',
    borderRadius: '50%',
  });
  Object.assign(button.style, {
    width: '44px',
    height: '44px',
    padding: '4px',
    borderRadius: '50%',
    filter: 'drop-shadow(0 1px 3px rgb(0 0 0 / 22%))',
  });
  Object.assign(button.firstElementChild.style, {
    backgroundColor: 'rgb(255 255 255 / 95%)',
    backgroundImage: 'url("data:image/svg+xml,' + encodeURIComponent(needle) + '")',
    borderRadius: '50%',
  });
  const update = () => {
    group.hidden = hideNorth && Math.abs(map.getBearing()) < 0.001;
  };
  update();
  map.on('rotate', update);
  return () => {
    map.off('rotate', update);
    if (map.hasControl(control)) map.removeControl(control);
  };
}
