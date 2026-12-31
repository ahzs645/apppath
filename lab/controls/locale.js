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

// The time zone, for apps that ask Date or Intl for the time of day here.
export function installTimeZone(view, zone) {
  const Native = view.Date;
  const { prototype } = Native;
  const parts = new view.Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  });
  const own = Object.fromEntries(
    Object.getOwnPropertyNames(prototype).map((name) => [name, prototype[name]]),
  );
  // How far the zone is ahead of UTC. It changes on a quarter of an hour.
  const known = new Map();
  const quarter = 900000;
  function ahead(time) {
    if (!Number.isFinite(time)) return 0;
    const slot = Math.floor(time / quarter);
    if (!known.has(slot)) {
      const at = Object.fromEntries(
        parts.formatToParts(slot * quarter).map(({ type, value }) => [type, Number(value)]),
      );
      known.set(
        slot,
        Native.UTC(at.year, at.month - 1, at.day, at.hour, at.minute, at.second) - slot * quarter,
      );
    }
    return known.get(slot);
  }
  // A wall clock time, held as if it were UTC, and back.
  const wall = (date) => {
    const time = own.getTime.call(date);
    return new Native(time + ahead(time));
  };
  const instant = (time) => time - ahead(time - ahead(time));
  for (const part of ['FullYear', 'Month', 'Date', 'Day', 'Hours', 'Minutes', 'Seconds', 'Milliseconds']) {
    prototype['get' + part] = function () {
      return own['getUTC' + part].call(wall(this));
    };
    if (part !== 'Day')
      prototype['set' + part] = function (...values) {
        const next = own['setUTC' + part].apply(wall(this), values);
        return own.setTime.call(this, instant(next));
      };
  }
  prototype.getTimezoneOffset = function () {
    const time = own.getTime.call(this);
    return Number.isNaN(time) ? NaN : -ahead(time) / 60000;
  };
  const named = new view.Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'long' });
  const day = (date) =>
    own.toUTCString.call(wall(date)).replace(/^(\w+), (\d+) (\w+) (\d+).*/, '$1 $3 $2 $4');
  const hour = (date) => {
    const minutes = Math.abs(date.getTimezoneOffset());
    const two = (n) => String(n).padStart(2, '0');
    const sign = date.getTimezoneOffset() > 0 ? '-' : '+';
    const name = named.formatToParts(date).find(({ type }) => type === 'timeZoneName').value;
    const clock = own.toISOString.call(wall(date)).slice(11, 19);
    return `${clock} GMT${sign}${two(Math.floor(minutes / 60))}${two(minutes % 60)} (${name})`;
  };
  const valid = (write) =>
    function () {
      return Number.isNaN(own.getTime.call(this)) ? 'Invalid Date' : write(this);
    };
  prototype.toDateString = valid(day);
  prototype.toTimeString = valid(hour);
  prototype.toString = valid((date) => day(date) + ' ' + hour(date));
  for (const name of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) {
    const native = prototype[name];
    prototype[name] = function (locales, options) {
      return native.call(this, locales, { timeZone: zone, ...options });
    };
  }
  const { DateTimeFormat } = view.Intl;
  const pick = ([locales, options]) => [
    locales,
    options?.timeZone ? options : { ...options, timeZone: zone },
  ];
  view.Intl.DateTimeFormat = new Proxy(DateTimeFormat, {
    construct: (target, args, made) => Reflect.construct(target, pick(args), made),
    apply: (target, self, args) => Reflect.apply(target, self, pick(args)),
  });
  // Text without a zone of its own is a time here. A date alone is in UTC.
  const zoned = /(?:Z|GMT|UTC|[+-]\d\d:?\d\d)\s*(?:\(.*\))?$|^[+-]?\d{4,6}(?:-\d\d){0,2}$/i;
  const parse = (text) => {
    const time = Native.parse(text);
    if (Number.isNaN(time) || zoned.test(String(text).trim())) return time;
    const date = new Native(time);
    return instant(time - own.getTimezoneOffset.call(date) * 60000);
  };
  const Zoned = new Proxy(Native, {
    construct(target, args, made) {
      if (args.length > 1) args = [instant(Native.UTC(...args))];
      else if (typeof args[0] === 'string') args = [parse(args[0])];
      return Reflect.construct(target, args, made === Zoned ? target : made);
    },
    apply: () => new Native().toString(),
    get: (target, key) => (key === 'parse' ? parse : Reflect.get(target, key, target)),
  });
  prototype.constructor = Zoned;
  view.Date = Zoned;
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
