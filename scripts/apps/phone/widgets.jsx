// The widgets of this phone. Its own are drawn here. TCGer's are drawn from TCGer's
// Swift code by the engine of the instant preview, in widgets/worker.js.
import React, { useEffect, useRef, useState } from 'react';
import { presentAlert } from '../controls/alert.js';
import { textSizes } from '../instant/page/sizes.js';
import { listPhotos, photoURL } from '../system/photos.js';
import { deviceOf, languageOf, rightToLeft, timeZones } from '../views/devices.js';
import { choicesOf, draws, listWidgets } from '../widgets/client.js';
import { families } from '../widgets/find.js';
import { screenOf } from '../widgets/tcger.js';
import { apps } from './apps.jsx';
import { usePhotos } from './apps/photos.jsx';
import { useSettings } from './apps/settings.jsx';
import { AppIcon } from './icons.jsx';
import { useNow } from './kit.jsx';
import { phone } from './link.js';
import { skinOf } from './customize.jsx';
import { get, set as put, useStore } from './state.js';

export { families };
export const isHome = (family) => families[family]?.place === 'home';

/** The hands of a clock at this time, in degrees. */
export const hands = (now) => ({
  hour: (now.getHours() % 12) * 30 + now.getMinutes() / 2,
  minute: now.getMinutes() * 6 + now.getSeconds() / 10,
  second: now.getSeconds() * 6,
});
const cityOf = (zone) => timeZones[zone]?.split(',')[0] || zone;
// The same moment, with the hands where they are in that city.
const inZone = (now, zone) => (zone ? new Date(now.toLocaleString('en-US', { timeZone: zone })) : now);
function Dial({ zone, bare }) {
  const now = inZone(useNow(), zone);
  const { hour, minute, second } = hands(now);
  const night = zone && (now.getHours() < 6 || now.getHours() >= 18);
  return (
    <svg className="ph-dial-face" data-night={night || undefined} viewBox="0 0 100 100" aria-hidden="true">
      <circle className="ph-plate" cx="50" cy="50" r="50" />
      {!bare &&
        Array.from({ length: 12 }, (_, i) => {
          const turn = ((i + 1) * Math.PI) / 6;
          return (
            <text key={i} x={50 + 36 * Math.sin(turn)} y={50 - 36 * Math.cos(turn) + 3.6}>
              {i + 1}
            </text>
          );
        })}
      <path d="M50 50V29" strokeWidth="4.500" transform={`rotate(${hour} 50 50)`} />
      <path d="M50 50V16" strokeWidth="3" transform={`rotate(${minute} 50 50)`} />
      {!bare && (
        <path className="ph-second" d="M50 58V14" strokeWidth="1.200" transform={`rotate(${second} 50 50)`} />
      )}
      <circle className="ph-pin" cx="50" cy="50" r="2.600" />
    </svg>
  );
}
function World() {
  const { cities } = useStore();
  return (
    <span className="ph-world">
      {cities.slice(0, 4).map((zone) => (
        <span key={zone}>
          <Dial zone={zone} />
          {cityOf(zone)}
        </span>
      ))}
      {!cities.length && <span>No cities yet</span>}
    </span>
  );
}
function Photo({ chosen }) {
  const photos = usePhotos().filter(({ kind }) => kind === 'image');
  const photo = photos.find(({ id }) => String(id) === chosen.photo) || photos[0];
  return photo ? <img src={photoURL(photo)} alt="" draggable={false} /> : <span>No photos yet</span>;
}
const photoChoices = async () => [
  ['', 'The newest'],
  ...(await listPhotos())
    .filter(({ kind }) => kind === 'image')
    .map(({ id, name }) => [String(id), name || 'Photo']),
];
const newest = (notes) => [...notes].sort((a, b) => b.changed - a.changed)[0];
const lines = (note) => note.text.trim().split('\n').filter(Boolean);
function Note({ chosen, family }) {
  const { notes } = useStore();
  const note = notes.find(({ id }) => id === chosen.note) || newest(notes);
  const [title = 'New Note', ...rest] = note ? lines(note) : ['No notes yet'];
  return (
    <span className="ph-paper" data-family={family}>
      <b>Notes</b>
      <strong>{title}</strong>
      <span>{rest.join('\n')}</span>
    </span>
  );
}

// The phone's own widgets. `choices` gives what a person can choose for a parameter.
const own = {
  clock: {
    app: 'clock',
    name: 'Clock',
    description: 'The time here or in one city.',
    families: ['systemSmall', 'accessoryCircular'],
    parameters: [
      {
        name: 'city',
        title: 'City',
        choices: () => [['', 'Here'], ...Object.keys(timeZones).map((zone) => [zone, cityOf(zone)])],
      },
    ],
    View: ({ chosen, family }) => <Dial zone={chosen.city} bare={!isHome(family)} />,
    says: ({ city }) => (city ? 'Clock, ' + cityOf(city) : 'Clock'),
    open: (node) => phone.open('clock', { tab: 'world' }, node),
  },
  world: {
    app: 'clock',
    name: 'World Clock',
    description: 'The time in the first four cities of your World Clock.',
    families: ['systemMedium'],
    View: World,
    says: () => 'World Clock',
    open: (node) => phone.open('clock', { tab: 'world' }, node),
  },
  photos: {
    app: 'photos',
    name: 'Photos',
    description: 'The newest photo in the library, or one that you choose.',
    families: ['systemSmall', 'systemMedium', 'systemLarge', 'systemExtraLargePortrait'],
    parameters: [{ name: 'photo', title: 'Photo', choices: photoChoices }],
    View: Photo,
    says: ({ photo }) => (photo ? 'A photo' : 'The newest photo'),
    open: (node, { photo }) => phone.open('photos', photo ? { photo } : { newest: true }, node),
  },
  notes: {
    app: 'notes',
    name: 'Notes',
    description: 'The note you changed last, or one that you choose.',
    families: ['systemSmall', 'systemMedium', 'systemLarge', 'systemExtraLargePortrait'],
    parameters: [
      {
        name: 'note',
        title: 'Note',
        choices: ({ notes }) => [
          ['', 'The newest'],
          ...notes.map((note) => [note.id, lines(note)[0] || 'New Note']),
        ],
      },
    ],
    View: Note,
    says: () => 'Notes',
    open: (node, chosen) => phone.open('notes', chosen.note ? { note: chosen.note } : undefined, node),
  },
};
const ownList = Object.entries(own).map(([kind, widget]) => ({ kind, parameters: [], ...widget }));
let theirs = [];
const tcgerKind = (type) => 'tcger:' + type;
/** TCGer's widgets and controls, as its source has them now. */
const readTheirs = () =>
  listWidgets().then(
    (found) =>
      (theirs = found.map((widget) => ({
        ...widget,
        kind: tcgerKind(widget.type),
        app: 'tcger',
        parameters: (widget.parameters || []).map(({ name, title, usual, choices, query }) => ({
          name,
          title,
          usual,
          choices: query
            ? () =>
                choicesOf({ type: widget.type, name, look: lookOf(), saved: get().tcger }).then((rows) => [
                  ['', 'Not chosen'],
                  ...rows,
                ])
            : () => choices,
        })),
      }))),
  );
/** What this phone knows about a kind of widget. TCGer's are known once its list was read. */
export const widgetOf = (kind) =>
  own[kind] ? ownList.find((one) => one.kind === kind) : theirs.find((one) => one.kind === kind);
// What an icon of TCGer offers before its source was read. test-phone.js compares it.
export const firstOfTheirs = {
  kind: 'tcger:CollectionStatsWidget',
  app: 'tcger',
  name: 'Collection Stats',
  families: ['systemSmall', 'systemMedium'],
  parameters: [],
};
/** The widgets of an app that fit on the home screen, the first one for its icon. */
export const homeWidgets = (app) =>
  [...ownList, ...(theirs.length ? theirs : [firstOfTheirs])].filter(
    (widget) => widget.app === app && widget.families?.some(isHome),
  );
export const isKind = (kind) => kind in own || /^tcger:\w+$/.test(kind);
export const appOf = (kind) => own[kind]?.app || 'tcger';
/** All of them, with TCGer's once they are read: { widgets, error, again }. */
export function useWidgets() {
  const [state, set] = useState({ widgets: [...ownList, ...theirs], loading: !theirs.length });
  const [turn, again] = useState(0);
  useEffect(() => {
    let gone;
    const tell = (next) => gone || set({ widgets: [...ownList, ...theirs], ...next });
    if (!theirs.length) tell({ loading: true });
    readTheirs().then(
      () => tell({}),
      (error) => tell({ error: error.message }),
    );
    return () => (gone = true);
  }, [turn]);
  return { ...state, again: () => again(turn + 1) };
}

export const isDark = () => document.documentElement.dataset.appearance === 'dark';
/** What the engine has to know about the phone. */
function lookOf(dark = isDark()) {
  const { device, text, locale } = window.AppPathDevice.settings.get();
  const { engine = 'iphone-16-pro' } = deviceOf(device);
  return {
    // The widgets have two sizes: for phones of 430 points and wider, and for the rest.
    device:
      Math.min(innerWidth, innerHeight) >= 430 && /^iphone/.test(engine)
        ? 'iphone-16-pro-max'
        : 'iphone-16-pro',
    orientation: 'portrait',
    appearance: dark ? 'dark' : 'light',
    dynamic_type: textSizes[text],
    locale: languageOf(locale === 'auto' ? 'en-US' : locale).replace('-', '_'),
    layout_direction: rightToLeft(locale) ? 'rightToLeft' : 'leftToRight',
  };
}
/** Draws again when the phone turns light or dark. */
export function useDark() {
  const [, draw] = useState(0);
  useEffect(() => {
    const seen = new MutationObserver(() => draw((n) => n + 1));
    seen.observe(document.documentElement, { attributes: true, attributeFilter: ['data-appearance'] });
    return () => seen.disconnect();
  }, []);
  return isDark();
}
function useLook(dark) {
  useSettings();
  useDark();
  return lookOf(dark);
}
/** A picture from the engine. The old one stays while the next is drawn. */
export function useDrawn(request, dark) {
  const look = useLook(dark);
  const scale = Math.min(3, Math.max(2, Math.ceil(devicePixelRatio)));
  const key = JSON.stringify({ ...request, look, scale });
  const [state, set] = useState({});
  const [turn, again] = useState(0);
  useEffect(() => {
    let gone;
    draws(JSON.parse(key)).then(
      (drawn) => gone || set({ drawn }),
      (error) => gone || set({ error: error.message }),
    );
    return () => (gone = true);
  }, [key, turn]);
  return { ...state, again: () => (set({}), again(turn + 1)) };
}

/** The empty card that a widget shows until it is drawn, or when it cannot be. */
const Waiting = ({ app, error }) => (
  <span className="ph-waiting" data-error={!!error || undefined}>
    <i>
      <AppIcon id={app} />
    </i>
    {error && <span>{error} Tap to try again.</span>}
  </span>
);
function openTheirs(link, node) {
  const { url, missing } = link ? screenOf(link, get().tcger) : {};
  if (missing) return presentAlert('Not in this preview', `${missing}\n\nThe widget opens ${link}`);
  phone.open('tcger', url ? { url } : undefined, node);
}
const lit = (family) => (isHome(family) ? undefined : true);

/** The look of a widget. `sample` asks for what a gallery shows. */
export function Face({ kind, family, chosen = {}, sample, told, skin = {} }) {
  const [, type] = kind.split(':');
  if (!type) {
    const { View } = own[kind];
    return <View chosen={chosen} family={family} />;
  }
  return <Drawn {...{ type, family, chosen, sample, told, skin }} />;
}
function Drawn({ type, family, chosen, sample, told, skin }) {
  const clear = ['clear', 'tinted'].includes(skin.skin) || undefined;
  const { tcger: saved } = useStore();
  const state = useDrawn(
    { ask: 'draw', type, family, chosen, sample: !!sample, clear, saved },
    lit(family) || !!skin.skin || undefined,
  );
  useEffect(() => told?.(state), [state.drawn, state.error]);
  if (!state.drawn) return <Waiting app="tcger" error={state.error} />;
  return <img src={state.drawn.src} alt="" draggable={false} />;
}

/** How the home screen draws its icons and widgets now. */
export function useSkin() {
  const { look } = useStore();
  return skinOf(look, useDark());
}
/** A widget that opens its app. `hold` has the handlers that listen for a long touch. */
export function Widget({ kind, family, chosen = {}, hold, press, skinned }) {
  const home = useSkin();
  const skin = skinned ? home : undefined;
  const state = useRef({});
  const [text, say] = useState('');
  const act = (node) => {
    if (own[kind]) return own[kind].open(node, chosen);
    if (state.current.error) return state.current.again();
    openTheirs(state.current.drawn?.link, node);
  };
  return (
    <button
      type="button"
      className="ph-widget"
      data-kind={kind}
      data-family={family}
      data-skin={skin?.skin}
      data-appearance={skin?.skin && 'dark'}
      aria-label={own[kind] ? own[kind].says(chosen) : `TCGer widget. ${text}`}
      {...hold}
      onClick={(event) => {
        if (hold?.held(event)) return;
        const node = event.currentTarget;
        if (press) press(() => act(node), node);
        else act(node);
      }}
    >
      <Face
        {...{ kind, family, chosen, skin }}
        told={(next) => {
          state.current = next;
          say(next.error || next.drawn?.text || '');
          // Its sizes and choices are for the menu that a long touch shows.
          if (next.drawn && !widgetOf(kind)) readTheirs().catch(() => {});
        }}
      />
    </button>
  );
}

/** A control of Control Centre, with the symbol that its code asks for. */
export function ControlFace({ widget, size = 26 }) {
  const { drawn } = useDrawn({ ask: 'symbol', symbol: widget.control.symbol }, true);
  return drawn ? (
    <img className="ph-control" src={drawn.src} alt="" style={{ height: size * 2 }} draggable={false} />
  ) : (
    <span className="ph-control" style={{ height: size * 2 }} />
  );
}
export const pressControl = (widget) => openTheirs(widget.control.url);

let turn = 0;
/** What widgets/check.js and an agent ask the phone: all widgets, and one on its own. */
export const forTests = {
  async list() {
    await readTheirs();
    return Promise.all(
      [...ownList, ...theirs].map(
        async ({ kind, app, name, description, families: sizes, file, control, parameters = [] }) => ({
          ...{ kind, app, name, description, families: sizes, file, control },
          parameters: await Promise.all(
            parameters.map(async (one) => ({
              name: one.name,
              title: one.title,
              choices: (await one.choices(get())) || [],
            })),
          ),
        }),
      ),
    );
  },
  draw: ({ kind, family, chosen = {}, clear, ...look }) =>
    draws({
      ...{
        ask: 'draw',
        type: kind.split(':')[1],
        family,
        chosen,
        sample: false,
        clear,
        tell: true,
        scale: 2,
        saved: get().tcger,
      },
      look: { ...lookOf(!isHome(family) || clear || undefined), ...look },
    }),
  symbol: (symbol) => draws({ ask: 'symbol', symbol, look: lookOf(true), scale: 2 }),
  screenOf: (link) => screenOf(link, get().tcger),
  /** Only these widgets on the home screen, as new ones, and in this look. */
  show: (widgets, look) =>
    put((state) => ({
      home: widgets.map((widget) => ({ id: `test-${++turn}`, chosen: {}, ...widget })),
      look: look ? { ...state.look, ...look } : state.look,
    })),
};
