// Tests the widgets on the whole phone, and says which app, screen and file each one
// belongs to. `npm run test:widgets` and the agent's `test_widgets` both use it.
import { localWidgets, widgetList } from './pack.js';

const sizes = {
  systemSmall: 'Small',
  systemMedium: 'Medium',
  systemLarge: 'Large',
  systemExtraLargePortrait: 'Extra large',
  accessoryCircular: 'Round, Lock Screen',
  accessoryRectangular: 'Wide, Lock Screen',
  accessoryInline: 'Line, Lock Screen',
};
const isHome = (family) => family.startsWith('system');
// TCGer's widgets come from this folder of its repository.
const folder = 'mobile-apps/ios/TCGer/TCGerWidgets/';
const looks = {
  Light: {},
  Dark: { appearance: 'dark' },
  Clear: { appearance: 'dark', clear: true },
  'Largest text': { dynamic_type: 'xxxLarge' },
};
const styles = { Light: 'default', Dark: 'dark', Clear: 'clear' };

/** The file of a widget, as `find_source` and an editor have it. */
export const fileOf = ({ file, kind }) =>
  file ? file.replace(/^TCGer\//, folder) : `scripts/apps/phone/widgets.jsx (${kind})`;
/** The view in the viewer that is the same screen as this address. */
export function viewOf(views, url) {
  const key = (address) => {
    const { pathname, searchParams } = new URL(address, 'http://localhost/');
    return pathname + '?' + (searchParams.get('ap-view') || searchParams.get('view') || '');
  };
  return url && views.find((row) => row.url && key(row.url) === key(url));
}

/** A phone of its own. The widgets come from the files here if they are the same commit. */
async function phone(browser, base, sources) {
  const context = await browser.newContext({
    viewport: { width: 402, height: 874 },
    hasTouch: true,
    serviceWorkers: 'block',
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', ({ message }) => errors.push(message));
  await page.route('**/lab/widgets/source.json', async (route) => {
    if (sources) return route.fulfill({ contentType: 'application/json', body: sources });
    const answer = await route.fetch();
    let same;
    try {
      const { commit } = JSON.parse(widgetList());
      same = commit === (await answer.json()).commit;
    } catch {
      same = false;
    }
    return same
      ? route.fulfill({ contentType: 'application/json', body: localWidgets() })
      : route.fulfill({ response: answer });
  });
  // Nothing turns or moves by itself while it is tested.
  await page.addInitScript(() => localStorage.setItem('apppath-phone', JSON.stringify({ home: [] })));
  const url = new URL('lab/phone/', base);
  url.search = '?ap-device=iphone-17-pro&ap-location=unbc&ap-motion=reduce&ap-scheme=light';
  const response = await page.goto(url.href);
  if (!response?.ok()) throw Error('This site has no whole phone. Build it with npm run build:host.');
  await page.waitForSelector('html[data-phone=ready]');
  return { page, errors, close: () => context.close() };
}

// In the page: whether a picture shows something, and a small copy of it for the report.
const inspect = async (src) => {
  const image = Object.assign(new Image(), { src });
  await image.decode();
  const { naturalWidth: width, naturalHeight: height } = image;
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, width, height);
  const colours = new Set();
  for (let i = 0; i < data.length; i += 4 * 7)
    colours.add(
      (data[i] >> 4) * 4096 + (data[i + 1] >> 4) * 256 + (data[i + 2] >> 4) * 16 + (data[i + 3] >> 4),
    );
  return { width, height, colours: colours.size, picture: canvas.toDataURL() };
};

/** Draws one of TCGer's widgets in every size and look, and with every choice. */
async function drawTheirs(page, widget, report) {
  if (widget.control) {
    const found = await page.evaluate(
      `(async () => (${inspect})((await window.appPathPhone.widgets.symbol(${JSON.stringify(widget.control.symbol)})).src))()`,
    );
    report.check(`symbol “${widget.control.symbol}”`, found.colours > 1, 'Nothing was drawn.');
    report.pictures.push({ ...found, title: 'Control' });
    report.links.add(widget.control.url);
    return;
  }
  const draw = (request) =>
    page.evaluate(
      `(async () => {
        const drawn = await window.appPathPhone.widgets.draw(${JSON.stringify(request)});
        return { ...drawn, ...(await (${inspect})(drawn.src)) };
      })().catch(({ message }) => ({ error: message }))`,
    );
  for (const family of widget.families) {
    let first;
    for (const [look, settings] of Object.entries(looks)) {
      // The Lock Screen has one look.
      if (!isHome(family) && ['Dark', 'Clear'].includes(look)) continue;
      const found = await draw({ kind: widget.kind, family, ...settings });
      const what = `${sizes[family]}, ${look.toLowerCase()}`;
      if (found.error) {
        report.check(what, false, found.error);
        continue;
      }
      first ??= found;
      report.check(what, found.colours > 2, 'The picture is empty.');
      report.check(`${what}, in full`, !found.lost?.length, found.lost?.join(' '));
      for (const message of found.short || []) report.notes.push(`${what}: ${message}`);
      // A look may not change the words, and neither may larger letters.
      report.check(
        `${what}: the same words`,
        found.text === first.text,
        `“${found.text}”, not “${first.text}”`,
      );
      report.pictures.push({ ...found, title: `${sizes[family]}, ${look}` });
      if (found.link) report.links.add(found.link);
      if (look === 'Light' && found.text) report.words ??= found.text;
    }
  }
  for (const { name, title, choices } of widget.parameters) {
    const seen = new Map();
    for (const [value, label] of choices) {
      const family = widget.families[0];
      const found = await draw({ kind: widget.kind, family, chosen: value === '' ? {} : { [name]: value } });
      const ok = !found.error && found.colours > 2;
      report.check(`${title}: ${label}`, ok, found.error || 'The picture is empty.');
      if (!ok || value === '') continue;
      if (found.link) report.links.add(found.link);
      seen.set(found.text + found.link + found.picture, label);
      report.pictures.push({ ...found, title: `${title}: ${label}` });
    }
    const real = choices.filter(([value]) => value !== '').length;
    report.check(`${title} changes it`, seen.size === real, 'Two choices look the same and open the same.');
  }
}

/** Draws one of the phone's own widgets where it is used: on the home screen. */
async function drawOwn(page, widget, report) {
  for (const family of widget.families) {
    for (const [look, style] of Object.entries(styles)) {
      if (!isHome(family)) continue;
      await page.evaluate(
        ([kind, size, style]) =>
          window.appPathPhone.widgets.show([{ kind, size }], { style, mode: 'always' }),
        [widget.kind, family, style],
      );
      const node = page.locator(`.ph-pages .ph-widget[data-kind="${widget.kind}"][data-family=${family}]`);
      await node.waitFor();
      await page.evaluate(() =>
        Promise.all([...document.images].map((image) => image.decode().catch(() => {}))),
      );
      await page.waitForTimeout(350);
      const shot = await node.screenshot();
      const found = await page.evaluate(`(${inspect})('data:image/png;base64,${shot.toString('base64')}')`);
      report.check(`${sizes[family]}, ${look.toLowerCase()}`, found.colours > 2, 'The picture is empty.');
      report.pictures.push({ ...found, title: `${sizes[family]}, ${look}` });
    }
  }
  await page.evaluate(() => window.appPathPhone.widgets.show([], { style: 'default' }));
}

/** Taps widgets on the home screen, and looks which app and screen come. */
async function tapOn(page, widget, report, views) {
  const family = widget.families?.find(isHome);
  if (!family) return;
  const [parameter] = widget.parameters;
  // Each choice can open another screen.
  const ways =
    widget.app === 'tcger' && parameter
      ? parameter.choices
          .filter(([value]) => value)
          .map(([value, label]) => [{ [parameter.name]: value }, label])
      : [[{}]];
  const opened = new Set();
  for (const [chosen, label] of ways) {
    await page.evaluate(
      ([kind, size, chosen]) => window.appPathPhone.widgets.show([{ kind, size, chosen }]),
      [widget.kind, family, chosen],
    );
    const node = page.locator('.ph-pages .ph-widget');
    await node.waitFor();
    if (widget.app === 'tcger') await node.locator('img').waitFor();
    const words = (await node.getAttribute('aria-label')).replace(/^TCGer widget\. /, '');
    await node.tap();
    const end = await page
      .waitForFunction(
        () => {
          const alert = document.querySelector('[role=alertdialog]');
          if (alert) return { alert: alert.innerText };
          const front = document.querySelector('.ph-window:not([aria-hidden])');
          if (!front || document.documentElement.dataset.shows === 'home') return undefined;
          const frame = front.querySelector('iframe');
          const text = frame ? frame.contentDocument?.body?.innerText : front.innerText;
          // A screen drawn on a canvas has no text, but its page says when it is ready.
          const ready = text?.trim() || frame?.contentDocument?.querySelector('canvas, [aria-label]');
          return ready ? { app: front.dataset.app, url: frame?.getAttribute('src') } : undefined;
        },
        undefined,
        { timeout: 30000 },
      )
      .then(
        (handle) => handle.jsonValue(),
        () => ({}),
      );
    const of = label ? ` (${label})` : '';
    if (end.alert) {
      // The phone says that this preview has no such screen, and where the widget leads.
      report.check(`A tap${of}`, true);
      report.opens.push({ choice: label, missing: end.alert.split('\n').filter(Boolean)[1] || end.alert });
      await page.getByRole('alertdialog').getByRole('button').last().tap();
    } else {
      report.check(
        `A tap${of} opens ${widget.app}`,
        end.app === widget.app,
        `It opened ${end.app || 'nothing'}.`,
      );
      await page.waitForTimeout(500);
      const said = await page
        .evaluate(async () => {
          const front = document.querySelector('.ph-window:not([aria-hidden])');
          const { readAloud } = await import(new URL('../views/accessibility.js', location.href).href);
          return readAloud(front.querySelector('iframe')?.contentWindow || window)
            .map(({ speech }) => speech)
            .join('\n');
        })
        .catch(() => '');
      const view = viewOf(views, end.url);
      const both = [...new Set(words.split(', '))].filter((word) => word.length > 1 && said.includes(word));
      report.opens.push({
        ...{ choice: label, app: end.app, url: end.url, both },
        ...(view && { view: view.id, title: view.title }),
      });
      opened.add(end.url);
    }
    await page.evaluate(() => window.appPathPhone.home());
    await page.waitForFunction(() => document.documentElement.dataset.shows === 'home');
  }
}

/** The menu of an app's icon has the sizes of all its widgets. */
async function iconOf(page, app, widgets, problems) {
  await page.evaluate(() => window.appPathPhone.widgets.show([]));
  const icon = page.locator(`.ph-home [data-app=${app}]`).first();
  if (!(await icon.count())) return;
  await icon.dispatchEvent('contextmenu');
  const menu = page.getByRole('menu');
  await menu.waitFor();
  const offered = await menu
    .getByRole('menuitemradio')
    .evaluateAll((all) =>
      all.map((node) => node.getAttribute('aria-label')).filter((name) => name !== 'App icon'),
    );
  await page.keyboard.press('Escape');
  await menu.waitFor({ state: 'detached' });
  const has = new Set(widgets.flatMap(({ families = [] }) => families.filter(isHome)));
  const wanted = Object.keys(sizes)
    .filter((size) => has.has(size))
    .map((size) => sizes[size] + ' widget');
  if (wanted.join() !== offered.join())
    problems.push(`The icon of ${app} offers ${offered.join(', ') || 'no sizes'}, not ${wanted.join(', ')}.`);
}

// In the page: all pictures on one sheet, a row for each widget.
const sheet = async (rows) => {
  const [side, tall, left, head] = [210, 150, 12, 30];
  const most = Math.max(...rows.map(({ pictures }) => Math.min(8, pictures.length)));
  const lines = rows.flatMap(({ title, pictures }) => {
    const parts = [];
    for (let i = 0; i < pictures.length; i += 8) parts.push([i ? '' : title, pictures.slice(i, i + 8)]);
    return parts;
  });
  const canvas = Object.assign(document.createElement('canvas'), {
    width: most * side + 2 * left,
    height: lines.reduce((all, [title]) => all + tall + (title ? head : 0) + 24, 2 * left),
  });
  const context = canvas.getContext('2d');
  const ground = context.createLinearGradient(0, 0, 0, canvas.height);
  ground.addColorStop(0, '#6f7fa6');
  ground.addColorStop(1, '#8d6f88');
  context.fillStyle = ground;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#fff';
  let y = left;
  for (const [title, pictures] of lines) {
    if (title) {
      context.font = '600 17px system-ui';
      context.fillText(title, left, y + 19);
      y += head;
    }
    context.font = '12px system-ui';
    for (const [i, { picture, title: below }] of pictures.entries()) {
      const image = Object.assign(new Image(), { src: picture });
      await image.decode();
      const scale = Math.min((side - 14) / image.width, tall / image.height, 0.5);
      const [width, height] = [image.width * scale, image.height * scale];
      context.drawImage(image, left + i * side, y, width, height);
      context.fillText(below, left + i * side, y + tall + 15, side - 14);
    }
    y += tall + 24;
  }
  return canvas.toDataURL().split(',')[1];
};

const wordsIn = (widget) =>
  [widget.kind, widget.name, widget.app, widget.description].join(' ').toLowerCase();
export const chosenOnes = (widgets, name = '') => {
  const found = widgets.filter((widget) =>
    name
      .toLowerCase()
      .split(/\s+/)
      .every((word) => wordsIn(widget).includes(word)),
  );
  if (!found.length)
    throw Error(`No widget is called “${name}”. There are: ${widgets.map(({ name }) => name).join(', ')}.`);
  return found;
};
/** All widgets with the screen that each opens, without testing them. */
export async function listWidgets(browser, base, views = []) {
  const it = await phone(browser, base);
  try {
    const found = await it.page.evaluate(async () => {
      const { list, draw, screenOf } = window.appPathPhone.widgets;
      const rows = [];
      for (const widget of await list()) {
        const [family] = widget.families || [];
        const theirs = widget.kind.includes(':') && family;
        const link =
          widget.control?.url ||
          (theirs &&
            (await draw({ kind: widget.kind, family }).then(
              (drawn) => drawn.link,
              () => undefined,
            )));
        rows.push({ widget, link, ...(link ? screenOf(link) : {}) });
      }
      return rows;
    });
    return found.map(({ widget, link, url, missing }) => {
      const view = viewOf(views, url);
      const opens = { link, url, missing, app: widget.app, view: view?.id, title: view?.title };
      return { widget, file: fileOf(widget), opens: [opens] };
    });
  } finally {
    await it.close();
  }
}

/**
 * Tests the widgets whose name has these words, or all. Gives { rows, problems, picture }:
 * a row has the widget, its checks, what a tap opens and its source file. `sources` are
 * other files than the phone would read, as localWidgets() gives them.
 */
export async function checkWidgets(browser, base, { name, views, sources } = {}) {
  views ||= await (await fetch(new URL('lab/views/catalogue.json', base))).json().catch(() => []);
  const phones = await Promise.all([0, 1, 2].map(() => phone(browser, base, sources)));
  const [first, second, third] = phones.map(({ page }) => page);
  try {
    const all = await first.evaluate(() => window.appPathPhone.widgets.list());
    const wanted = chosenOnes(all, name);
    const rows = wanted.map((widget) => {
      const row = {
        widget,
        file: fileOf(widget),
        checks: [],
        notes: [],
        pictures: [],
        links: new Set(),
        opens: [],
      };
      row.check = (what, ok, problem) => row.checks.push({ what, ok, ...(!ok && { problem }) });
      return row;
    });
    const problems = [];
    const isTheirs = ({ widget }) => widget.kind.includes(':');
    const inTurn = async (rows, act) => {
      for (const row of rows)
        await act(row).catch((error) => row.check('It can be tested', false, error.message.split('\n')[0]));
    };
    await Promise.all([
      inTurn(rows.filter(isTheirs), (row) => drawTheirs(first, row.widget, row)),
      inTurn(
        rows.filter((row) => !isTheirs(row)),
        (row) => drawOwn(second, row.widget, row),
      ),
      (async () => {
        await third.evaluate(() => window.appPathPhone.widgets.list());
        for (const app of new Set(wanted.map(({ app }) => app)))
          await iconOf(
            third,
            app,
            all.filter((widget) => widget.app === app),
            problems,
          );
        await inTurn(rows, (row) => tapOn(third, row.widget, row, views));
      })(),
    ]);
    // A link that no tap went to still has to lead somewhere.
    for (const row of rows)
      for (const link of row.links) {
        const { url, missing } = await first.evaluate(
          (link) => window.appPathPhone.widgets.screenOf(link),
          link,
        );
        row.check(`The link ${link}`, !!(url || missing), 'The phone knows no screen for it.');
        if (!row.opens.length || !row.widget.families)
          row.opens.push({
            link,
            missing,
            url,
            view: viewOf(views, url)?.id,
            title: viewOf(views, url)?.title,
          });
      }
    for (const { errors } of phones) problems.push(...errors.map((error) => 'Error in the page: ' + error));
    const picture = await first.evaluate(
      `(${sheet})(${JSON.stringify(
        rows.map(({ widget, pictures }) => ({
          title: `${widget.name}, ${widget.app === 'tcger' ? 'TCGer' : 'this phone'}`,
          pictures,
        })),
      )})`,
    );
    return {
      rows: rows.map(({ widget, file, checks, notes, opens, words }) => ({
        widget,
        file,
        checks,
        notes,
        opens,
        words,
      })),
      problems,
      failed: rows.flatMap(({ checks }) => checks.filter(({ ok }) => !ok)).length + problems.length,
      picture: Buffer.from(picture, 'base64'),
    };
  } finally {
    await Promise.all(phones.map(({ close }) => close()));
  }
}

const opening = ({ title, view, app, missing, both }) =>
  missing
    ? missing.replace(/\.$/, '')
    : (title ? `“${title}” (${view})` : app || 'a screen') +
      (both?.length ? `, which also says ${both.map((word) => `“${word}”`).join(', ')}` : '');
// Choices that lead to the same place are said once.
const openings = (opens) =>
  [...Map.groupBy(opens, opening)]
    .map(([where, all]) => (all[0].choice ? all.map(({ choice }) => choice).join(', ') + ': ' : '') + where)
    .join('; ');
/** One widget in words: its app, its file and its choices. */
export function sayWidget({ widget, file, opens }) {
  const { kind, name, app, description, families, parameters } = widget;
  return [
    `${name} [${kind}], a ${families ? 'widget' : 'control'} of ${app}. ${description}`,
    `  Sizes: ${families?.map((family) => sizes[family]).join('; ') || 'Control Centre'}`,
    ...parameters.map(
      ({ title, choices }) =>
        `  ${title}: ${choices
          .slice(0, 8)
          .map(([, label]) => label)
          .join(', ')}${choices.length > 8 ? `, and ${choices.length - 8} more` : ''}`,
    ),
    `  Opens: ${openings(opens)}`,
    `  Code: ${file}`,
  ].join('\n');
}
/** The report in words, what is wrong first. */
export function sayReport({ rows, problems, failed }) {
  const count = rows.reduce((all, { checks }) => all + checks.length, 0);
  return [
    `${rows.length} ${rows.length === 1 ? 'widget' : 'widgets'}, ${count} checks, ${failed ? failed + ' did not pass' : 'all passed'}.`,
    ...problems.map((problem) => '✖ ' + problem),
    ...rows.flatMap((row) => {
      const wrong = row.checks.filter(({ ok }) => !ok);
      return [
        '',
        `${wrong.length ? '✖' : '✔'} ${row.widget.name} [${row.widget.kind}], ${row.checks.length} checks`,
        ...wrong.map(({ what, problem }) => `  ✖ ${what}: ${problem}`),
        ...row.notes.slice(0, 4).map((note) => '  Note: ' + note),
        row.opens.length && '  Opens ' + openings(row.opens),
        '  Code: ' + row.file,
      ].filter(Boolean);
    }),
  ].join('\n');
}
