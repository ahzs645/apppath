// A name in the query string must match a fixed panel on this exact route.
// Set these only after PGMaps initialized its own routing.
const params = new URL(location.href).searchParams;
const shortcut = params.get('ap-view');
const route = params.get('page');
window.previewRoute = route;
if (Object.hasOwn(panels, shortcut) && panels[shortcut] === route) {
  window.previewDestination = { shortcut, route };
} else {
  window.previewDestination = {};
  document.documentElement.dataset.shortcut = 'manual';
}
