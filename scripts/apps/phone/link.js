// How the phone's parts reach the phone itself, without passing it through each of them.
export const phone = {};
export const device = () => window.AppPathDevice;
/** A setting of the phone. The viewer keeps its panel in step where there is one. */
export function change(changes) {
  let viewer;
  try {
    viewer = window.frameElement?.appPathSettings;
  } catch {
    // A page of another site holds the phone.
  }
  if (viewer) return viewer(changes);
  // An app would have to start again for these, so the phone does.
  const again = ['locale', 'clock', 'zone', 'device'].filter((key) => key in changes);
  if (!again.length) return device().settings.set(changes);
  const url = new URL(location.href);
  for (const [key, value] of Object.entries({ ...device().settings.get(), ...changes }))
    url.searchParams.set('ap-' + key, value === true ? '1' : value === false ? '0' : value);
  location.replace(url);
}
