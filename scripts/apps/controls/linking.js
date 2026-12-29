// React Native callers attach .catch() to openURL. Keep window.open in
// the original tap or key event while returning a promise on every path.
export function createOpenURL(browser) {
  return async function openURL(url) {
    if (browser.document.hidden || browser.navigator.userActivation?.isActive === false)
      throw Error('Open this link from the active page.');
    try {
      if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
        const target = new URL(url);
        if (!target.username && !target.password) {
          // With noopener, even a successful open can return null.
          browser.open(target.href, '_blank', 'noopener,noreferrer');
          return;
        }
      }
    } catch {
      // Browser exceptions can include a full URL, credentials or coordinates.
    }
    throw Error('Unable to open this link.');
  };
}
