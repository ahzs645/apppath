// Walk the real apps and record every screen, the taps between them and a
// picture of each. With --check, replay the recorded map instead and report
// the screens that can no longer be reached. ATLAS.md says how it goes about it.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { coverageOf, openedViews, printCoverage } from '../views/component-index.js';
import { addressOf, staysIn } from './address.js';
import {
  alike,
  isBack,
  isFamiliar,
  isState,
  keepIds,
  keysOf,
  matchScreens,
  nameOf,
  nextTask,
  planTasks,
  ownItems,
  place,
  remembers,
  sameKind,
  sameSheet,
  stateName,
  taskKey,
  tasksOf,
  uniqueNames,
  waysFrom,
} from './model.js';
import { whyNever } from './never.js';
import { cutOff, isNamed, ruleOf, unmatched } from './plan.js';
import { appIds, loadApp, savePlan, sessionFile } from './settings.js';
import { watch } from './watch.js';

const { values } = parseArgs({
  options: {
    app: { type: 'string', default: 'tcger,pgmaps' },
    apps: { type: 'string' },
    window: { type: 'string', default: '' },
    screens: { type: 'string' },
    depth: { type: 'string' },
    seconds: { type: 'string' },
    workers: { type: 'string', default: '2' },
    out: { type: 'string', default: fileURLToPath(new URL('data', import.meta.url)) },
    check: { type: 'boolean', default: false },
    only: { type: 'string', default: '' },
    rename: { type: 'boolean', default: false },
    'save-signed-in': { type: 'boolean', default: false },
    watch: { type: 'boolean', default: false },
    port: { type: 'string', default: '4690' },
    verbose: { type: 'boolean', default: false },
  },
});
const base = process.env.PAGES_URL;
const ids = values.app === 'all' ? appIds(values.apps) : values.app.split(',');
const apps = ids.map((id) => {
  const app = loadApp(id, values.apps);
  for (const key of ['screens', 'depth', 'seconds']) if (values[key]) app.limits[key] = Number(values[key]);
  assert(base || /^https?:/.test(app.url), 'Set PAGES_URL to a built Pages site');
  app.start = new URL(app.url, base).href;
  // Paths are written from the site's own address, not from the first page.
  app.site = base && new URL(app.url, base).origin === new URL(base).origin ? base : app.start;
  app.state = sessionFile(app, { keep: values['save-signed-in'] });
  if (values.window) app.windows = app.windows.filter(({ id }) => id === values.window);
  assert(app.windows.length, `${app.title} has no window ${values.window}`);
  return app;
});
const workers = Number(values.workers);
const log = (...words) => values.verbose && console.log(...words);

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('page.js', import.meta.url))],
  bundle: true,
  format: 'iife',
  globalName: 'AppPathScreen',
  write: false,
});
const components = JSON.parse(readFileSync(new URL('../views/components.json', import.meta.url), 'utf8'));
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});

// Stopped, or the browser is gone. Half a map must not take the place of the
// saved one.
let finished = false;
browser.on('disconnected', () => {
  if (finished) return;
  console.error('The browser was closed, so nothing was saved');
  process.exit(1);
});

async function session(app, window) {
  const web = app.kind === 'web';
  const context = await browser.newContext({
    viewport: { width: window.width, height: window.height },
    ...(window.touch && { hasTouch: true, isMobile: true }),
    ...(app.state && { storageState: app.state }),
    acceptDownloads: false,
  });
  await context.addInitScript(() => {
    window.chrome ??= {};
    // Another site that the app wants to open is noted and stays closed.
    window.appPathOpened = [];
    window.open = (url) => {
      if (url) window.appPathOpened.push(String(url));
      return null;
    };
  });
  await context.addInitScript({
    content: outputFiles[0].text + '\nglobalThis.AppPathScreen = AppPathScreen;',
  });
  const stays = (href) => staysIn(href, app.site, app);
  let page, refused;
  async function begin() {
    page = await context.newPage();
    page.on('popup', (popup) => popup.close());
    page.on('dialog', (dialog) => dialog.dismiss());
    // Whatever tries to leave, the page itself never does.
    await page.route(
      (url) => /^https?:$/.test(url.protocol) && !stays(url.href),
      (route) => {
        const request = route.request();
        if (!request.isNavigationRequest() || request.frame() !== page.mainFrame()) return route.continue();
        refused = request.url();
        return route.abort('aborted');
      },
    );
  }
  await begin();
  // A press can load another page in the middle of a question, and an app can
  // hang. Then the page is replaced.
  async function ask(question, about) {
    for (let tries = 0; ; tries++) {
      let timer;
      const late = new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('The app does not answer')), 30000);
      });
      try {
        return await Promise.race([page.evaluate(question, about), late]);
      } catch (error) {
        if (error.message === 'The app does not answer') {
          page.close().catch(() => {});
          await begin();
        }
        if (tries > 20 || !/context|navigat|undefined/i.test(error.message)) throw error;
        await page.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => {});
        await page.waitForTimeout(150);
      } finally {
        clearTimeout(timer);
      }
    }
  }
  const index = app.source && { [app.source]: components[app.source] };
  async function read() {
    const look = await ask((about) => AppPathScreen.look(document, about), { web });
    if (web) {
      look.address = addressOf(look.href, app.site, app);
      // Links to /users/1 and /users/2 are two rows of one list.
      for (const item of look.items)
        if (/^https?:/.test(item.href)) item.group = addressOf(item.href, app.site, app);
    }
    return look;
  }
  // Sent once for each page that loads, because the list is long.
  const views = async () => {
    if (!index) return undefined;
    if (!(await ask(() => !!window.appPathIndex)))
      await ask((list) => void (window.appPathIndex = list), index);
    return ask(() => AppPathScreen.viewsOf(window, window.appPathIndex));
  };
  const settled = ({ items, heading, busy }) =>
    JSON.stringify([items.map(({ kind, name, box }) => [kind, name, box]), heading, busy]);
  // Screens that say "Loading" and never finish are waited for once.
  const slow = new Set();
  // Wait for the push, sheet or list to finish: two equal readings in a row.
  // After a press, `before` is what was there. A slow app needs a moment to answer.
  async function settle(least = web ? 350 : 600, before = '') {
    await page.waitForTimeout(least);
    const from = Date.now();
    let last, look;
    for (;;) {
      look = await read();
      const text = settled(look);
      const passed = Date.now() - from;
      const key = look.address + '\n' + look.heading;
      const answered = text !== before || passed > 2000;
      const patience = look.busy ? (slow.has(key) ? 1500 : app.limits.loading * 1000) : 6000;
      if (look.items.length && text === last && !look.busy && answered) break;
      if (passed > patience) {
        if (look.busy) slow.add(key);
        break;
      }
      last = text;
      await page.waitForTimeout(250);
    }
    const parts = await views();
    return parts ? { ...look, views: parts } : look;
  }
  async function press(step, patience = 3) {
    refused = undefined;
    await ask(() => window.appPathOpened.splice(0)).catch(() => {});
    // The control can depend on data that is still loading.
    for (const from = Date.now(), wait = patience * 1000; ;) {
      const ready = await ask((step) => {
        const found = AppPathScreen.find(document, step);
        return !!found && !found.off;
      }, step);
      if (ready) break;
      if (Date.now() - from > wait) return undefined;
      await page.waitForTimeout(200);
    }
    const before = settled(await read());
    if (!(await ask((step) => AppPathScreen.press(document, step), step))) return undefined;
    const look = await settle(undefined, before);
    const opened = await ask(() => window.appPathOpened.splice(0));
    const left = refused || opened.find((href) => !stays(new URL(href, page.url()).href));
    return { ...look, ...(left && { left }) };
  }
  async function start() {
    // What the last visit kept is forgotten, but not a sign-in.
    if (!app.state && page.url().startsWith('http'))
      await ask(() => {
        localStorage.clear();
        sessionStorage.clear();
      }).catch(() => {});
    await page.goto(app.start, { waitUntil: 'domcontentloaded', timeout: 45000 });
    const { show = '', hide = '', controls = 1 } = app.ready || {};
    await page.waitForFunction(
      ([show, hide, controls]) => {
        const seen = (selector) =>
          [...document.querySelectorAll(selector)].some(
            (el) => el === document.documentElement || el.getClientRects().length,
          );
        return (
          (!show || seen(show)) &&
          (!hide || !seen(hide)) &&
          AppPathScreen.describe(document).length >= controls
        );
      },
      [show, hide, controls],
      { timeout: 60000 },
    );
    return settle(700);
  }
  // The first screen, or the one that the steps lead to.
  async function open(path, reached = () => {}) {
    let look = await start();
    await reached(look, 0);
    for (const [i, step] of path.entries()) {
      look = await press(step, 15);
      if (!look) return null;
      await reached(look, i + 1);
    }
    return look;
  }
  return {
    shoot: () => page.screenshot({ type: 'png', scale: 'css' }),
    open,
    press,
    stays,
    close: () => context.close(),
  };
}

// Pictures go into the site, so keep each to about ten or twenty kilobytes.
const encoder = await browser.newPage();
async function shrink(png, width) {
  const data = await encoder.evaluate(
    async ([source, width]) => {
      const blob = await (await fetch('data:image/png;base64,' + source)).blob();
      const picture = await createImageBitmap(blob, { resizeWidth: width, resizeQuality: 'high' });
      const canvas = document.createElement('canvas');
      canvas.width = picture.width;
      canvas.height = picture.height;
      canvas.getContext('2d').drawImage(picture, 0, 0);
      return canvas.toDataURL('image/webp', 0.7).split(',')[1];
    },
    [png.toString('base64'), width],
  );
  return Buffer.from(data, 'base64');
}

// A long list is saved in part.
const mostItems = 150;
const stepOf = ({ kind, name, nth, label }) => ({ kind, name, nth, ...(label && { label }) });
// What the map says of a control. Where it led is in the links.
const tapOf = ({ state, reason, to, plan }) =>
  plan === 'block' && state !== 'never'
    ? 'blocked'
    : plan === 'left'
      ? 'left'
      : state === 'done'
        ? ['missing', 'error'].includes(to)
          ? 'failed'
          : to === 'full'
            ? 'full'
            : 'done'
        : state === 'skipped'
          ? reason
          : state === 'busy'
            ? 'waiting'
            : state;
const pathKey = (path) => path.map(({ kind, name, nth }) => [kind, name, nth].join('\n')).join('\n\n');

// `live` is there when a person watches: it can hold the crawl, end it and
// change the plan.
async function crawl(app, window, live) {
  const { limits } = app;
  const screens = [],
    links = [],
    pictures = new Map(),
    // Ways that worked from a fresh start.
    sure = new Map(),
    // What each control did on the screens where it was pressed.
    seen = new Map();
  const count = { failures: 0, starts: 0, walks: 0, presses: 0 };
  let until = Date.now() + limits.seconds * 1000;
  // What the last crawl called a screen is what a plan calls it.
  const before = saved(app.id)?.screens.filter((one) => (one.window || window.id) === window.id && one.items);
  let phase = 'walking';
  const lists = new Map();
  const listOf = (group) => lists.get(group) || (lists.set(group, lists.size + 1), lists.size);
  const width = window.width > 700 ? 480 : 268;
  let outside;

  const why = (look) => (item) =>
    whyNever(item, { ...app, languages: app.languages || (look.lang ? [look.lang] : []) });
  // The way to every screen, with the fewest presses that are known.
  function repath() {
    const { way } = waysFrom(
      links.filter(({ doubt, cut }) => !doubt && !cut),
      screens[0].id,
    );
    for (const screen of screens.slice(1)) {
      const found = way(screen.id);
      if (!found || (screen.path && found.length >= screen.path.length && !screen.lost)) continue;
      Object.assign(screen, { path: found.map(({ step }) => step), parent: found.at(-1).from, lost: false });
    }
  }
  const called = (screen) =>
    screen.known || screen.key || screen.title || app.names?.[screen.name] || screen.name;
  const ruleFor = (screen) =>
    ruleOf(app.plan, screen.state ? [called(of(screen.of)), called(screen)] : [called(screen)]);
  const taskOf = (screen, { kind, name, nth }) =>
    screen.tasks.find(({ item }) => item.kind === kind && item.name === name && item.nth === nth);
  // A blocked control is not used on the way to another screen either.
  function replan() {
    for (const screen of screens) planTasks(screen.tasks, ruleFor(screen));
    for (const link of links) link.cut = ['block', 'left'].includes(taskOf(of(link.from), link.step)?.plan);
    const gone = cutOff(screens, links, screens[0].id, ({ cut }) => cut);
    for (const screen of screens) {
      if (gone.has(screen.id) || screen.gone) screen.lost = true;
      screen.gone = gone.has(screen.id);
    }
    repath();
  }
  // Waits while a person holds the crawl. That time does not count.
  async function hold() {
    while (live?.held && !live.ending) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      until += 200;
      last += 200;
    }
  }
  async function add(tab, look, from, step) {
    const state =
      !!from && isState(look, from, step) && screens.filter((one) => one.state).length < limits.states;
    const parent = state && from.state ? of(from.of) : from;
    const id = 'n' + (screens.length + 1);
    const screen = {
      id,
      ...look,
      path: from ? [...from.path, stepOf(step)] : [],
      parent: from?.id,
      window: window.id,
      ...(state && { state: true, of: parent.id }),
    };
    screen.name = !from
      ? app.first || nameOf(look)
      : state
        ? stateName(parent, look, step)
        : nameOf(look, step, parent.state ? of(parent.of) : parent);
    const left = from ? ownItems(look, from) : look.items;
    if (left !== look.items) screen.own = left;
    if (before) screen.known = place(before, look)?.title;
    screen.tasks = tasksOf(left, why(look));
    if (screen.path.length >= limits.depth) for (const task of screen.tasks) task.deep = true;
    screens.push(screen);
    planTasks(screen.tasks, ruleFor(screen));
    log(
      '  ',
      state ? 'state ' : 'screen',
      id,
      screen.name,
      '|',
      step?.name || '',
      look.busy ? '(loading)' : '',
    );
    pictures.set(id, await shrink(await tab.shoot(), width));
    return screen;
  }
  const of = (id) => screens.find((screen) => screen.id === id);
  const known = (look) => place(screens, look);
  const confirmed = (screen) => sure.get(pathKey(screen.path)) === screen.id;
  // On the way through the app something can stay open or switched on. What a
  // fresh start shows is the better picture.
  async function renew(tab, screen, look) {
    if (screen.fresh) return;
    screen.fresh = true;
    Object.assign(screen, { items: look.items, busy: look.busy, views: look.views || screen.views });
    // Two cards of a list are one screen. The name is that of the card in the picture.
    if (screen.parent && !screen.state && !look.weak && look.heading && look.heading !== screen.heading) {
      const above = screens.find(({ id }) => id === screen.parent);
      screen.heading = look.heading;
      screen.name = nameOf(look, screen.path.at(-1), above.state ? of(above.of) : above);
    }
    pictures.set(screen.id, await shrink(await tab.shoot(), width));
  }

  function link(from, to, step) {
    if (
      links.some(
        (one) =>
          one.from === from.id &&
          one.to === to.id &&
          one.step.name === step.name &&
          one.step.nth === step.nth,
      )
    )
      return;
    links.push({
      from: from.id,
      to: to.id,
      step: stepOf(step),
      box: step.box,
      ...(remembers(links, step, to.id) && { doubt: true }),
    });
    repath();
  }
  const outsideOf = (href) => {
    outside ||= {
      id: 'outside',
      title: 'Outside the app',
      outside: true,
      window: window.id,
      addresses: [],
      items: [],
      path: [],
    };
    let host = href;
    try {
      const url = new URL(href);
      host = url.origin === new URL(app.site).origin ? url.pathname : url.origin + url.pathname;
    } catch {
      // Shown as it is written.
    }
    if (!outside.addresses.includes(host)) outside.addresses.push(host);
    return host;
  };
  const leave = (from, item, href) =>
    links.push({ from: from.id, to: 'outside', step: stepOf(item), box: item.box, address: outsideOf(href) });

  // Press one control and find out where that leads.
  async function act(tab, from, item, task) {
    count.presses++;
    const look = await tab.press(item);
    tab.look = look;
    if (!look) {
      if (task) Object.assign(task, { state: 'done', to: 'missing' });
      return undefined;
    }
    if (look.left) {
      leave(from, item, look.left);
      if (task) Object.assign(task, { state: 'done', to: 'outside' });
    }
    let to = known(look) || sameSheet(screens, look, from);
    if (!to && task) {
      // Another row of the same list, with a name of its own.
      const others = from.tasks.filter(
        (one) => one.group === task.group && one.state === 'done' && one !== task,
      );
      to = others
        .map((one) => screens.find(({ id }) => id === one.to))
        .find((one) => one && task.item.row !== undefined && sameKind(one, look));
    }
    const room = screens.filter(({ state }) => !state).length < limits.screens;
    if (!to && (room || isState(look, from, item))) to = await add(tab, look, from, item);
    if (task) {
      task.state = 'done';
      task.to ||= to?.id || 'full';
      const key = taskKey(task);
      if (!seen.has(key)) seen.set(key, []);
      seen.get(key).push([from.id, task.to]);
    }
    if (to && to !== from) link(from, to, item);
    if (!to) return undefined;
    // Leave a switch as it was.
    if (to === from && item.kind === 'switch') await tab.press(item);
    return to;
  }

  // What to press next, and how to get there from where the phone is.
  function choose(at) {
    const open = screens.filter((screen) => screen.tasks.length && !screen.gone && (screen.fails || 0) < 3);
    const screenOf = (id) => screens.find((screen) => screen.id === id);
    for (const { tasks } of open)
      for (const task of tasks)
        if (task.state === 'waiting' && isFamiliar(task, seen, screenOf))
          Object.assign(task, { state: 'skipped', reason: 'familiar' });
    const guesses = open.flatMap((screen) =>
      screen.parent
        ? screen.tasks
            .filter(({ state, item }) => state === 'waiting' && isBack(item))
            .slice(0, 1)
            .map(({ item }) => ({ from: screen.id, to: screen.parent, step: item, guess: true }))
        : [],
    );
    const ways =
      at &&
      waysFrom(
        [...links.filter(({ to, doubt, cut }) => to !== 'outside' && !doubt && !cut), ...guesses],
        at.id,
      );
    let best;
    for (const screen of open) {
      const { rows } = ruleFor(screen);
      const task = nextTask(screen.tasks, rows === undefined ? limits : { rows, most: rows });
      if (!task) continue;
      const walk = ways?.cost.get(screen.id) ?? Infinity;
      // A fresh start takes about as long as four presses.
      const fresh = 4 + screen.path.length;
      const cost = Math.min(walk, fresh) + screen.path.length * 1.5;
      if (!best || cost < best.cost)
        best = { screen, task, cost, way: walk <= fresh ? ways.way(screen.id) : null };
    }
    return best;
  }

  // Try a way out of an unknown screen before starting again.
  async function recover(tab) {
    const { look } = tab;
    const { block } = ruleOf(app.plan);
    const back = look?.items.find(
      (item) => !item.off && isBack(item) && !why(look)(item) && !isNamed(block, item),
    );
    const next = back && (await tab.press(back));
    return next && known(next);
  }
  async function fresh(tab, screen) {
    count.starts++;
    const way = screen.path;
    let look;
    const at = await tab.open(way, async (reached, i) => {
      look = reached;
      const one = known(reached);
      if (!one) return;
      sure.set(pathKey(way.slice(0, i)), one.id);
      await renew(tab, one, reached);
    });
    const here = at && known(look);
    if (here !== screen) {
      count.failures++;
      screen.fails = (screen.fails || 0) + 1;
      log('   lost', screen.id, screen.name, 'at', here?.name || look?.heading);
      doubt(screen);
    }
    return here;
  }
  // The last link of a way that did not work is not used for ways any more.
  function doubt(screen) {
    const last = links.filter(({ to, doubt }) => to === screen.id && !doubt);
    const step = screen.path.at(-1);
    const wrong = last.find((one) => one.from === screen.parent && one.step.name === step?.name);
    if (!wrong || last.length < 2) return false;
    wrong.doubt = true;
    const key = pathKey(screen.path);
    for (const one of screens)
      if (one === screen || pathKey(one.path).startsWith(key + '\n\n')) one.lost = true;
    repath();
    return !screen.lost;
  }

  async function worker(tab, at) {
    while (Date.now() < until && count.failures < 60 && !live?.ending) {
      await hold();
      if (live?.replan) {
        live.replan = false;
        replan();
        continue;
      }
      const job = choose(at);
      if (!job) {
        active.delete(tab);
        tab.now = undefined;
        if (!active.size) break;
        await new Promise((resolve) => setTimeout(resolve, 250));
        continue;
      }
      active.add(tab);
      const { screen, task, way } = job;
      task.state = 'busy';
      const doing = (what, on, step) =>
        (tab.now = { what, screen: on.id, name: step?.name, box: step?.box, for: screen.id });
      try {
        if (at !== screen) {
          for (const step of way || []) {
            const from = at;
            count.walks++;
            doing('walk', from, step.step);
            const own = step.guess && from.tasks.find(({ item }) => item === step.step);
            at = await act(tab, from, step.step, own);
            if (at?.id === step.to) step.bad = 0;
            else {
              step.bad = (step.bad || 0) + 1;
              break;
            }
          }
          // Somewhere else than expected. Choose again from here.
          if (way && at && at !== screen) continue;
          if (at !== screen) {
            doing('open', screen);
            at = await fresh(tab, screen);
          }
          if (at !== screen) continue;
        }
        const href = task.item.href;
        if (href && /^https?:/.test(href) && !tab.stays(href)) {
          leave(screen, task.item, href);
          Object.assign(task, { state: 'done', to: 'outside' });
          continue;
        }
        doing('press', screen, task.item);
        const next = await act(tab, screen, task.item, task);
        at = next || (await recover(tab));
      } catch (error) {
        count.failures++;
        if (at === screen) Object.assign(task, { state: 'done', to: 'error' });
        else screen.fails = (screen.fails || 0) + 1;
        at = undefined;
        console.error(app.title, task.item.name, String(error.message).split('\n')[0]);
      } finally {
        if (task.state === 'busy') task.state = 'waiting';
      }
    }
    active.delete(tab);
  }

  let last = Infinity;
  const first = await session(app, window);
  const active = new Set([first]);
  await add(first, await first.open([]));
  sure.set('', screens[0].id);
  const rest = await Promise.all(Array.from({ length: workers - 1 }, () => session(app, window)));
  const tabs = [first, ...rest];
  live?.follow({
    report,
    tabs,
    pictures,
    count,
    of,
    window,
    left: () => until - Date.now(),
    phase: () => phase,
  });
  await Promise.all(tabs.map((tab, i) => worker(tab, i ? undefined : screens[0])));
  if (live?.replan) replan();
  phase = 'checking';

  // Every way that was put together while walking is tried from a fresh start.
  repath();
  last = Date.now() + limits.seconds * 1000;
  for (let round = 0; round < 5; round++) {
    const todo = screens.filter((screen) => !confirmed(screen) && !screen.given && !screen.gone);
    // A longer way also goes through the shorter ones.
    const leaves = todo.filter(
      (one) =>
        !todo.some((other) => other !== one && pathKey(other.path).startsWith(pathKey(one.path) + '\n\n')),
    );
    const jobs = leaves.sort((a, b) => b.path.length - a.path.length);
    if (!jobs.length) break;
    log('  trying', jobs.length, 'ways again, round', round + 1);
    await Promise.all(
      tabs.map(async (tab) => {
        for (let screen; Date.now() < last && !(live?.ending > 1) && (screen = jobs.shift());) {
          await hold();
          tab.now = { what: 'check', screen: screen.id, for: screen.id };
          const steps = screen.path;
          try {
            count.starts++;
            await tab.open(steps, async (look, i) => {
              const share = (one) => (one ? alike(keysOf(one.items), keysOf(look.items)) : 0);
              const found = known(look);
              const hoped = screens.find(
                (one) => pathKey(one.path) === pathKey(steps.slice(0, i)) && one.address === look.address,
              );
              // A little less can be on it than on the first visit.
              const one = share(hoped) >= 0.6 && share(hoped) >= share(found) ? hoped : found;
              if (!one) return;
              sure.set(pathKey(steps.slice(0, i)), one.id);
              await renew(tab, one, look);
            });
          } catch (error) {
            log('   ', screen.name, String(error.message).split('\n')[0]);
          }
          if (!confirmed(screen)) log('   not again', screen.name, steps.map(({ name }) => name).join(' > '));
          if (!confirmed(screen) && !doubt(screen)) screen.given = round > 0;
        }
      }),
    );
  }
  await Promise.all(tabs.map((tab) => tab.close()));

  // A way that worked from a fresh start is a good one, also when its tab first
  // showed another screen.
  for (const screen of screens.filter((one) => one.parent && confirmed(one))) {
    const way = pathKey(screen.path);
    for (const one of links)
      if (one.to === screen.id && pathKey([...of(one.from).path, one.step]) === way) delete one.doubt;
  }
  function report() {
    uniqueNames(screens);
    for (const [name, better] of Object.entries(app.names || {}))
      for (const screen of screens) if (screen.title === name) screen.title = better;
    const kept = screens.filter(({ gone }) => !gone);
    const ids = new Set(kept.map(({ id }) => id));
    const tasks = kept.flatMap((screen) => screen.tasks);
    const tally = (...taps) => tasks.filter((task) => taps.includes(tapOf(task))).length;
    const unsure = kept.filter((screen) => !confirmed(screen));
    return {
      screens: [
        ...kept.map(
          ({ id, title, path, items, heading, address, state, of, views, busy, tasks, ...rest }, i) => ({
            id,
            title,
            key: rest.known || rest.key || title,
            window: window.id,
            ...(address && { address }),
            ...(heading && { heading }),
            ...(state && { state, of }),
            path: path.map(({ kind, name, nth }) => ({ kind, name, nth })),
            ...(unsure.includes(kept[i]) && { unsure: true }),
            ...(busy && { loading: true }),
            ...(items.length > mostItems && { more: items.length - mostItems }),
            items: items.slice(0, mostItems).map((item) => {
              const { kind, name, box, row, label } = item;
              const task = tasks.find((one) => one.item === item) || taskOf({ tasks }, item);
              return {
                kind,
                name,
                box,
                ...(row !== undefined && { row }),
                ...(label && { label }),
                ...(row !== undefined && item.group && { list: listOf(item.group) }),
                // What the crawler did with it.
                ...(task && { tap: tapOf(task) }),
              };
            }),
            ...(tasks.some((task) => task.state === 'never') && {
              never: tasks
                .filter((task) => task.state === 'never')
                .map(({ item, reason }) => [item.name, reason]),
            }),
            ...(views?.length && { views }),
          }),
        ),
        ...(outside ? [outside] : []),
      ],
      links: links
        .filter(({ from, to, cut }) => !cut && ids.has(from) && (to === 'outside' || ids.has(to)))
        .map(({ from, to, step: { kind, name, nth }, box, address, doubt }) => ({
          from,
          to,
          kind,
          name,
          nth,
          box,
          ...(address && { address }),
          ...(doubt && { doubt }),
        })),
      pictures,
      window: {
        ...window,
        first: screens[0].id,
        untried: tally('waiting'),
        skipped: tally('same', 'familiar', 'left'),
        blocked: tally('blocked'),
        deep: tally('deep'),
        never: tally('never'),
        unsure: unsure.length,
      },
    };
  }
  const result = report();
  const { untried, skipped, blocked, deep, never, unsure } = result.window;
  const inApp = result.screens.filter(({ outside }) => !outside);
  console.log(
    `${app.title} ${window.width}×${window.height}: ${inApp.filter(({ state }) => !state).length} screens, ` +
      `${inApp.filter(({ state }) => state).length} states, ${result.links.length} links, ` +
      `${untried} taps not tried, ${skipped} left as more of the same, ${blocked} blocked by the plan, ` +
      `${deep} too far, ${never} never pressed, ` +
      `${count.failures} failures, ${unsure} ways not sure. ` +
      `${count.presses} presses, ${count.walks} of them to walk, ${count.starts} fresh starts, ` +
      `${Math.round((Date.now() - until) / 1000 + limits.seconds)} seconds`,
  );
  return result;
}

const fileOf = (id) => values.out + '/' + id + '.json';
const saved = (id) => (existsSync(fileOf(id)) ? JSON.parse(readFileSync(fileOf(id), 'utf8')) : undefined);

async function mapApp(app, live) {
  const parts = [];
  for (const window of app.windows) if (!live?.ending) parts.push(await crawl(app, window, live));
  // Each window was numbered on its own.
  const pictures = new Map();
  parts.forEach((part, i) => {
    const change = (id) => (id === 'outside' ? (i ? 'outside-' + part.window.id : id) : `${i}-${id}`);
    for (const screen of part.screens) {
      if (part.pictures.has(screen.id)) pictures.set(change(screen.id), part.pictures.get(screen.id));
      screen.id = change(screen.id);
      if (screen.of) screen.of = change(screen.of);
    }
    for (const link of part.links) Object.assign(link, { from: change(link.from), to: change(link.to) });
    part.window.first = change(part.window.first);
  });
  // The same screen in another window.
  for (const { screens } of parts.slice(1)) {
    const plain = (list) => list.map(({ window, ...screen }) => screen);
    for (const [id, { id: pair }] of matchScreens(plain(screens), plain(parts[0].screens)))
      screens.find((screen) => screen.id === id).pair = pair;
  }
  const old = saved(app.id);
  const made = {
    version: 2,
    app: app.id,
    title: app.title,
    kind: app.kind,
    url: app.url,
    ...(app.state && { signedIn: true }),
    windows: parts.map(({ window }) => window),
    untried: parts.reduce((sum, { window }) => sum + window.untried, 0),
    screens: parts.flatMap(({ screens }) => screens),
    links: parts.flatMap(({ links }) => links),
  };
  if (old && old.version !== 2) for (const screen of old.screens) screen.window = app.windows[0].id;
  // Windows that were not crawled this time stay as they were.
  const crawled = parts.map(({ window }) => window.id);
  if ((values.window || live?.ending) && old?.windows) {
    const stay = old.windows.filter(({ id }) => !crawled.includes(id)).map(({ id }) => id);
    const kept = old.screens.filter((screen) => stay.includes(screen.window));
    const names = new Set(kept.map(({ id }) => id));
    made.windows = old.windows.map((window) => made.windows.find(({ id }) => id === window.id) || window);
    made.screens.push(...kept);
    made.links.push(...old.links.filter(({ from }) => names.has(from)));
    made.untried = made.windows.reduce((sum, { untried }) => sum + untried, 0);
  }
  const { ids, kept, ...map } = keepIds(made, old, {
    rename: values.rename,
    names: Object.values(app.names || {}),
  });
  // A plan goes with the name that its screen has now.
  const names = new Map();
  for (const screen of map.screens) {
    if (screen.key && screen.key !== screen.title && app.plan[screen.key])
      names.set(screen.key, screen.title);
    delete screen.key;
  }
  for (const title of map.screens.map(({ title }) => title)) names.delete(title);
  if (names.size) {
    app.plan = Object.fromEntries(
      Object.entries(app.plan).map(([name, rule]) => [names.get(name) || name, rule]),
    );
    await savePlan(app.id, app.plan, values.apps);
    for (const [was, is] of names) console.log(`  The plan for “${was}” is now for “${is}”`);
  }
  if (Object.keys(app.plan).length) map.plan = app.plan;
  for (const name of Object.keys(app.plan))
    if (name !== '*' && !map.screens.some(({ title }) => title === name))
      console.log(`  The plan names “${name}”, and there is no such screen`);
  const folder = values.out + '/' + app.id;
  mkdirSync(folder, { recursive: true });
  for (const screen of map.screens) if (!screen.outside) screen.picture = app.id + '/' + screen.id + '.webp';
  for (const [id, picture] of pictures) writeFileSync(folder + '/' + ids.get(id) + '.webp', picture);
  for (const name of readdirSync(folder))
    if (!map.screens.some(({ id }) => id + '.webp' === name)) rmSync(folder + '/' + name);
  if (app.source) Object.assign(map, coverageOf(map, openedViews(app.source)));
  writeFileSync(fileOf(app.id), JSON.stringify(map) + '\n');
  if (old) console.log(`  ${kept} of ${old.screens.length} saved screens found again, with their ids`);
  for (const words of unmatched(app.plan || {}, map.screens))
    console.warn(`  The plan matches nothing here: ${words}`);
  if (app.source) printCoverage(map, 8);
}

async function check(app) {
  const map = saved(app.id);
  assert(map, 'There is no map of ' + app.title);
  const only = values.only.split(',').filter(Boolean);
  let broken = 0;
  for (const window of app.windows) {
    const jobs = map.screens.filter(
      (screen) =>
        !screen.outside &&
        (screen.window || app.windows[0].id) === window.id &&
        (!only.length || only.includes(screen.id)),
    );
    const total = jobs.length;
    const bad = [];
    await Promise.all(
      Array.from({ length: workers }, async () => {
        const tab = await session(app, window);
        for (let screen; (screen = jobs.shift());) {
          let look = null;
          try {
            look = await tab.open(screen.path);
          } catch {
            // Reported below as unreachable.
          }
          if (look) look.items = look.items.slice(0, mostItems);
          const score = look ? alike(keysOf(look.items), keysOf(screen.items)) : 0;
          const heading = !!place([screen], look || { items: [] });
          if (score < 0.6 && !heading) bad.push({ screen: screen.id, title: screen.title, score });
        }
        await tab.close();
      }),
    );
    console.log(map.title, window.id, total - bad.length, 'of', total, 'screens reached');
    for (const { screen, title, score } of bad)
      console.log(
        '  ',
        screen,
        title,
        score ? 'changed, ' + score.toFixed(2) + ' alike' : 'cannot be reached',
      );
    broken += bad.length;
  }
  return broken;
}

// One app after the other, so there are never more pages than workers.
try {
  let broken = 0;
  for (const app of apps)
    if (values.check) broken += await check(app);
    else if (values.watch)
      await watch({
        app,
        base,
        port: Number(values.port),
        saved,
        mapApp,
        savePlan,
        folder: values.apps,
        out: values.out,
      });
    else await mapApp(app);
  if (broken) process.exitCode = 1;
} finally {
  finished = true;
  await browser.close();
}
