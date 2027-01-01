// Finds the widgets in Swift source by reading it as text: what each is called, its
// sizes, what a person can choose for it, and what gives it its data. Like
// github/swift.js it does not have to be right about everything. What it cannot
// read is left out, and the engine draws what it can.
import { closings, onlyCode, top, typesOf, wordsOf } from '../github/parse.js';

// The families that this phone has a place for, with the words of a person.
export const families = {
  systemSmall: { name: 'Small', place: 'home' },
  systemMedium: { name: 'Medium', place: 'home' },
  systemLarge: { name: 'Large', place: 'home' },
  systemExtraLargePortrait: { name: 'Extra large', place: 'home' },
  accessoryCircular: { name: 'Round', place: 'lock' },
  accessoryRectangular: { name: 'Wide', place: 'lock' },
  accessoryInline: { name: 'Line', place: 'lock' },
};
// What a widget without supportedFamilies has.
const usual = ['systemSmall', 'systemMedium', 'systemLarge'];
const most = 60;

/** The text between the brackets after `pattern`, once in the code and once as it was written. */
function inside({ code, text }, ends, pattern) {
  const match = code.match(pattern);
  if (!match) return undefined;
  const open = match.index + match[0].length - 1;
  const close = ends.get(open);
  return close && { code: code.slice(open + 1, close), text: text.slice(open + 1, close) };
}
/** The first words in quotes, without what Swift would put into them. */
export const words = (text = '') => {
  const found = text.match(/"((?:[^"\\\n]|\\.)*)"/)?.[1];
  return found && !found.includes('\\(') ? found.replace(/\\(.)/g, '$1') : undefined;
};
/** `name: value` in a list of arguments, as it was written. */
function argument({ code, text }, name) {
  const flat = top(code);
  // Words in quotes are blank in the code, so the spaces after the colon stay.
  const match = flat.match(new RegExp(`(?:^|,)\\s*${name}\\s*:`));
  if (!match) return undefined;
  const from = match.index + match[0].length;
  const end = flat.indexOf(',', from);
  return text.slice(from, end < 0 ? undefined : end).trim();
}

/** What a person can choose: the @Parameter lines of the widget's intent. */
function parametersOf(intent, types) {
  if (!intent) return [];
  const ends = closings(intent.code);
  const found = [];
  for (const match of intent.code.matchAll(/@Parameter\b\s*(\()?/g)) {
    const open = match[1] ? match.index + match[0].length - 1 : undefined;
    const from = open === undefined ? match.index + match[0].length : ends.get(open) + 1;
    const [, name, type, optional] =
      intent.code.slice(from).match(/^\s*(?:\w+\s+)*?var\s+(\w+)\s*:\s*([\w.]+)\s*(\?)?/) || [];
    if (!name) continue;
    const list = open !== undefined && {
      code: intent.code.slice(open + 1, from - 1),
      text: intent.text.slice(open + 1, from - 1),
    };
    const row = {
      name,
      type,
      title: words(list ? argument(list, 'title') : '') || wordsOf(name),
      optional: !!optional,
      usual: list ? argument(list, 'default') : undefined,
    };
    const parent = (one) => types.find((it) => it.name === type && it.parents.includes(one));
    const cases = parent('AppEnum');
    const entity = parent('AppEntity');
    if (cases) row.choices = casesOf(cases);
    else if (entity) {
      row.query = entity.code.match(/\bdefaultQuery\b[^\n]*?\b([A-Z]\w*)\s*\(/)?.[1];
      if (!row.query) continue;
    } else if (type === 'Bool')
      row.choices = [
        ['true', 'On'],
        ['false', 'Off'],
      ];
    // Free text and numbers have no field here yet. The widget keeps its own.
    else continue;
    found.push(row);
  }
  return found;
}
function casesOf({ code, text }) {
  const flat = top(code);
  const names = [...flat.matchAll(/(?:^|\n|;)\s*case\s+([^\n;:]+)/g)].flatMap(([, list]) =>
    list.split(',').map((name) => name.trim().match(/^`?(\w+)/)?.[1]),
  );
  const shown = inside({ code, text }, closings(code), /\bcaseDisplayRepresentations\b[^=\n{]*=\s*\[/);
  const titles = new Map(
    [...(shown?.text || '').matchAll(/\.(\w+)\s*:\s*[^"\n]*"((?:[^"\\\n]|\\.)*)"/g)].map(
      ([, name, title]) => [name, title],
    ),
  );
  return [...new Set(names.filter(Boolean))].map((name) => ['.' + name, titles.get(name) || wordsOf(name)]);
}

/** A control for Control Centre: a picture, a name and the link that it opens. */
function controlOf(type, about) {
  const url = type.text.match(/\bURL\s*\(\s*string\s*:\s*"([^"\\\n]+)"/)?.[1];
  const symbol = type.text.match(/\bsystem(?:Image|Name)\s*:\s*"([\w.]+)"/)?.[1];
  return symbol && { ...about, control: { symbol, url } };
}

/** What the #Preview(as:) of a widget gives it, by the name of the widget. */
function shownIn(files) {
  const found = new Map();
  for (const text of Object.values(files)) {
    if (typeof text !== 'string' || !/#Preview\s*\([^)]*\bas\s*:/.test(text)) continue;
    const code = onlyCode(text);
    const ends = closings(code);
    for (const { index, 0: start } of code.matchAll(/#Preview\s*\(/g)) {
      const close = ends.get(index + start.length - 1) ?? index;
      if (!/\bas\s*:\s*(?:WidgetFamily)?\./.test(code.slice(index, close))) continue;
      const open = code.indexOf('{', close);
      const end = ends.get(open);
      const [, name] = code.slice(open, end).match(/\b([A-Z]\w*)\s*\(/) || [];
      const [given] = (end && code.slice(end + 1).match(/^\s*timeline(?:Provider)?\s*:\s*\{/)) || [];
      const last = given && ends.get(end + given.length);
      if (name && last && !found.has(name)) found.set(name, text.slice(end + 1, last + 1).trim());
    }
  }
  return found;
}

/**
 * The widgets in `files`, { name: text }. Each has its type, a name, a description,
 * its families, its parameters, and how the engine gets an entry for it. They are in
 * the order of their bundle. `types` are the ones of the files, if they are known.
 */
export function findWidgets(files, types) {
  if (!types) {
    types = [];
    for (const [file, text] of Object.entries(files))
      if (typeof text === 'string' && file.endsWith('.swift'))
        types.push(...typesOf(file, text, onlyCode(text)));
  }
  if (!types.some(({ parents }) => parents.includes('Widget') || parents.includes('ControlWidget')))
    return [];
  const shown = shownIn(files);
  const bundle = types
    .filter(({ parents }) => parents.includes('WidgetBundle'))
    .map(({ code }) => code)
    .join();
  const at = ({ type }) => {
    const place = bundle.search(new RegExp(`\\b${type}\\s*\\(`));
    return place < 0 ? Infinity : place;
  };
  const found = [];
  for (const type of types) {
    if (found.length >= most) break;
    const isControl = type.parents.includes('ControlWidget');
    // The engine makes it from outside its file, by its name.
    if (!(isControl || type.parents.includes('Widget')) || type.hidden || type.generic || type.nested)
      continue;
    const ends = closings(type.code);
    const said = (name) => words(inside(type, ends, new RegExp(`\\.${name}\\s*\\(`))?.text);
    const about = {
      type: type.name,
      file: type.file,
      name:
        said(isControl ? 'displayName' : 'configurationDisplayName') ||
        wordsOf(type.name.replace(/(?:Control)?Widget$/, '') || type.name),
      description: said('description') || '',
    };
    if (isControl) {
      const control = controlOf(type, about);
      if (control) found.push(control);
      continue;
    }
    const configuration = inside(
      type,
      ends,
      /\b(?:Static|AppIntent|Intent)Configuration\s*(?:<[^>\n]*>)?\s*\(/,
    );
    // A Live Activity has no place here, and no timeline.
    if (!configuration) continue;
    const listed = inside(type, ends, /\.supportedFamilies\s*\(/)?.code;
    const asked = listed ? [...listed.matchAll(/\.(\w+)/g)].map(([, name]) => name) : usual;
    const provider = argument(configuration, 'provider');
    const providerType = types.find(({ name }) => name === provider?.match(/^\w+/)?.[0]);
    const intentName = argument(configuration, 'intent')?.replace(/\.self$/, '');
    const intent = types.find(({ name, word }) => name === intentName && word === 'struct');
    found.push({
      ...about,
      families: Object.keys(families).filter((family) => asked.includes(family)),
      provider,
      style: ['TimelineProvider', 'AppIntentTimelineProvider'].find((name) =>
        providerType?.parents.includes(name),
      ),
      intent: intent?.name,
      parameters: parametersOf(intent, types),
      shown: shown.get(type.name),
    });
  }
  return found
    .filter(({ control, families: sizes, provider }) => control || (sizes.length && provider))
    .sort((a, b) => at(a) - at(b) || (a.name < b.name ? -1 : 1));
}
