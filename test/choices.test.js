import test from 'node:test';
import assert from 'node:assert/strict';
import { choices, zoneChanges, zonesIn } from '../scripts/apps/instant/page/choices.js';
import { ignoredBy, list } from '../scripts/apps/views/settings.js';

const at = (changes, text) => changes.findLast(([since]) => since <= Date.parse(text) / 1000)?.[1];

test('A time zone is the one of the browser, with its summer time to the minute', () => {
  const vancouver = zoneChanges('America/Vancouver');
  assert.equal(at(vancouver, '2025-03-09T09:59:00Z'), -28800);
  assert.equal(at(vancouver, '2025-03-09T10:00:00Z'), -25200);
  assert.equal(at(vancouver, '2025-11-02T08:59:00Z'), -25200);
  assert.equal(at(vancouver, '2025-11-02T09:00:00Z'), -28800);
  // Half an hour of summer time, and no summer time at all.
  const lordHowe = zoneChanges('Australia/Lord_Howe');
  assert.deepEqual([at(lordHowe, '2025-07-01'), at(lordHowe, '2025-12-01')], [37800, 39600]);
  assert.deepEqual(zoneChanges('Asia/Kolkata'), [[0, 19800]]);
  assert.deepEqual(zoneChanges('UTC'), [[0, 0]]);
  assert.equal(zoneChanges('Asia/Nowhere'), undefined);
});

test('The zones that the Swift files name are found', () => {
  const files = {
    'A.swift': 'TimeZone(identifier: "Asia/Tokyo")! ; ["America/Argentina/Salta", "Europe/"]',
    'B.json': '"Europe/Paris"',
    'C.png': new Uint8Array(3),
  };
  assert.deepEqual([...zonesIn(files)], ['Asia/Tokyo', 'America/Argentina/Salta']);
});

test('The engine gets what is chosen, and else what the browser asks for', () => {
  const usual = {
    motion: 'auto',
    contrast: 'auto',
    transparency: 'auto',
    glass: 'clear',
    tint: 92,
    clock: 'real',
  };
  globalThis.matchMedia = (query) => ({ matches: /contrast/.test(query) });
  try {
    const first = choices({ ...usual, zone: 'Asia/Tokyo' }, { still: 60, zones: ['Asia/Nowhere', 'UTC'] });
    assert.deepEqual(
      [first.motion, first.contrast, first.transparency, first.tint, first.clock, first.zone],
      [false, true, false, 0, true, 'Asia/Tokyo'],
    );
    assert.deepEqual(Object.keys(first.zones), ['Asia/Tokyo', 'UTC']);
    const next = choices(
      { ...usual, motion: 'reduce', transparency: 'reduce', glass: 'tinted', clock: 'test', zone: 'auto' },
      { still: 60 },
    );
    assert.deepEqual([next.motion, next.transparency, next.tint, next.clock], [true, true, 92, 60]);
    assert(next.zones[next.zone]);
  } finally {
    delete globalThis.matchMedia;
  }
});

test('Each setting that an app does not use exists and has a reason', () => {
  const instant = ignoredBy({ url: 'lab/instant/?view=Home' });
  for (const key of ['island', 'tabs', 'rim', 'slowmo', 'camera']) assert(instant[key], key);
  for (const key of ['motion', 'contrast', 'transparency', 'glass', 'borders', 'clock', 'zone', 'ios'])
    assert(!instant[key], key);
  assert.deepEqual(Object.keys(ignoredBy({ url: 'lab/tcger-ios/?ap-view=uikit-home' })), ['ios', 'symbols', 'fonts', 'zone']);
  for (const url of ['lab/pgmaps-uikit/?page=maps', undefined])
    assert.deepEqual(Object.keys(ignoredBy({ url })), ['ios']);
  // The renderer is the viewer's own choice.
  for (const key of Object.keys(instant)) assert(key === 'renderer' || list[key], key);
});
