// Runs the app's modules one by one in the phone and swaps those that change.
// The hot reload server sends each file as a CommonJS function.
import { Refresh, sign } from '../playground/refresh.js';

const factories = new Map();
const modules = new Map();
const importers = new Map();

// Importers hold this object for good. A new version of the file replaces
// what its properties lead to, so an unchanged importer sees the new values.
function lasting() {
  const names = new Set();
  const target = Object.defineProperty({}, '__esModule', { value: true });
  let latest;
  return {
    target,
    point(next) {
      latest = next;
      for (const name of Object.getOwnPropertyNames(next)) {
        if (name === '__esModule' || names.has(name)) continue;
        names.add(name);
        Object.defineProperty(target, name, {
          enumerable: true,
          configurable: true,
          get: () => latest[name],
        });
      }
      return target;
    },
  };
}

function load(id) {
  const known = modules.get(id);
  if (known) {
    if (known.error) throw known.error;
    return known.exports;
  }
  const record = { id, lasting: lasting(), exports: {} };
  modules.set(id, record);
  execute(record);
  return record.exports;
}

function execute(record) {
  const factory = factories.get(record.id);
  if (!factory) throw Error('The hot reload server did not send ' + record.id);
  let current = {};
  const module = {
    get exports() {
      return current;
    },
    set exports(value) {
      current = value?.__esModule ? record.lasting.point(value) : value;
      record.exports = current;
    },
  };
  record.exports = current;
  record.error = undefined;
  const require = (id) => {
    if (!id.startsWith('hot:')) return window.AppPathModules[id];
    if (!importers.has(id)) importers.set(id, new Set());
    importers.get(id).add(record.id);
    return load(id);
  };
  try {
    factory(require, module, current, (type, name, hooks, custom) =>
      sign(type, record.id + ' ' + name, hooks, custom),
    );
  } catch (error) {
    record.error = error;
    throw error;
  }
  // Components without a top-level name, such as an anonymous default export.
  if (record.exports?.__esModule)
    for (const name of Object.keys(record.exports)) {
      const value = record.exports[name];
      if (Refresh.isLikelyComponentType(value) && !Refresh.getFamilyByType(value))
        Refresh.register(value, record.id + ' export ' + name);
    }
}

// A file which exports components alone can run again by itself. React then
// draws the new versions and keeps their state.
function onlyComponents(exports) {
  const names = exports?.__esModule ? Object.keys(exports) : [];
  return names.length > 0 && names.every((name) => Refresh.isLikelyComponentType(exports[name]));
}

// Find what has to run again: each changed file, and what imports it up to a
// file of components. Nothing is returned if that reaches the app's entry.
function affected(ids) {
  const order = [];
  const seen = new Set();
  const visit = (id, path) => {
    if (seen.has(id) || path.includes(id)) return true;
    const record = modules.get(id);
    if (!record) return true;
    if (!onlyComponents(record.exports)) {
      const users = [...(importers.get(id) || [])].filter((user) => modules.has(user));
      if (!users.length) return false;
      for (const user of users) if (!visit(user, [...path, id])) return false;
    }
    seen.add(id);
    order.unshift(id);
    return true;
  };
  for (const id of ids) if (!visit(id, [])) return null;
  // Every file after the ones it uses.
  const sorted = [];
  const place = (id, path = []) => {
    if (sorted.includes(id) || path.includes(id)) return;
    for (const other of order) if (importers.get(other)?.has(id)) place(other, [...path, id]);
    sorted.push(id);
  };
  order.forEach((id) => place(id));
  return sorted;
}

const hot = (window.appPathHot = {
  define(entries) {
    for (const [id, factory] of Object.entries(entries)) factories.set(id, factory);
  },
  start(id) {
    hot.entry = id;
    window.mountMobile(load(id).default);
  },
  // Returns what happened, for the message on the phone.
  update(ids) {
    const running = ids.filter((id) => modules.has(id));
    if (!running.length) return { kind: 'unused' };
    const order = affected(running);
    if (!order) return { kind: 'reload' };
    for (const id of order) execute(modules.get(id));
    const { updatedFamilies: kept, staleFamilies: fresh } = Refresh.performReactRefresh() || {
      updatedFamilies: new Set(),
      staleFamilies: new Set(),
    };
    return { kind: 'swapped', files: order.length, kept: kept.size, restarted: fresh.size };
  },
});
