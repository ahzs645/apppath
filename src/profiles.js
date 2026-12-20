import sources from '../sources.json' with { type: 'json' };

export const projects = Object.entries(sources)
  .filter(([, value]) => value.web)
  .map(([id, value]) => ({
    id,
    name: value.name,
    url: value.web,
    repository: 'https://github.com/' + value.repo,
    revision: value.revision,
  }));
export const profiles = {
  ios: { label: 'iOS' },
  android: { label: 'Android' },
  'iphone-web': { label: 'iPhone web', width: 393, height: 852, device: 'iPhone 15' },
  'pixel-web': { label: 'Pixel web', width: 412, height: 915, device: 'Pixel 7' },
  'desktop-web': { label: 'Desktop', width: 1440, height: 900 },
};
export function projectFor(id) {
  const project = projects.find((p) => p.id === id);
  if (!project) throw Error('Unknown project.');
  return project;
}
