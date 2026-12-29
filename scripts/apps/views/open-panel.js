// A name in the query string must match a fixed panel on this exact route.
// Set these only after PGMaps initialized its own routing.
const params = new URL(location.href).searchParams;
const shortcut = params.get('ap-view');
const route = params.get('page');
window.previewRoute = route;
// Only the gallery's confirmed request can opt this one ride into the
// online graphics engine. Reload, sharing a URL and autoplay start clean.
const hostFrame = window.frameElement;
const preferSmartImposter =
  shortcut === 'ski-last-spike' && hostFrame?.appPathRidePreference === 'smartimposter';
if (hostFrame?.appPathRidePreference) delete hostFrame.appPathRidePreference;
if (Object.hasOwn(panels, shortcut) && panels[shortcut] === route) {
  window.previewDestination = { shortcut, route, preferSmartImposter };
} else {
  window.previewDestination = {};
  document.documentElement.dataset.shortcut = 'manual';
}
