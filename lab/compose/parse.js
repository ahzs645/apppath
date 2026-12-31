// Read calls in a Compose layout. Expressions, including callbacks, stay text.
// Report incomplete syntax so the viewer can keep the last good screen.
const identifier = /^[\p{L}_][\p{L}\p{M}\d_]*$/u;
const raw = (tokens) => (tokens.length ? tokens[0].source.slice(tokens[0].start, tokens.at(-1).end) : '');

function fail(token, message) {
  const error = new SyntaxError(token.file + ':' + token.line + ' ' + message);
  error.line = token.line;
  throw error;
}

// Keep nested groups together. A comma in a lambda, comment or text template
// cannot separate two arguments. Lines count from one, like the editor.
export function scan(source, file = 'Kotlin') {
  let at = 0,
    line = 1;
  const word = /[\p{L}\p{M}\d_]+|->|\?\.|\?:|==|!=|>=|<=|&&|\|\||./uy;
  const next = () => {
    if (source[at++] === '\n') line++;
  };
  function group(depth, opening, close) {
    if (depth > 100) fail(opening, 'Too many nested groups.');
    const tokens = [];
    while (at < source.length) {
      const ch = source[at];
      if (ch === close) {
        at++;
        return tokens;
      }
      if (/\s/.test(ch)) {
        next();
        continue;
      }
      if (source.startsWith('//', at)) {
        while (at < source.length && source[at] !== '\n') at++;
        continue;
      }
      const token = { source, file, start: at, line };
      if (source.startsWith('/*', at)) {
        at += 2;
        let count = 1;
        while (at < source.length && count) {
          if (source.startsWith('/*', at)) {
            count++;
            at += 2;
          } else if (source.startsWith('*/', at)) {
            count--;
            at += 2;
          } else next();
        }
        if (count) fail(token, 'Close the comment with */.');
        continue;
      }
      const end = { '(': ')', '[': ']', '{': '}' }[ch];
      if (end) {
        at++;
        token.items = group(depth + 1, token, end);
      } else if (')]}'.includes(ch)) fail(token, 'Unexpected ' + ch + '.');
      else if (ch === '"' || ch === "'" || ch === '`') {
        const quote = source.startsWith('"""', at) ? '"""' : ch;
        at += quote.length;
        while (at < source.length && !source.startsWith(quote, at)) {
          if (quote.length === 1 && source[at] === '\n') fail(token, 'Close the quote before the next line.');
          if (ch === '"' && source.startsWith('${', at)) {
            at += 2;
            group(depth + 1, token, '}');
          } else {
            if (source[at] === '\\' && quote.length === 1) at++;
            next();
          }
        }
        if (at >= source.length) fail(token, 'Close the quote.');
        at += quote.length;
      } else {
        word.lastIndex = at;
        word.exec(source);
        at = word.lastIndex;
      }
      token.end = at;
      token.text = token.items ? ch : source.slice(token.start, at);
      token.last = line;
      tokens.push(token);
    }
    if (close) fail(opening, 'Missing ' + close + '.');
    return tokens;
  }
  return group(0);
}

function parts(tokens) {
  const result = [];
  // Separate parameters, keeping Map<Key, Value> together. An unmatched
  // less-than sign belongs to an expression such as enabled = n<3.
  const endType = tokens.findLastIndex((token) => token.text === '>');
  let start = 0,
    angle = 0;
  for (let i = 0; i < tokens.length; i++) {
    const { text } = tokens[i];
    if (text === '<' && i < endType && (angle || tokens[i - 1]?.end === tokens[i].start)) angle++;
    if (text === '>' && angle) angle--;
    if (text === ',' && tokens[i + 2]?.text === '=') angle = 0;
    if (text !== ',' || angle) continue;
    if (i === start) fail(tokens[i], 'Missing argument.');
    result.push(tokens.slice(start, i));
    start = i + 1;
  }
  if (start < tokens.length) result.push(tokens.slice(start));
  for (const part of result) if (part.at(-1).text === '=') fail(part.at(-1), 'Missing argument value.');
  return result;
}

export function namedArgs(args) {
  if (typeof args === 'string') args = parts(scan(args)).map(raw);
  const positional = [],
    entries = [];
  for (const arg of args) {
    const match = arg.match(/^\s*([\p{L}_][\p{L}\p{M}\d_]*)\s*=(?!=)\s*([\s\S]+)$/u);
    if (match) entries.push([match[1], match[2]]);
    else positional.push(arg);
  }
  return { positional, named: Object.fromEntries(entries) };
}

// Return undefined for expressions or interpolation. They need sample values.
export function literal(value) {
  if (typeof value !== 'string') return;
  const text = value.trim();
  if (!text.startsWith('"') || !text.endsWith('"') || text.length < 2) return;
  if (text.startsWith('"""')) {
    const body = text.slice(3, -3);
    if (text.length >= 6 && text.endsWith('"""') && !body.includes('"""') && !/\$[\p{L}_{]/u.test(body))
      return body;
    return;
  }
  let result = '';
  const escapes = { b: '\b', n: '\n', r: '\r', t: '\t', '"': '"', "'": "'", '\\': '\\', $: '$' };
  for (let i = 1; i < text.length - 1; i++) {
    const char = text[i];
    if ('"\n\r'.includes(char) || (char === '$' && /[\p{L}_{]/u.test(text[i + 1]))) return;
    if (char !== '\\') result += char;
    else if (text[i + 1] === 'u' && /^[a-f0-9]{4}$/i.test(text.slice(i + 2, i + 6))) {
      result += String.fromCharCode(parseInt(text.slice(i + 2, i + 6), 16));
      i += 5;
    } else if (++i < text.length - 1 && Object.hasOwn(escapes, text[i])) result += escapes[text[i]];
    else return;
  }
  return result;
}

// Only layout lambdas can contribute children. Keep callbacks and side
// effects as data even if they contain something that looks like a UI call.
const appBars = new Set(['TopAppBar', 'CenterAlignedTopAppBar', 'MediumTopAppBar', 'LargeTopAppBar']);
function conditional(nodes, test) {
  if (test)
    for (const node of nodes)
      node.condition = node.condition ? '(' + test + ') && (' + node.condition + ')' : test;
  return nodes;
}

// A cursor reads one statement and advances to the next branch.
function calls(tokens, cursor) {
  let i = cursor?.at ?? 0;
  const text = (offset = 0) => tokens[i + offset]?.text;
  function statement(depth = 0) {
    const first = tokens[i++];
    const { line } = first;
    if (first.text === 'when') {
      const subject = text() === '(' ? raw(tokens[i++].items) : '';
      if (text() !== '{') fail(first, 'Expected a block after when.');
      const items = tokens[i++].items;
      const result = [],
        prior = [];
      const branch = { at: 0 };
      while (branch.at < items.length) {
        if (items[branch.at].text === ';') {
          branch.at++;
          continue;
        }
        const start = branch.at;
        while (items[branch.at] && items[branch.at].text !== '->') branch.at++;
        if (start === branch.at || !items[branch.at + 1]) fail(first, 'Expected a when branch.');
        if (prior.length > 100) fail(first, 'Too many branches.');
        const tests = parts(items.slice(start, branch.at)).map(raw);
        const path = [...prior];
        if (tests[0] !== 'else') {
          const test = tests
            .map((item) => (subject ? '(' + subject + ') == (' + item + ')' : item))
            .join(' || ');
          path.push('(' + test + ')');
          prior.push('!(' + test + ')');
        }
        branch.at++;
        const body = items[branch.at].text === '{' ? calls(items[branch.at++].items) : calls(items, branch);
        result.push(...conditional(body, path.join(' && ')));
      }
      return result;
    }
    if (first.text === 'if') {
      if (depth > 100) fail(first, 'Too many nested conditions.');
      const choices = [],
        prior = [];
      let branch = first;
      while (branch) {
        if (prior.length > 100) fail(branch, 'Too many branches.');
        const conditions = [...prior];
        if (branch.text === 'if') {
          if (text() !== '(' || !tokens[i].items.length) fail(branch, 'Expected a condition in parentheses.');
          const test = raw(tokens[i++].items);
          conditions.push(prior.length ? '(' + test + ')' : test);
          prior.push('!(' + test + ')');
        }
        if (!tokens[i] || text() === 'else') fail(branch, 'Expected a branch.');
        const nodes = text() === '{' ? calls(tokens[i++].items) : statement(depth + 1);
        choices.push(...conditional(nodes, conditions.join(' && ')));
        if (branch.text === 'else' || text() !== 'else') break;
        branch = tokens[i++];
        if (text() === 'if') branch = tokens[i++];
      }
      return choices;
    }
    if (first.text === 'val' || first.text === 'var') {
      const name = text();
      if (!name || !identifier.test(name)) return [];
      i++;
      if (text() === ':')
        while (tokens[i] && text() !== '=' && text() !== 'by' && tokens[i].line === line) i++;
      if (text() !== '=' && text() !== 'by') return [];
      const start = ++i;
      while (tokens[i] && text() !== ';') {
        if (
          i > start &&
          tokens[i].line > tokens[i - 1].last &&
          !['.', '?.'].includes(text()) &&
          !['+', '-', '?:', '.'].includes(text(-1))
        )
          break;
        i++;
      }
      if (i === start) fail(first, 'Expected a value for ' + name + '.');
      return [{ name: first.text, args: [name, raw(tokens.slice(start, i))], body: [], line }];
    }
    if (
      !identifier.test(first.text) ||
      ['fun', 'class', 'object', 'when', 'while', 'for', 'catch'].includes(first.text)
    )
      return [];
    const start = i - 1;
    let name = first.text,
      receiver,
      paren;
    while (true) {
      paren = text() === '(' ? tokens[i++] : undefined;
      if (!['.', '?.'].includes(text()) || !identifier.test(text(1) || '')) break;
      receiver = raw(tokens.slice(start, i));
      i++;
      name = tokens[i++].text;
    }
    const block = text() === '{' ? tokens[i++] : undefined;
    if (!paren && !block) return [];
    const groups = parts(paren?.items || []);
    const args = groups.map(raw);
    if (receiver && ['forEach', 'forEachIndexed', 'let'].includes(name)) args.unshift(receiver);
    const node = { name, args, body: [], line };
    const slot = (key) =>
      groups.find((p) => p[0].text === key && p[1]?.text === '=' && p[2]?.text === '{')?.[2].items;
    let children = block?.items || slot('content');
    if (children) {
      const arrow = children.findIndex((token) => token.text === '->');
      if (arrow >= 0) {
        node.lambda = raw(children.slice(0, arrow));
        children = children.slice(arrow + 1);
      }
      node.body = calls(children);
    }
    const layout = (key) => calls(slot(key) || []);
    if (name === 'Scaffold')
      node.body = [
        ...layout('topBar'),
        ...node.body,
        ...layout('bottomBar'),
        ...layout('floatingActionButton'),
      ];
    if (appBars.has(name))
      node.body = [...layout('navigationIcon'), ...layout('title'), ...layout('actions')];
    return [node];
  }
  const body = [];
  while (i < tokens.length) {
    body.push(...statement());
    if (cursor) {
      cursor.at = i;
      break;
    }
  }
  return body;
}

const modifiers = new Set(
  'public internal private protected inline override operator suspend final open actual tailrec'.split(' '),
);
// Simple enums often supply screen titles and the state for a when block.
// Take only literal labels declared in this file. Leave computed values out.
function readEnum(tokens, i) {
  const type = tokens[i + 2]?.text;
  const params = tokens[i + 3]?.text === '(' ? tokens[i + 3] : undefined;
  const body = tokens[i + (params ? 4 : 3)];
  if (!type || body?.text !== '{') return;
  const names = parts(params?.items || []).map((part) => part[0].text === 'val' && part[1]?.text);
  const end = body.items.find((token) => token.text === ';');
  const entries = [];
  for (const part of parts(end ? body.items.slice(0, body.items.indexOf(end)) : body.items)) {
    const name = part[0]?.text;
    if (!identifier.test(name) || (part.length > 1 && part[1].text !== '(')) return;
    const item = { enumType: type, name, ordinal: entries.length };
    parts(part[1]?.items || []).forEach((argument, index) => {
      const label = literal(raw(argument));
      if (names[index] && label !== undefined) item[names[index]] = label;
    });
    entries.push([name, item]);
  }
  return [type, { ...Object.fromEntries(entries), entries: entries.map(([, item]) => item) }];
}

export function parseCompose(source, file) {
  const functions = [],
    constants = [],
    enums = [];
  let entry;
  function visit(tokens, top = false) {
    let compose = false,
      preview = false;
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (token.text === '@') {
        i++;
        while (tokens[i + 1]?.text === '.') i += 2;
        compose ||= tokens[i]?.text === 'Composable';
        preview ||= tokens[i]?.text === 'Preview';
        if (tokens[i + 1]?.text === '(') i++;
        continue;
      }
      if (modifiers.has(token.text)) continue;
      if (top && token.text === 'enum' && tokens[i + 1]?.text === 'class') {
        const found = readEnum(tokens, i);
        if (found) enums.push(found);
      }
      if (!top && token.text === 'setContent' && tokens[i + 1]?.text === '{') entry ??= tokens[i + 1];
      if (top && token.text === 'const' && tokens[i + 1]?.text === 'val') {
        const [constant] = calls(tokens, { at: i + 1 });
        if (constant) constants.push(constant);
      } else if ((compose || preview) && token.text === 'fun') {
        while (tokens[i] && !['(', '{', '=', '@'].includes(tokens[i].text)) i++;
        const name = tokens[i - 1].text;
        if (tokens[i]?.text !== '(' || name === 'fun' || !identifier.test(name))
          fail(token, 'Expected a function name and parameters.');
        const params = [],
          defaults = [];
        for (const part of parts(tokens[i].items)) {
          const colon = part.findIndex((t) => t.text === ':');
          const key = part[colon - 1]?.text;
          if (!key || !part[colon + 1] || part[colon + 1].text === '=')
            fail(part[0], 'Expected a parameter name and type.');
          params.push(key);
          const eq = part.findIndex((t) => t.text === '=');
          if (eq >= 0) defaults.push([key, raw(part.slice(eq + 1))]);
        }
        if (tokens[i + 1]?.text === ':')
          while (tokens[i + 1] && !['{', '=', '@', 'fun'].includes(tokens[i + 1].text)) i++;
        const block = tokens[++i];
        if (!block || !['{', '='].includes(block.text)) fail(token, 'Expected a body for ' + name + '.');
        if (block.text === '=' && !tokens[i + 1]) fail(block, 'Expected an expression.');
        const body = block.text === '{' ? calls(block.items) : calls(tokens, { at: i + 1 });
        const fn = { name, params, body, line: token.line };
        if (preview) fn.preview = true;
        if (defaults.length) fn.defaults = Object.fromEntries(defaults);
        functions.push(fn);
      } else if (token.text === '{') visit(token.items);
      compose = false;
      preview = false;
    }
  }
  visit(scan(source, file), true);
  // A small activity can put its whole screen in setContent, with no
  // annotated function. Prefer actual declarations when available.
  if (!functions.length && entry) {
    const name = file?.split('/').pop().replace(/\.kt$/, '') || 'Activity';
    functions.push({ name, line: entry.line, params: [], body: calls(entry.items) });
  }
  if (constants.length) {
    for (const fn of functions) {
      const names = new Set(fn.params);
      for (const node of fn.body) if (node.name === 'val' || node.name === 'var') names.add(node.args[0]);
      fn.body = [...constants.filter((node) => !names.has(node.args[0])), ...fn.body];
    }
  }
  if (enums.length) {
    const types = Object.fromEntries(enums);
    for (const fn of functions) fn.enums = types;
  }
  return functions;
}
