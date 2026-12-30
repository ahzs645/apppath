// The language and the clock that the app sees. Both are set before the app's
// own code runs, as an iPhone restarts an app when its language changes.
import { languageOf, rightToLeft, testTime } from '../views/devices.js';

const formats = [
  'Collator',
  'DateTimeFormat',
  'DisplayNames',
  'DurationFormat',
  'ListFormat',
  'NumberFormat',
  'PluralRules',
  'RelativeTimeFormat',
  'Segmenter',
];
const writers = [
  ['Number', 'toLocaleString'],
  ['BigInt', 'toLocaleString'],
  ['Date', 'toLocaleString'],
  ['Date', 'toLocaleDateString'],
  ['Date', 'toLocaleTimeString'],
  ['String', 'toLocaleLowerCase'],
  ['String', 'toLocaleUpperCase'],
];

export function installLocale(view, locale) {
  const language = languageOf(locale);
  const { documentElement: page } = view.document;
  page.lang = language;
  if (rightToLeft(locale)) page.dir = 'rtl';
  const { prototype } = view.Navigator;
  Object.defineProperties(prototype, {
    language: { configurable: true, get: () => language },
    languages: { configurable: true, get: () => Object.freeze([language, language.slice(0, 2)]) },
  });
  // Only calls that name no language use the phone's.
  for (const name of formats) {
    const Native = view.Intl[name];
    if (!Native) continue;
    const pick = ([asked, ...rest]) => [asked ?? language, ...rest];
    view.Intl[name] = new Proxy(Native, {
      construct: (target, args, made) => Reflect.construct(target, pick(args), made),
      apply: (target, self, args) => Reflect.apply(target, self, pick(args)),
    });
  }
  for (const [type, name] of writers) {
    const native = view[type].prototype[name];
    view[type].prototype[name] = function (asked, ...rest) {
      return native.call(this, asked ?? language, ...rest);
    };
  }
  const compare = view.String.prototype.localeCompare;
  view.String.prototype.localeCompare = function (other, asked, ...rest) {
    return compare.call(this, other, asked ?? language, ...rest);
  };
}

// The same start each time. It has to run on, because apps wait by asking for
// the time again.
export function installClock(view, start = testTime) {
  const Native = view.Date;
  const shift = new Native(start).getTime() - Native.now();
  const now = () => Native.now() + shift;
  const Clock = new Proxy(Native, {
    construct: (target, args, made) =>
      Reflect.construct(target, args.length ? args : [now()], made === Clock ? target : made),
    apply: () => new Native(now()).toString(),
    get: (target, key) => (key === 'now' ? now : Reflect.get(target, key, target)),
  });
  // `value.constructor` leads back to this clock.
  Native.prototype.constructor = Clock;
  view.Date = Clock;
}
