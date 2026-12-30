// The playhead over a run: what was true at a moment. Nothing is guessed. A
// moment has the newest step and the newest screen that were recorded by then.
//
// Copyright 2026 Francesco Giannicola. Licensed under the Apache License,
// Version 2.0. You may obtain a copy at http://www.apache.org/licenses/LICENSE-2.0
// Unless required by applicable law or agreed to in writing, it is distributed
// on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND.
// This file was changed for AppPath: it is apps/viewer/src/runScrubber.ts of
// Atlas Loop (github.com/metaforismo/atlas-loop) without types, for the steps
// and screens of an AppPath run.
export function scrubber(run) {
  const items = [
    ...run.steps.map(({ startedAt, ok }, step) => ({ time: Date.parse(startedAt), step, ok })),
    ...run.steps.map(({ endedAt }, step) => ({ time: Date.parse(endedAt), step, end: true })),
    ...run.screens.map(({ at }, screen) => ({ time: Date.parse(at), screen })),
  ]
    .filter(({ time }) => Number.isFinite(time))
    .sort((a, b) => a.time - b.time);
  const start = items[0]?.time ?? 0;
  const long = (items.at(-1)?.time ?? 0) - start;
  // One moment is no stretch of time to move along.
  if (long <= 0) return undefined;
  return {
    start,
    long,
    items,
    marks: items
      .filter(({ step, end }) => step !== undefined && !end)
      .map(({ time, step, ok }) => ({ step, ok, at: (time - start) / long })),
  };
}
const within = (n) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

export function momentAt(model, at) {
  const time = model.start + within(at) * model.long;
  let step, screen;
  for (const item of model.items) {
    // Half a millisecond, because a place on the track is a rounded number.
    if (item.time > time + 0.5) break;
    if (item.step !== undefined && !item.end) step = item.step;
    if (item.screen !== undefined) screen = item.screen;
  }
  return { at: within(at), passed: time - model.start, step, screen };
}
export const placeOf = (model, step) => model.marks.find((mark) => mark.step === step)?.at ?? 0;
// The next or the last step from here, so that keys do not stop in empty time.
export function nextMark(model, at, way) {
  const near = 1e-6;
  return way > 0
    ? (model.marks.find((mark) => mark.at > at + near)?.at ?? 1)
    : (model.marks.findLast((mark) => mark.at < at - near)?.at ?? 0);
}
export function sayTime(ms) {
  const seconds = Math.max(0, Number.isFinite(ms) ? ms : 0) / 1000;
  if (seconds < 60) return seconds.toFixed(1) + ' s';
  return `${Math.floor(seconds / 60)} min ${Math.floor(seconds % 60)} s`;
}
// Playing follows the clock. Counting ticks would run slow on a busy computer.
export const playedTo = (model, from, ms, speed) => within(from + (ms * speed) / model.long);
