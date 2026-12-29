// A missing signal means "keep waiting". Only report a failure once the app
// itself has given up, so the user can retry in place without losing the view.
export function isVisible(doc, row) {
  const status = doc.getElementById('status');
  if (status?.dataset.error) return 'manual';
  if (status) return;
  const shortcut = doc.documentElement.dataset.shortcut;
  if (shortcut === 'manual') return 'manual';
  if (row.url.includes('ap-view=') && shortcut !== 'ready') return;
  if (row.app === 'TCGer') return doc.querySelector('#app canvas') && 'ready';
  const root = doc.getElementById('mobile');
  if (!root?.childElementCount || doc.defaultView.appPathUIKit?.name !== 'UIKitWeb') return;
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
  if (/Loading(?:…|\.\.\.| terrain)|Opening (UNBC|floor)/i.test(text.slice(0, 650))) return;
  if (project) {
    // A title and Retry appear while a slow guide is still loading. The map
    // can also be pending farther down the sheet after the guide arrives.
    if (/(?:still )?loading(?: map)?(?:…|\.\.\.)|Updating buildings…/i.test(text)) return;
    if (/^Retry$/m.test(text)) return 'manual';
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
  } else if (row.id.startsWith('online-')) {
    if (!doc.querySelector('iframe[title="PGMaps online workspace"]')) return;
  }
  return 'ready';
}
