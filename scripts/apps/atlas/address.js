// What a web app calls a screen: its address, without what names one record.

// "42", "7f3a9c01" and "550e8400-e29b-…" name a record. "settings" and
// "v2" do not.
const isId = (part) =>
  /^\d+$/.test(part) ||
  /^[\da-f]{8}(?:-?[\da-f]{4}){3}-?[\da-f]{12}$/i.test(part) ||
  (/^[\da-f]{8,}$/i.test(part) && /\d/.test(part)) ||
  (/^[\w-]{16,}$/.test(part) && (part.match(/\d/g) || []).length > 2 && !/^[a-z]+(-[a-z\d]+)+$/.test(part)) ||
  /^[a-z]{2,5}_[\w]{8,}$/i.test(part);

const pathOf = (url, base) => {
  const root = new URL('.', base).pathname;
  const path = url.pathname.startsWith(root) ? url.pathname.slice(root.length) : url.pathname;
  return path.replace(/(^|\/)index\.html?$/, '$1');
};

export function addressOf(href, base, { hash = false, ignore = [] } = {}) {
  const url = new URL(href, base);
  const plain = (part) => {
    let text = part;
    try {
      text = decodeURIComponent(part);
    } catch {
      // It stays as it is written.
    }
    return isId(text) ? ':id' : text;
  };
  let text = '/' + pathOf(url, base).split('/').map(plain).join('/').replace(/\/$/, '');
  const query = [...url.searchParams]
    .filter(([key]) => !ignore.includes(key) && !/^(?:utm_\w+|fbclid|gclid|ref)$/.test(key))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => key + (value && '=' + (/^[01]$/.test(value) ? value : plain(value))));
  if (query.length) text += '?' + query.join('&');
  // "#/users/3" is an address. "#prices" is a place on the page.
  if (hash || /^#!?\//.test(url.hash)) text += url.hash.split('/').map(plain).join('/');
  return text;
}

// Whether a link stays in the app. A path ends in * for all that starts so.
export function staysIn(href, base, { origins = [], paths = [] } = {}) {
  let url;
  try {
    url = new URL(href, base);
  } catch {
    return false;
  }
  if (!/^https?:$/.test(url.protocol)) return false;
  if (![new URL(base).origin, ...origins].includes(url.origin)) return false;
  if (!paths.length || url.origin !== new URL(base).origin) return true;
  const path = pathOf(url, base);
  return paths.some((one) => {
    const wanted = one.replace(/(^|\/)index\.html?$/, '$1');
    return wanted.endsWith('*') ? path.startsWith(wanted.slice(0, -1)) : path === wanted;
  });
}
