// A missing signal means "keep waiting". Only report a failure once the app
// itself has given up, so the user can retry in place without losing the view.
export function isVisible(doc, row) {
  const status = doc.getElementById('status');
  if (status?.dataset.error) return 'manual';
  if (status) return;
  const shortcut = doc.documentElement.dataset.shortcut;
  if (shortcut === 'manual') return 'manual';
  if (row.id.startsWith('ski-last-spike') && doc.querySelector('[data-testid="ride-graphics-error"]'))
    return 'manual';
  if (row.url.includes('ap-view=') && shortcut !== 'ready') return;
  // Its React Native app, which only the hot reload server lists.
  if (row.id === 'tcger-native') return doc.getElementById('mobile')?.childElementCount && 'ready';
  if (row.id.startsWith('instant-')) return doc.documentElement.dataset.instant;
  if (row.app === 'Android') return doc.documentElement.dataset.android;
  if (row.app === 'TCGer') return doc.querySelector('#app canvas') && 'ready';
  if (row.app === 'iPhone') return doc.documentElement.dataset.phone;
  const root = doc.getElementById('mobile');
  if (!root?.childElementCount || doc.defaultView.appPathUIKit?.name !== 'UIKitWeb') return;
  const { id } = row;
  const campus = id === 'open-unbc' || id.startsWith('unbc-');
  const requiresMap =
    campus || id === 'map-credits' || id === 'explore' || id === 'sample-loop' || id.startsWith('mode-');
  if (id === 'sample-loop') {
    const text = doc.body.innerText;
    if (/could not be opened|Map unavailable/i.test(text)) return 'manual';
    if (
      !doc.querySelector('.maplibregl-canvas') ||
      !doc.querySelector('.pg-sheet[aria-label="Plan a walk"]') ||
      !text.includes('Sample loops') ||
      !text.includes('Loop 2') ||
      !text.includes('2.77 km · 41 min')
    )
      return;
  }
  if (id.startsWith('ski-last-spike')) {
    // Explorer stays mounted behind the hill. The in-ride toolbar only
    // becomes available after the simulator reports its first frame.
    const widget = doc.querySelector('iframe[data-widget="SkiRide"]');
    if (!widget?.sandbox.contains('allow-scripts')) return;
    const surface = widget.contentDocument;
    const engine = surface?.querySelector('[data-engine="smartimposter"]');
    // The original Three.js canvas can remain mounted behind the WebGPU
    // surface. Only its active renderer can establish a usable picture.
    const canvas = engine ? engine.querySelector('canvas') : surface?.querySelector('canvas.ride-canvas');
    if (!canvas?.width || !canvas.height || !canvas.clientWidth || !canvas.clientHeight) return;
    if (id === 'ski-last-spike-paused')
      return doc.querySelector('[data-testid="ride-resume"]') ? 'ready' : undefined;
    if (id === 'ski-last-spike') return doc.querySelector('[aria-label="Pause ride"]') ? 'ready' : undefined;
    const menu = doc.querySelector('.pg-sheet[aria-label="Ride options"]');
    if (menu?.dataset.detent === (id === 'ski-last-spike-expanded' ? 'large' : 'medium')) return 'ready';
    return;
  }
  if (id === 'open-cloudburst') {
    // The terrain modal is outside #mobile. Its map can be blank even
    // after Explorer has finished drawing underneath it.
    const text = doc.body.innerText;
    if (/Could not load terrain|3D terrain requires|PGMaps couldn’t display/i.test(text)) return 'manual';
    const widget = doc.querySelector('iframe[data-widget="TerrainDOM"]');
    const canvas = widget?.contentDocument?.querySelector('canvas[data-cloud-terrain]');
    if (
      !canvas?.clientWidth ||
      !canvas.clientHeight ||
      !widget.sandbox.contains('allow-scripts') ||
      !/[-\d,.]+\s+(m|ft)\s+–\s+[-\d,.]+\s+\1\b/.test(text)
    )
      return;
    return 'ready';
  }
  // PGMaps portals readers alongside #mobile. The Maps list can finish
  // rendering behind a sheet and show a different title or loading state.
  const project = row.id.startsWith('project-');
  const story = (name) => doc.querySelector('[data-testid="story-' + name + '"]');
  const sheet =
    project &&
    !row.parent &&
    !story('mode') &&
    Array.from(doc.querySelectorAll('.pg-sheet')).findLast(
      (el) => el.getClientRects().length && !el.closest('[hidden],[aria-hidden=true],[inert]'),
    );
  const reader = sheet || doc;
  const text = project ? (sheet || doc.body).innerText : root.innerText;
  if (
    /PGMaps couldn’t display|Project unavailable|The (map|source|campus map) took too long|Could not load terrain|Retry map|Table unavailable|Couldn.t load (this |the )?(guide|project|story)/i.test(
      text,
    )
  )
    return 'manual';
  if (project && /Couldn[’']t load both maps\./i.test(text)) return 'manual';
  if (/Loading(?:…|\.\.\.| terrain)|Opening (UNBC|floor)/i.test(text.slice(0, 650))) return;
  if (project) {
    // A title and Retry appear while a slow guide is still loading. The map
    // can also be pending farther down the sheet after the guide arrives.
    if (/(?:still )?loading(?: map)?(?:…|\.\.\.)|Updating buildings…/i.test(text)) return;
    if (/^Retry$/m.test(text)) return 'manual';
    // The comparison covers a live Explorer map. Its spinner has an
    // accessibility label only. Check both clipped maps beside the handle.
    const loading = reader.querySelector('[aria-label="Loading both maps"]');
    const hidden = '[hidden],[aria-hidden=true],[inert]';
    if (loading?.getClientRects().length && !loading.closest(hidden)) return;
    const divider = reader.querySelector('[data-testid="comparison-divider"]');
    const comparing = divider?.getClientRects().length && !divider.closest(hidden);
    if (id === 'project-example-prague--chapter-4' && !comparing) return;
    if (comparing) {
      const pair = divider.parentElement.querySelectorAll('.maplibregl-canvas');
      if (
        pair.length !== 2 ||
        Array.from(pair).some(
          (canvas) =>
            !canvas.width ||
            !canvas.height ||
            !canvas.clientWidth ||
            !canvas.clientHeight ||
            canvas.closest(hidden + ',[data-map-drawing="pending"]'),
        )
      )
        return;
    }
  }
  if (row.chapter) {
    const article = story('narrative')?.getBoundingClientRect();
    const item = story('chapter-' + (row.chapter - 1));
    const block = item?.getBoundingClientRect();
    if (
      !article ||
      article.height <= 75 ||
      !block ||
      block.height < 15 ||
      Math.abs(article.top - block.top) > 6 ||
      item.closest('[hidden],[aria-hidden=true],[inert]')
    )
      return;
  } else if (row.parent) {
    if (
      row.id.endsWith('--flat')
        ? !text.includes('Drag to pan.') || text.includes('Auto-rotate')
        : story('mode')?.ariaLabel !== 'Story'
    )
      return;
  } else if (project) {
    if (reader.querySelector('[data-testid=result-0]') || !text.includes(row.title)) return;
    if (
      !story('mode') &&
      !reader.querySelector('[data-ios-navigation] [aria-label="Close"]') &&
      !text.includes('Done')
    )
      return;
    if (row.id === 'project-iea-data-centres' && !/Choose snapshot|\d+ hub records/.test(text)) return;
  } else if (campus) {
    // The floor drawing stays mounted but aria-hidden when integrated
    // into MapLibre. The maneuver card replaces the legend while following.
    if (!doc.querySelector('iframe[data-widget="IndoorDOM"]')) return;
    const control = id === 'unbc-follow' ? 'indoor-maneuver' : 'indoor-legend';
    if (!doc.querySelector('[data-testid="' + control + '"]')) return;
    if (id === 'unbc-library-desk') {
      const body = doc.body.innerText;
      if (
        !body.includes('Library desk · 05-136') ||
        !body.includes('Library and archives · 05-136 · Floor 1')
      )
        return;
      if (doc.querySelector('[data-testid="indoor-search"]')) return;
      for (const label of ['Floor, Floor 1', 'Start here', 'Clear place'])
        if (!doc.querySelector('[aria-label="' + label + '"]')) return;
    }
  } else if (id.startsWith('online-')) {
    if (!doc.querySelector('iframe[title="PGMaps online workspace"]')) return;
  }
  if (
    ['explore', 'maps', 'field', 'saved'].includes(id) &&
    !doc.querySelector('[data-testid="current-' + id + '"]')
  )
    return;
  if (id === 'explore' || id.startsWith('mode-')) {
    if (/Tap to retry/i.test(text)) return 'manual';
    if (!doc.querySelector('.maplibregl-canvas')) return;
    if (id === 'mode-projects') {
      if (!doc.querySelector('[data-testid="result-0"]')) return;
    } else {
      const title = id === 'explore' ? 'Explorer' : row.title;
      const found = Array.from(doc.querySelectorAll('[aria-label]')).some(
        (el) => el.ariaLabel?.startsWith(title + '. ') && !/loading/i.test(el.ariaLabel),
      );
      if (!found) return;
    }
  }
  if (requiresMap && doc.querySelector('.maplibregl-map[data-map-drawing="pending"]')) return;
  if (['map-credits', 'unbc-credits'].includes(id) && !doc.querySelector('dialog.pg-credits[open] a[href]'))
    return;
  return 'ready';
}
