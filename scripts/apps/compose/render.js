// Interpret a small set of declarative Compose calls. Source text is data,
// never a script, a style sheet, HTML or a URL.
import { literal, namedArgs, scan } from './parse.js';

// A snapshot of the AppPath fixture in android-ui/src/preview/SampleRepository.kt.
// The source preview has no access to the APK's database.
const sample = {
  preferences: { dataSourceMode: 'ON_DEVICE', isSignedIn: false, showPricing: true, currency: 'USD' },
  gamePackages: { installed: [] },
  isLoading: false,
  stats: { binderCount: 2, uniqueCards: 8, totalCopies: 12, totalValue: 129 },
  binders: [
    {
      id: 'first-editions',
      name: 'First editions',
      colorHex: '007AFF',
      uniqueCards: 5,
      totalCopies: 8,
      totalValue: 90,
    },
    {
      id: 'trade-binder',
      name: 'Trade binder',
      colorHex: 'AF52DE',
      uniqueCards: 3,
      totalCopies: 4,
      totalValue: 39,
    },
  ],
  wishlists: [
    {
      id: 'night-sky',
      name: 'Night Sky set',
      description: 'Cards left to find',
      colorHex: 'C43D73',
      cards: [1, 2, 3],
      ownedCards: 2,
      completionPercent: 66,
    },
  ],
};

const property = (obj, key) => (obj != null && Object.hasOwn(obj, key) ? obj[key] : undefined);
const argsOf = (token) => namedArgs(token.source.slice(token.start + 1, token.end - 1));
const bool = { true: true, false: false, null: null };
const ops = {
  '||': (a, b) => a || b,
  '&&': (a, b) => a && b,
  '==': (a, b) => a === b,
  '!=': (a, b) => a !== b,
  in: (a, b) => Array.isArray(b) && b.includes(a),
  '<': (a, b) => a < b,
  '>': (a, b) => a > b,
  '<=': (a, b) => a <= b,
  '>=': (a, b) => a >= b,
  '+': (a, b) => (Array.isArray(a) ? a.concat(b) : a + b),
  '-': (a, b) => (Array.isArray(a) ? a.filter((v) => v !== b) : a - b),
  '*': (a, b) => a * b,
  '/': (a, b) => a / b,
};

// Only evaluate known operations on sample data or local values. The scanner
// keeps quoted strings and parentheses together when looking for an operator.
function value(expression, scope, depth = 0) {
  if (typeof expression !== 'string' || depth > 32) return;
  const raw = expression.trim();
  const plain = literal(raw);
  if (plain !== undefined) return plain;
  if (Object.hasOwn(bool, raw)) return bool[raw];
  if (/^(?:\w+\.)*DataSourceMode\.\w+$/.test(raw)) return raw.split('.').at(-1);
  if (/^-?\d+(?:\.\d+)?(?:f|\.sp|\.dp)?$/.test(raw)) return parseFloat(raw);
  if (/^(Icons\.|Modifier\b|Color\b|MaterialTheme\.)/.test(raw)) return raw;
  const read = (s) => value(s, scope, depth + 1);
  const parts = scan(raw);
  const head = parts[0]?.text;
  if (!head) return;
  if (head === 'if' && parts[1]?.items) {
    const other = parts.find((t) => t.text === 'else');
    if (other)
      return read(
        read(raw.slice(parts[1].start, parts[1].end))
          ? raw.slice(parts[1].end, other.start)
          : raw.slice(other.end),
      );
  }
  for (const group of [['||'], ['&&'], ['==', '!=', 'in', '<', '>', '<=', '>='], ['+', '-'], ['*', '/']]) {
    const op = parts.findLast((t) => t.start > 0 && group.includes(t.text));
    if (!op) continue;
    const a = read(raw.slice(0, op.start));
    if ((op.text === '&&' && a === false) || (op.text === '||' && a === true)) return a;
    const b = read(raw.slice(op.end));
    if (a === undefined || b === undefined) return;
    return ops[op.text](a, b);
  }
  if (head === '!') {
    const r = read(raw.slice(1));
    return r === undefined ? undefined : !r;
  }
  if (head === '(') return parts.length === 1 ? read(raw.slice(1, -1)) : undefined;
  if (head.startsWith('"') && parts.length === 1) {
    let missing = false;
    const interpolated = raw.replace(/(?<!\\)\$(?:\{([^{}]+)\}|(\w+))/g, (_, a, b) => {
      const v = read(a || b);
      if (v === undefined) missing = true;
      return String(v ?? '').replace(/[\\$"]/g, '\\$&');
    });
    if (!missing) return literal(interpolated);
    return;
  }
  if (head === 'listOf' && parts[1]?.items) return argsOf(parts[1]).positional.map(read);
  if (head === 'emptyList' && parts[1]?.text === '(') return [];
  if ((head === 'Pair' || head === 'Triple') && parts[1]?.items) {
    const [first, second, third] = argsOf(parts[1]).positional.map(read);
    return { first, second, third };
  }
  if (head === 'stringResource' && parts[1]?.items) {
    const [resource, ...args] = argsOf(parts[1]).positional;
    const str = property(scope.strings, resource?.split('.').at(-1));
    return str?.replace(/%(\d+)\$[ds]/g, (_, n) => read(args[n - 1]) ?? '…');
  }
  let x = property(scope.names, head);
  for (let i = 1; i < parts.length; i++) {
    if (parts[i].text !== '.' && parts[i].text !== '?.') return;
    const key = parts[++i]?.text;
    if (parts[i + 1]?.text === '(') {
      const token = parts[++i];
      if (key === 'toString' && x != null) x = String(x);
      else if (key === 'asCurrency' && typeof x === 'number') x = '$' + x.toFixed(2);
      else if (key === 'take' && Array.isArray(x)) x = x.slice(0, read(argsOf(token).positional[0]));
      else if (key === 'isEmpty' && x != null) x = x.length === 0;
      else if (key === 'isNotEmpty' && x != null) x = x.length > 0;
      else if (key === 'isNotBlank' && typeof x === 'string') x = !!x.trim();
      else if (
        key === 'takeIf' &&
        typeof x === 'string' &&
        argsOf(token).positional[0] === 'String::isNotBlank'
      )
        x = x.trim() ? x : null;
      else if (key === 'toSet' && Array.isArray(x)) x = [...new Set(x)];
      else if (key === 'displayGame' && typeof x === 'string') x = property(gameNames, x) ?? x;
      else if (key === 'calculateTopPadding' || key === 'calculateBottomPadding') x = 0;
      else return;
    } else if (key === 'size' && Array.isArray(x)) x = x.length;
    else if (key === 'name' && typeof x === 'string') continue;
    else if (key !== 'value') x = property(x, key);
  }
  return x;
}
const gameNames = {
  pokemon: 'Pokémon',
  magic: 'Magic',
  yugioh: 'Yu-Gi-Oh!',
  onepiece: 'One Piece',
  lorcana: 'Lorcana',
  dragonball: 'Dragon Ball',
};

// Only numbers and explicit colors from Compose reach CSS.
const px = (n) => Math.max(0, Math.min(4096, parseFloat(n) || 0)) + 'px';
const colors = {
  White: 'white',
  Black: 'black',
  Red: 'red',
  Green: 'lime',
  Blue: 'blue',
  Cyan: 'cyan',
  Magenta: 'magenta',
  Yellow: 'yellow',
  Gray: 'gray',
  Transparent: 'transparent',
};
function color(raw) {
  if (!raw) return '';
  const theme = raw.match(/MaterialTheme\.colorScheme\.(\w+)/);
  if (theme) return 'var(--' + theme[1] + ',currentColor)';
  const hex = raw.match(/^Color\(0x(..)([0-9a-f]{6})\)$/i);
  if (hex && /^[a-f\d]{2}$/i.test(hex[1])) return '#' + hex[2] + hex[1];
  return property(colors, raw.replace('Color.', '')) || '';
}

function padding(style, { named, positional }, scope) {
  const d = (raw) => px(value(raw, scope));
  const all = named.all ?? positional[0];
  const x = named.horizontal ?? all,
    y = named.vertical ?? positional[1] ?? all;
  style.padding = [named.top ?? y, named.end ?? x, named.bottom ?? y, named.start ?? x].map(d).join(' ');
}

function layout(el, modifier, attrs, scope) {
  const style = el.style;
  if (attrs.contentPadding?.startsWith('PaddingValues('))
    padding(style, namedArgs(attrs.contentPadding.slice(14, -1)), scope);
  const arrangement = attrs.verticalArrangement ?? attrs.horizontalArrangement;
  const spacing = arrangement?.match(/spacedBy\(([^)]+)\)/)?.[1];
  if (spacing) style.gap = px(value(spacing, scope));
  const align = attrs.verticalAlignment ?? attrs.horizontalAlignment;
  if (align?.includes('Center') || attrs.contentAlignment?.includes('Center')) style.alignItems = 'center';
  else if (align?.match(/End|Bottom/)) style.alignItems = 'flex-end';
  if (attrs.contentAlignment?.includes('Center')) style.justifyContent = 'center';
  const justify = {
    Center: 'safe center',
    SpaceBetween: 'space-between',
    SpaceAround: 'space-around',
    SpaceEvenly: 'space-evenly',
    End: 'flex-end',
    Bottom: 'flex-end',
  };
  if (arrangement && !spacing) style.justifyContent = property(justify, arrangement.split('.').at(-1)) ?? '';
  const list = scan(modifier ?? '');
  let click;
  for (let i = 0; i < list.length; i++) {
    const method = list[i].text;
    if (list[i + 1]?.text !== '(' && list[i + 1]?.text !== '{') continue;
    const token = list[i + 1];
    const args = token.text === '(' ? argsOf(token) : { positional: [], named: {} };
    const first = args.positional[0];
    if (method === 'padding') padding(style, args, scope);
    if (method === 'fillMaxWidth' || method === 'fillMaxSize') style.width = '100%';
    if (method === 'fillMaxHeight' || method === 'fillMaxSize') style.minHeight = '100%';
    if (method === 'weight') style.flex = (Number(value(first, scope)) || 1) + ' 1 0px';
    if (method === 'height' || method === 'size') style.height = px(value(first, scope));
    if (method === 'width' || method === 'size') style.width = px(value(first, scope));
    if (method === 'background') {
      const hex = first?.match(/^(\w+)\.colorHex\.toComposeColor\(\)$/);
      const code = hex && value(hex[1] + '.colorHex', scope);
      style.backgroundColor = /^[a-f\d]{6}$/i.test(code) ? '#' + code : color(first);
    }
    if (method === 'clip' && first === 'CircleShape') style.borderRadius = '50%';
    if (method === 'clickable' || method === 'toggleable') {
      const block = token.text === '{' ? token : list[i + 2];
      click = block?.text === '{' ? modifier.slice(block.start, block.end) : args.named.onClick;
      if (method === 'toggleable') el.setAttribute('aria-checked', String(!!value(first, scope)));
    }
  }
  return click;
}

// A small built-in set drawn with geometric paths. Unknown icons keep their
// space and, where provided, the accessible name from contentDescription.
const symbols = {
  CameraAlt:
    'M3 5h4l2-2h6l2 2h4q1 0 1 1v13q0 1-1 1H3q-1 0-1-1V6q0-1 1-1M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  AutoAwesome:
    'M9 4l2.5 6L17 12l-5.5 2L9 20l-2.5-6L1 12l5.5-2ZM19 1l1 3 3 1-3 1-1 3-1-3-3-1 3-1ZM19 15l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z',
  Folder: 'M2 6q0-2 2-2h6l2 2h8q2 0 2 2v10q0 2-2 2H4q-2 0-2-2Z',
  Style: 'M7 6l9-4 6 15-9 4ZM4 7l5 14H6ZM3 10v9l-2-1Z',
  Layers: 'M3 9l9-7 9 7-9 7ZM3 14l2-1.5 7 5.5 7-5.5 2 1.5-9 7Z',
  Payments: 'M1 4h18v12H1ZM7 10a3 3 0 1 0 6 0a3 3 0 1 0-6 0M21 7h2v13H5v-2h16Z',
  Favorite: 'M12 21 3 12C-4 4 7-2 12 6c5-8 16-2 9 6z',
  Add: 'M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z',
  Delete: 'M4 5h5V3h6v2h5v2H4zm2 4h12v12H6z',
  ArrowBack: 'M12 3 3 12l9 9 1.5-1.5L7 13h14v-2H7l6.5-6.5Z',
  Check: 'M3 11l6 6L21 5l1.5 1.5L9 20l-7.5-7.5z',
};
function icon(el, key, description) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', property(symbols, key) ?? 'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18');
  path.setAttribute('fill-rule', 'evenodd');
  svg.setAttribute('viewBox', '0 0 24 24');
  if (description) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', description);
  } else svg.setAttribute('aria-hidden', 'true');
  svg.append(path);
  el.append(svg);
}

// Local variables and simple assignments are the only state that changes.
// Other callbacks are sent by name to the surrounding viewer.
function update(text, scope, it, values, onAction) {
  const body = text
    .trim()
    .replace(/^\{([\s\S]*)\}$/, '$1')
    .trim();
  const assignment = body.match(/^(\w+)(?:\.value)?\s*(\+\+|--|\+=|-=|=)\s*([\s\S]*)$/);
  if (assignment) {
    const [, id, op, raw] = assignment;
    const key = property(scope.keys, id);
    if (key) {
      const previous = values[key];
      const next = raw ? value(raw, { ...scope, names: { ...scope.names, it } }) : 1;
      if (next !== undefined) {
        values[key] = op === '=' ? next : ops[op[0]](previous, next);
        return true;
      }
    }
  }
  const call = body.match(/^([\w.]+)(?:\(([\s\S]*)\))?$/);
  if (call)
    onAction?.(
      call[1],
      namedArgs(call[2] || '').positional.map((arg) => value(arg, scope)),
    );
  else onAction?.('unsupported', []);
  return false;
}

const containers = new Set([
  'Column',
  'Row',
  'LazyColumn',
  'LazyRow',
  'Surface',
  'Card',
  'ElevatedCard',
  'OutlinedCard',
  'Box',
  'Spacer',
  'item',
  'Scaffold',
  'TopAppBar',
  'CenterAlignedTopAppBar',
  'MediumTopAppBar',
  'LargeTopAppBar',
  'BottomAppBar',
  'MaterialTheme',
  'Divider',
  'HorizontalDivider',
]);
const controls = new Set([
  'Button',
  'TextButton',
  'OutlinedButton',
  'FilledTonalButton',
  'ElevatedButton',
  'FloatingActionButton',
  'IconButton',
  'Switch',
  'Checkbox',
]);
const weights = {
  Thin: 100,
  Light: 300,
  Normal: 400,
  Medium: 500,
  SemiBold: 600,
  Bold: 700,
  ExtraBold: 800,
  Black: 900,
};
function typography(el, attrs) {
  const { style } = el;
  el.dataset.type = attrs.style?.split('.').at(-1) || '';
  if (attrs.fontSize) style.fontSize = 'calc(' + px(attrs.fontSize) + ' * var(--font-scale,1))';
  if (attrs.fontWeight) style.fontWeight = property(weights, attrs.fontWeight.split('.').at(-1)) || '';
  if (attrs.color) style.color = color(attrs.color);
  if (attrs.textAlign) style.textAlign = attrs.textAlign.split('.').at(-1).toLowerCase();
}

export function renderCompose(root, options) {
  const { functions, name, state = {}, onAction, onSource } = options;
  const components = new Map(functions.map((fn) => [fn.name, fn]));
  // Two different screens can each declare a private helper with the same name.
  const local = new Map(functions.map((fn) => [fn.file + '#' + fn.name, fn]));
  const values = (state.values ??= {});
  // Track sibling calls by order within their parent. Two calls can share a
  // line, and adding a blank line should never move remembered state.
  const calls = new Map();
  function nextPath(scope, kind) {
    const key = scope.path + '/' + kind;
    const index = calls.get(key) ?? 0;
    calls.set(key, index + 1);
    return key + '@' + index;
  }
  const warnings = new Set();
  const fragment = document.createDocumentFragment();
  let count = 0;
  const add = (parent, kind, node, scope, tag = 'div') => {
    const el = document.createElement(tag);
    el.dataset.kind = kind;
    el.dataset.line = node.line;
    if (scope.file) el.dataset.file = scope.file;
    parent.append(el);
    return el;
  };
  function expand(parent, fn, outer, call, depth) {
    const { named, positional } = namedArgs(call?.args ?? []);
    const names = { ...fn.enums, ...outer.names };
    fn.params.forEach((arg, i) => {
      const raw = property(named, arg) ?? positional[i] ?? property(fn.defaults, arg);
      if (raw !== undefined) names[arg] = value(raw, outer) ?? (arg.startsWith('on') ? raw : undefined);
    });
    render(
      parent,
      fn.body,
      {
        ...outer,
        names,
        keys: { ...outer.keys },
        file: fn.file,
        slot: call?.body?.length ? { body: call.body, scope: outer } : null,
      },
      depth + 1,
    );
  }
  function render(parent, nodes, scope, depth) {
    if (depth > 30 || count > 1500) {
      warnings.add('Layout too deeply nested or too large.');
      return;
    }
    const read = (raw) => value(raw, scope);
    for (const node of nodes) {
      const { name: kind, args, body } = node;
      if (++count > 1500) {
        warnings.add('Layout too large.');
        return;
      }
      if (node.condition) {
        const test = read(node.condition);
        if (test === undefined) warnings.add('Unknown condition on line ' + node.line);
        if (!test) continue;
      }
      if (kind === 'var' || kind === 'val') {
        const [id, init] = args;
        const remember = init.match(
          /mutable(?:Int|Long|Float|Double)?StateOf(?:<[^>]+>)?\(([\s\S]*)\)\s*}?\s*$/,
        );
        const initial = read(remember?.[1] ?? init);
        const key = scope.path + '.' + id;
        if (remember || kind === 'var') {
          if (!Object.hasOwn(values, key) || typeof values[key] !== typeof initial) values[key] = initial;
          // A fresh parse creates fresh enum objects. Preserve the selected
          // name and use its latest label for comparisons and display.
          if (initial?.enumType) {
            const choices = property(scope.names, initial.enumType);
            values[key] = property(choices, values[key]?.name) ?? initial;
          }
          scope.keys[id] = key;
          scope.names[id] = values[key];
        } else scope.names[id] = initial;
        continue;
      }
      const { positional: p, named: a } = namedArgs(args);
      if (['LaunchedEffect', 'SideEffect', 'DisposableEffect'].includes(kind)) {
        warnings.add(kind + ' needs the app on line ' + node.line);
        continue;
      }
      if (['items', 'itemsIndexed', 'forEach', 'forEachIndexed', 'let', 'repeat'].includes(kind)) {
        const from = read(a.items ?? a.count ?? p[0]);
        const list =
          kind === 'let'
            ? from == null
              ? []
              : [from]
            : Number.isInteger(from)
              ? Array.from({ length: Math.min(from, 100) }, (_, i) => i)
              : from;
        if (!Array.isArray(list)) {
          warnings.add('Unknown list on line ' + node.line);
          continue;
        }
        const group = nextPath(scope, kind);
        const unpack = node.lambda?.startsWith('(');
        const params = (unpack ? node.lambda.slice(1, -1) : node.lambda || 'it')
          .split(',')
          .map((key) => key.trim());
        const indexed = kind.endsWith('Indexed');
        list.slice(0, 100).forEach((item, i) =>
          render(
            parent,
            body,
            {
              ...scope,
              path: group + '/' + i,
              names: {
                ...scope.names,
                ...(unpack
                  ? { [params[0]]: item?.first, [params[1]]: item?.second, [params[2]]: item?.third }
                  : indexed
                    ? { [params[0]]: i, [params[1]]: item }
                    : { [params[0]]: item }),
              },
              keys: { ...scope.keys },
            },
            depth + 1,
          ),
        );
        continue;
      }
      if (kind === 'invoke' || kind === 'content') {
        if (scope.slot) render(parent, scope.slot.body, scope.slot.scope, depth + 1);
        continue;
      }
      const fn = local.get(scope.file + '#' + kind) ?? components.get(kind);
      if (fn) {
        expand(parent, fn, { ...scope, path: nextPath(scope, kind) }, node, depth);
        continue;
      }
      const toggle = kind === 'Switch' || kind === 'Checkbox';
      const btn = controls.has(kind);
      const field = kind === 'TextField' || kind === 'OutlinedTextField';
      const el = add(parent, kind, node, scope, btn ? 'button' : field ? 'input' : 'div');
      const modifier = a.modifier ?? p.find((s) => /^([Mm]odifier)\b/.test(s));
      let click = layout(el, read(modifier) ?? modifier, a, scope);
      const label = (raw) => {
        const v = read(raw);
        if (v === undefined) warnings.add('Missing text on line ' + node.line);
        return v ?? '…';
      };
      if (kind === 'Text') {
        el.textContent = label(a.text ?? p[0]);
        typography(el, a);
      } else if (kind === 'ScreenTitle') {
        // A file imported alone may use a shared heading declared elsewhere.
        const stack = add(el, 'Column', node, scope);
        const title = add(stack, 'Title', node, scope);
        title.textContent = label(a.title ?? p[0]);
        const subtitle = read(a.subtitle ?? p[1]);
        if (subtitle) add(stack, 'Subtitle', node, scope).textContent = subtitle;
      } else if (kind === 'Icon') {
        const symbol = String(read(a.imageVector ?? p[0]))
          .split('.')
          .at(-1);
        icon(el, symbol, read(a.contentDescription ?? p[1]));
        if (!Object.hasOwn(symbols, symbol)) warnings.add('Placeholder icon on line ' + node.line);
        el.style.color = color(a.tint);
      } else if (btn) {
        el.type = 'button';
        el.disabled = a.enabled !== undefined && !read(a.enabled);
        if (toggle) {
          const checked = !!read(a.checked ?? p[0]);
          click = a.onCheckedChange ?? p[1];
          el.setAttribute('role', kind.toLowerCase());
          el.setAttribute('aria-checked', String(checked));
          el.setAttribute(
            'aria-label',
            read(a.contentDescription) || el.previousElementSibling?.textContent || kind,
          );
          if (click === 'null') {
            click = null;
            el.tabIndex = -1;
            el.style.pointerEvents = 'none';
          }
        } else click = a.onClick ?? p[0] ?? click;
      } else if (field) {
        el.value = read(a.value ?? p[0]) ?? '';
        el.placeholder = read(a.label?.match(/Text\((.+)\)/)?.[1]) ?? '';
        el.setAttribute('aria-label', el.placeholder || 'Text field');
        click = a.onValueChange ?? p[1];
      } else if (kind === 'LinearProgressIndicator') {
        const ratio = read((a.progress ?? p[0])?.replace(/^\{(.+)\}$/, '$1'));
        const progress = document.createElement('progress');
        if (Number.isFinite(ratio)) progress.value = ratio;
        el.append(progress);
      } else if (!containers.has(kind)) {
        warnings.add('Unsupported ' + kind + ' on line ' + node.line);
        if (!body.length) {
          el.remove();
          continue;
        }
      }
      const background = color(
        a.colors?.match(/containerColor\s*=\s*(MaterialTheme\.colorScheme\.\w+|Color\([^)]+\))/)?.[1] ??
          a.color,
      );
      if (background && kind !== 'Text') {
        el.style.backgroundColor = background;
        if (background.includes('--secondaryContainer')) el.style.color = 'var(--onSecondaryContainer)';
      }
      if (click) {
        if (!btn && !field) {
          el.setAttribute('role', el.hasAttribute('aria-checked') ? 'checkbox' : 'button');
          el.tabIndex = 0;
          el.onkeydown = (e) => {
            if (e.target === el && ['Enter', ' '].includes(e.key)) {
              e.preventDefault();
              el.click();
            }
          };
        }
        const action = property(scope.names, click) ?? click;
        el.addEventListener(field ? 'input' : 'click', (event) => {
          event.stopPropagation();
          if (event.altKey && onSource) return;
          const it = field ? el.value : el.getAttribute('aria-checked') === 'false';
          if (typeof action === 'string' && update(action, scope, it, values, onAction)) draw();
        });
      }
      if (a.content === 'content' && scope.slot) render(el, scope.slot.body, scope.slot.scope, depth + 1);
      else if (body.length)
        render(el, body, { ...scope, names: { ...scope.names }, keys: { ...scope.keys } }, depth + 1);
    }
  }
  function draw() {
    const active = document.activeElement;
    const focusable = 'button,input,[tabindex="0"]';
    const index = Array.from(root.querySelectorAll(focusable)).indexOf(active);
    const top = root.scrollTop;
    count = 0;
    calls.clear();
    warnings.clear();
    const start = components.get(name);
    if (!start) throw Error('No composable named ' + name + '.');
    expand(
      fragment,
      start,
      { names: { state: state.sample ?? sample }, keys: {}, strings: state.strings, path: name },
      null,
      0,
    );
    if (!fragment.textContent && !fragment.querySelector('input,button,svg,progress'))
      warnings.add('No visible content could be inferred for this screen.');
    root.replaceChildren(fragment);
    root.scrollTop = top;
    const next = root.querySelectorAll(focusable)[index];
    next?.focus({ preventScroll: true });
    if (next?.tagName === 'INPUT' && active.tagName === 'INPUT')
      next.setSelectionRange(active.selectionStart, active.selectionEnd);
  }
  root.classList.add('compose-content');
  if (onSource)
    root.onpointerdown = (event) => {
      const el = event.target.closest('[data-line]');
      if (event.altKey && el) onSource({ file: el.dataset.file, line: Number(el.dataset.line) });
    };
  draw();
  return { warnings: [...warnings] };
}
