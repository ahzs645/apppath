// What the phone learns from you: which app you open, and when. Smart Rotate, the widget
// suggestions, Search and the App Library read it. It stays in this browser, and Settings
// can switch it off. A use is [app, time, weight], and the last 200 are kept.
const minute = 60000;
const hour = 60 * minute;
const day = 24 * hour;
const fade = (age, half) => 0.5 ** (Math.max(0, age) / half);
const weekend = (date) => [0, 6].includes(date.getDay());
const hours = (date) => date.getHours() + date.getMinutes() / 60;

export const learned = (uses, app, at, weight = 1) => [...uses, [app, at, weight]].slice(-200);

/**
 * How much each app is wanted at this time: { app: score }. An app counts when you opened it
 * at about this hour on other days, less after some weeks, and less when one day was in the
 * weekend and the other was not. One that you had open a moment ago counts too.
 */
export function wanted(uses, time) {
  const now = new Date(time);
  const scores = {};
  for (const [app, at, weight = 1] of uses) {
    const age = time - at;
    if (age < 0) continue;
    const then = new Date(at);
    const apart = Math.abs(hours(now) - hours(then));
    const near = Math.exp(-((Math.min(apart, 24 - apart) / 1.5) ** 2));
    const habit =
      age < 2 * hour ? 0 : fade(age, 10 * day) * near * (weekend(now) === weekend(then) ? 1 : 0.4);
    scores[app] = (scores[app] || 0) + weight * (habit + fade(age, 20 * minute));
  }
  return scores;
}
/** The apps that you are likely to want now, the first one most. */
export const likelyOnes = (uses, time) => {
  const scores = wanted(uses, time);
  return Object.keys(scores)
    .filter((app) => scores[app] > 0.05)
    .sort((a, b) => scores[b] - scores[a]);
};

/** What is new in the widgets of an app, from 0 to 1: a note, a binder, an alarm, a picture. */
export function news(app, { notes = [], alarms = [], tcger, uses = [] }, time) {
  const since = (at) => (at && at <= time ? fade(time - at, 30 * minute) : 0);
  if (app === 'notes')
    return since(Math.max(0, ...notes.filter(({ id }) => id !== 'welcome').map((note) => note.changed)));
  if (app === 'tcger') return since(tcger?.at);
  if (app === 'photos') return since(uses.findLast(([used]) => used === 'camera')?.[1]);
  if (app !== 'clock') return 0;
  const now = new Date(time);
  const minutes = now.getHours() * 60 + now.getMinutes();
  const next = alarms
    .filter(({ on }) => on)
    .map(({ time: at }) => {
      const [h, m] = at.split(':').map(Number);
      return (h * 60 + m - minutes + 1440) % 1440;
    });
  return Math.max(0, 1 - Math.min(...next, 60) / 60);
}

/**
 * Which face of a stack to show, out of their apps. The one that shows now stays unless
 * another is clearly better. Without any reason to show one, the answer is nothing.
 */
export function bestFace(faces, at, state, time) {
  const scores = wanted(state.uses, time);
  const score = faces.map((app) => (scores[app] || 0) + news(app, state, time));
  const best = score.indexOf(Math.max(...score));
  if (score[best] <= 0.25) return undefined;
  return score[best] > (score[at] || 0) * 1.3 ? best : at;
}
