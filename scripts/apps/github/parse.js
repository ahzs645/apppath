// Swift source as text: where its code is, its brackets and its types.

/** The same text with blanks for comments and strings, so that a search finds only code. */
export function onlyCode(text) {
  const out = [];
  let at = 0;
  const blank = (from, to) => out.push(text.slice(from, to).replace(/[^\n]/g, ' '));
  function string(hashes) {
    const long = text.startsWith('"""', at);
    const end = (long ? '"""' : '"') + '#'.repeat(hashes);
    const inside = '\\' + '#'.repeat(hashes) + '(';
    let from = at;
    at += long ? 3 : 1;
    while (at < text.length) {
      if (text.startsWith(inside, at)) {
        at += inside.length;
        blank(from, at);
        code(')');
        from = at;
      } else if (text.startsWith(end, at)) {
        at += end.length;
        break;
      } else if (!hashes && text[at] === '\\') at += 2;
      else if (!long && text[at] === '\n') break;
      else at++;
    }
    blank(from, at);
  }
  function code(close) {
    let depth = 0;
    while (at < text.length) {
      const from = at;
      if (text.startsWith('//', at)) {
        const end = text.indexOf('\n', at);
        at = end < 0 ? text.length : end;
        blank(from, at);
      } else if (text.startsWith('/*', at)) {
        let nested = 0;
        do {
          if (text.startsWith('/*', at)) (nested++, (at += 2));
          else if (text.startsWith('*/', at)) (nested--, (at += 2));
          else at++;
        } while (nested && at < text.length);
        blank(from, at);
      } else if (text[at] === '"') string(0);
      else if (text[at] === '#' && /^#+"/.test(text.slice(at, at + 12))) {
        const [hashes] = text.slice(at).match(/^#+/);
        out.push(' '.repeat(hashes.length));
        at += hashes.length;
        string(hashes.length);
      } else {
        const letter = text[at++];
        out.push(letter);
        if (close && letter === '(') depth++;
        if (close && letter === ')' && !depth--) return;
      }
    }
  }
  // Interpolation inside interpolation goes deep only in text made to break this.
  try {
    code();
  } catch {
    return '';
  }
  return out.join('');
}

const opens = { '}': '{', ')': '(', ']': '[' };
/** For each opening bracket the place where it closes. One walk through the text. */
export function closings(code) {
  const ends = new Map(),
    open = [];
  for (let at = 0; at < code.length; at++) {
    const letter = code[at];
    if ('({['.includes(letter)) open.push(at);
    else if (opens[letter]) {
      // Code inside #if can leave one open. The next that fits closes both.
      const from = open.findLastIndex((place) => code[place] === opens[letter]);
      if (from >= 0 && open.length - from < 50) {
        ends.set(open[from], at);
        open.length = from;
      }
    }
  }
  return ends;
}
/** The body with blanks for all that is inside brackets of its own. */
export function top(code) {
  let depth = 0,
    out = '';
  for (const letter of code) {
    if (')}]'.includes(letter)) depth--;
    out += depth > 0 && letter !== '\n' ? ' ' : letter;
    if ('({['.includes(letter)) depth++;
  }
  return out;
}

// Every part of this has a limit, so that no text can make the search slow.
const kindsOfType =
  /((?:@[\w.]{1,60}(?:\([^)\n]{0,200}\))?\s{1,40}){0,8})((?:(?:public|private|fileprivate|internal|final|open|nonisolated)\s{1,9}){0,4})\b(struct|class|enum|actor|extension)\s{1,9}([\w.]{1,120})\s{0,9}(<[^{}]{0,300}?>)?\s{0,9}(?::([^{}]{0,600}?))?\{/g;
const mostTypes = 1500;
/** Every type in a file with its body, also those inside others. */
export function typesOf(file, text, code) {
  const found = [];
  const ends = closings(code);
  const inside = [];
  for (const match of code.matchAll(kindsOfType)) {
    if (found.length >= mostTypes) break;
    const open = match.index + match[0].length - 1;
    const close = ends.get(open);
    if (close === undefined) continue;
    while (inside.length && inside.at(-1) < open) inside.pop();
    const [, marks, access, word, name, generic, parents = ''] = match;
    found.push({
      file,
      name,
      word,
      main: /@main\b/.test(marks),
      hidden: /private/.test(access),
      generic: !!generic,
      nested: inside.length > 0,
      parents: parents
        .replace(/\bwhere\b[^]*/, '')
        .split(/[,&]/)
        .map((parent) => parent.trim().split('.').at(-1)),
      get code() {
        return code.slice(open + 1, close);
      },
      get text() {
        return text.slice(open + 1, close);
      },
    });
    inside.push(close);
  }
  return found;
}

/** "HomeListView" as words: "Home list view". */
export function wordsOf(name) {
  const words = name
    .replace(/_/g, ' ')
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .trim()
    .split(/\s+/);
  return words.map((word, i) => (i && !/^[A-Z\d]{2,}$/.test(word) ? word.toLowerCase() : word)).join(' ');
}

/** A name as a string of Swift. */
export const quoted = (text) => JSON.stringify(text.replace(/[\\"\n]/g, ' ').trim());
