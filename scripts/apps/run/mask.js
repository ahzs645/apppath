// Takes secrets out of what a run keeps, because a run is made to be handed
// over. The name of a header, a value or a part of an address stays: that a
// request had an Authorization header is often the answer.
export const hidden = '[hidden]';

const words = (name) =>
  String(name)
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z\d]+/)
    .filter(Boolean);
const secrets = new Set(
  'pass password passwd passcode passphrase pwd secret token apikey auth authorization signature cookie credential credentials jwt bearer otp pin csrf xsrf sid sessionid'.split(
    ' ',
  ),
);
export function isSecretName(name) {
  const all = words(name);
  return (
    all.some((word) => secrets.has(word)) ||
    /\b(?:api|access|private|app|client|subscription|license|session|encryption) (?:key|id token)\b|\bsession id\b|^session$/.test(
      all.join(' '),
    )
  );
}
// Short names that hold a key when they are in an address.
const inAddress = new Set(['key', 'code', 'sig', 'appid', 'ak']);

const shapes = [
  /\beyJ[\w-]{8,}\.[\w-]{4,}(?:\.[\w-]*)?/g,
  /\b(?:sk|pk|rk)[-_][\w-]{16,}/g,
  /\bgh[pousr]_\w{20,}|\bgithub_pat_\w{20,}/g,
  /\bxox[abeprs]-[\w-]{10,}/g,
  /\bA(?:KIA|SIA)[0-9A-Z]{16}\b/g,
  /\bAIza[\w-]{30,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
];
const shaped = (text) => shapes.reduce((all, shape) => all.replace(shape, hidden), text);
// Long, with small and capital letters and digits: a key rather than a word.
const opaque = (text) =>
  /^[\w+/=.~-]{32,}$/.test(text) && /[a-z]/.test(text) && /[A-Z]/.test(text) && /\d/.test(text);
const plain = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

export const maskUrl = (url) =>
  shaped(String(url))
    .replace(/^([a-z][\w+.-]*:\/\/)[^/?#@]*@/i, `$1${hidden}@`)
    .replace(/([?&#;])([^=&#?;]+)=([^&#;]*)/g, (all, sign, name, value) =>
      value && (isSecretName(plain(name)) || inAddress.has(name.toLowerCase()) || opaque(plain(value)))
        ? `${sign}${name}=${hidden}`
        : all,
    );

export const maskText = (text) =>
  shaped(
    String(text)
      .replace(/\b[a-z][\w+.-]*:\/\/[^\s"'<>`]+/gi, maskUrl)
      .replace(/\b(Bearer|Basic)\s+(?!\[hidden\])[\w+/=.~-]{6,}/gi, `$1 ${hidden}`),
  ).replace(
    /(["']?)([\w-]+)\1(\s*[:=]\s*)("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|(?!Bearer |Basic |\[hidden\])[^\s,;&})\]"']+)/gi,
    (all, quote, name, sign) => (isSecretName(name) ? quote + name + quote + sign + hidden : all),
  );

export const maskHeaders = (headers) =>
  Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [
      name,
      isSecretName(name) ? hidden : maskText(Array.isArray(value) ? value.join(', ') : value),
    ]),
  );

// A stored value is often JSON with a secret somewhere in it.
export function maskValue(name, value) {
  if (isSecretName(name)) return hidden;
  const text = String(value);
  if (/^\s*[[{]/.test(text))
    try {
      const walk = (item) =>
        Array.isArray(item)
          ? item.map(walk)
          : item && typeof item === 'object'
            ? Object.fromEntries(
                Object.entries(item).map(([key, part]) => [
                  key,
                  part !== null && isSecretName(key) ? hidden : walk(part),
                ]),
              )
            : typeof item === 'string'
              ? maskValue('', item)
              : item;
      return JSON.stringify(walk(JSON.parse(text)));
    } catch {
      // It only looks like JSON.
    }
  return opaque(text) ? hidden : maskText(text);
}

// What a person typed into a password field can turn up anywhere later.
export function maskWords(value, typed) {
  if (typeof value === 'string') return typed.reduce((all, word) => all.replaceAll(word, hidden), value);
  if (Array.isArray(value)) return value.map((item) => maskWords(item, typed));
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, maskWords(item, typed)]));
  return value;
}
