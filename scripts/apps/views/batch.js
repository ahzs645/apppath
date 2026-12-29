// Select public launch checks without requiring a private capture archive.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const defaults = [
  'uikit-home',
  'uikit-search-card',
  'explore',
  'project-example-sidecar-slideshow--chapter-1',
];
const flag = { type: 'boolean' };
const string = { type: 'string' };

export function selectViews(rows, args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      webkit: flag,
      list: flag,
      resume: flag,
      all: flag,
      app: string,
      section: string,
      limit: string,
    },
  });
  const filtered = values.app !== undefined || values.section !== undefined;
  assert(!(values.list && values.resume), 'Use --list to inspect the selection or --resume to test it');
  assert(!(values.all && filtered), 'Select --all or narrow the catalogue with --app and --section');
  assert(!positionals.length || !(values.all || filtered), 'Use IDs or a catalogue selection');
  const requested =
    filtered || values.all
      ? rows.filter(
          (row) =>
            (values.app === undefined || row.app === values.app) &&
            (values.section === undefined || row.group === values.section),
        )
      : (positionals.length ? positionals : defaults).map((id) => {
          const row = rows.find((row) => row.id === id);
          assert(row, 'Unknown view ' + id);
          return row;
        });
  assert(requested.length, 'No views match. Use the exact app and section names from Browse views');
  const limit = Number(values.limit ?? requested.length);
  assert(Number.isSafeInteger(limit) && limit > 0, 'Use a positive integer with --limit');
  return { ...values, requested, limit };
}

const hash = (data) => createHash('sha256').update(data).digest('hex');
const read = (name) => readFileSync(new URL(name, import.meta.url));

export function checkpoints(folder, plan, site, rows) {
  const file = join(folder, 'progress.json');
  const engine = plan.webkit ? 'WebKit' : 'Chromium';
  const pin = read('../../pages/revision.txt').toString().trim();
  const key = hash(
    JSON.stringify([engine, site.href, pin, rows, hash(read('../test-views.js')), hash(read('batch.js'))]),
  );
  const previous = plan.resume && existsSync(file) && JSON.parse(readFileSync(file, 'utf8'));
  const log = previous?.key === key ? previous : { key, engine, pin, screens: {}, controls: false };
  const image = (id) => join(folder, id + '.png');
  const save = () => {
    writeFileSync(file + '.next', JSON.stringify(log, null, 2) + '\n');
    renameSync(file + '.next', file);
  };
  const pending = plan.requested.filter(
    ({ id }) =>
      !log.screens[id] || !existsSync(image(id)) || hash(readFileSync(image(id))) !== log.screens[id],
  );
  // A stopped run may have visited the last route without checking the controls.
  if (!pending.length && !log.controls) pending.push(plan.requested.at(-1));
  return {
    ids: pending.slice(0, plan.limit).map((row) => row.id),
    remaining: Math.max(0, pending.length - plan.limit),
    start() {
      for (const { id } of pending) delete log.screens[id];
      log.controls = false;
      save();
    },
    record(id) {
      log.screens[id] = hash(readFileSync(image(id)));
      save();
    },
    finish() {
      log.controls = true;
      save();
    },
  };
}
