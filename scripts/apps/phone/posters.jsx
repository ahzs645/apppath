// The wallpapers as iOS shows them: all of yours side by side, a gallery for a new one,
// and the two editors, one for the lock screen and one for the home screen.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { presentAlert } from '../controls/alert.js';
import { sceneNames } from '../system/scene.js';
import { addPhoto, chooseFiles } from '../system/photos.js';
import { stillness } from '../system/sheet.js';
import { usePhotos } from './apps/photos.jsx';
import { useHold } from './hold.js';
import { Symbol } from './icons.jsx';
import { useNow } from './kit.jsx';
import { phone } from './link.js';
import { Sign } from './menu.jsx';
import {
  baseOf,
  canBlur,
  clockColours,
  clockFonts,
  clockStyle,
  gradientOf,
  homeArt,
  isLight,
  keyOf,
  kindNames,
  newPaper,
  offers,
  paperOf,
  shade,
  styleBeside,
  styles,
  swatches,
  usualClock,
  withoutPaper,
  withPaper,
} from './paper.js';
import { get, set, useStore } from './state.js';
import { useArt, useMainColour } from './wallpaper.jsx';
import { isKind, Widget } from './widgets.jsx';

/** The date and the time of a lock screen, in the letters of its wallpaper. */
export function LockClock({ paper, now = new Date(), plain }) {
  const { color, ...letters } = clockStyle(paper);
  const date = now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  return (
    <>
      <p className="ph-date" style={{ color }}>
        {/* The short form of iOS has no comma. */}
        {date.replace(',', '')}
      </p>
      <time className="ph-time" style={{ color, ...letters }} data-glass={!paper.clock?.solid || undefined}>
        {plain || (now.getHours() % 12 || 12) + ':' + String(now.getMinutes()).padStart(2, '0')}
      </time>
    </>
  );
}
/** A lock screen in small. Its text grows and shrinks with it. */
function Poster({ paper, now, sample }) {
  return (
    <span className="ph-poster" aria-hidden="true">
      <i className="ph-poster-art" style={useArt(paper.art)} />
      <span className="ph-poster-face">
        <LockClock paper={paper} now={now} plain={sample && '9:41'} />
      </span>
    </span>
  );
}
/** A home screen in small, with blocks for its icons. */
function HomePoster({ paper }) {
  return (
    <span className="ph-poster" aria-hidden="true">
      <i
        className="ph-poster-art"
        data-blur={(paper.home?.blur && canBlur(paper)) || undefined}
        style={useArt(homeArt(paper))}
      />
      <span className="ph-poster-blocks">
        {Array.from({ length: 10 }, (_, i) => (
          <i key={i} />
        ))}
      </span>
      <span className="ph-poster-dock">
        <i />
        <i />
      </span>
    </span>
  );
}
/** Both in small, as Settings and the last question of the editor have them. */
export const PosterPair = ({ paper }) => (
  <span className="ph-poster-pair">
    <Poster paper={paper} sample />
    <HomePoster paper={paper} />
  </span>
);
const nameOfPaper = ({ art }) =>
  [art.kind === 'scene' && art.scene, kindNames[art.kind], styles[art.kind][art.style]]
    .filter(Boolean)
    .join(', ');

/** Hold the lock screen, or the button that the keyboard reaches. */
export function useWallpaperHold() {
  return useHold(() => phone.wallpapers());
}

// --- All of yours -----------------------------------------------------------------

function Carousel({ shut, customize, add }) {
  const state = useStore();
  const now = useNow();
  const { papers } = state;
  const current = papers.indexOf(paperOf(state));
  const [at, setAt] = useState(current);
  const [lifted, setLifted] = useState(false);
  const [entering, setEntering] = useState(!stillness());
  const [leaving, setLeaving] = useState(false);
  const row = useRef(null);
  const drag = useRef(null);
  const last = papers.length;
  // A new wallpaper is the one in use, and a deleted one leaves its place to another.
  useEffect(() => setAt(current), [papers.length, current]);
  useEffect(() => {
    const timer = setTimeout(() => setEntering(false), 30);
    return () => clearTimeout(timer);
  }, []);
  const focus = () => requestAnimationFrame(() => row.current?.querySelector('[data-now] > button')?.focus());
  const go = (next) => {
    setLifted(false);
    setAt(Math.max(0, Math.min(last, next)));
  };
  const choose = (i) => {
    // The end of a drag is not a choice.
    if ('dragged' in row.current.dataset) return;
    if (i !== at) return go(i);
    if (i === last) return add();
    if (lifted) return setLifted(false);
    set({ paper: papers[i].id });
    setLeaving(true);
    setTimeout(shut, stillness() ? 0 : 330);
  };
  const remove = () =>
    presentAlert('Delete this wallpaper?', 'It goes from the lock screen and the home screen.', [
      {
        text: 'Delete Wallpaper',
        style: 'destructive',
        onPress: () => {
          setLifted(false);
          set(withoutPaper(get(), papers[at].id));
          focus();
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  const events = {
    onPointerDown(event) {
      if (!event.isPrimary || event.button) return;
      drag.current = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    },
    onPointerMove(event) {
      const from = drag.current;
      if (!from) return;
      const [x, y] = [event.clientX - from.x, event.clientY - from.y];
      if (!from.way) {
        if (Math.hypot(x, y) < 9) return;
        from.way = Math.abs(x) > Math.abs(y) ? 'x' : 'y';
        row.current.setPointerCapture(event.pointerId);
        row.current.dataset.dragged = '';
      }
      const edge = (at === 0 && x > 0) || (at === last && x < 0);
      row.current.style.setProperty(
        '--by-' + from.way,
        (from.way === 'x' ? x * (edge ? 0.35 : 1) : Math.min(40, y)) + 'px',
      );
    },
    onPointerUp(event) {
      const from = drag.current;
      drag.current = null;
      if (!from?.way) return;
      const [x, y] = [event.clientX - from.x, event.clientY - from.y];
      const fast = event.timeStamp - from.time < 260;
      const rtl = getComputedStyle(row.current).direction === 'rtl' ? -1 : 1;
      if (from.way === 'x' && Math.abs(x) > (fast ? 30 : innerWidth * 0.3)) go(at - Math.sign(x) * rtl);
      if (from.way === 'y' && at < last && papers.length > 1) setLifted(y < (fast ? -30 : -70));
      for (const way of ['x', 'y']) row.current.style.removeProperty('--by-' + way);
      // After the click that follows a drag.
      setTimeout(() => delete row.current?.dataset.dragged);
    },
    onPointerCancel() {
      drag.current = null;
      for (const way of ['x', 'y']) row.current.style.removeProperty('--by-' + way);
      delete row.current.dataset.dragged;
    },
    onKeyDown(event) {
      const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (way) {
        event.preventDefault();
        go(at + way);
        focus();
      }
      if (['Delete', 'Backspace'].includes(event.key) && at < last && papers.length > 1) remove();
    },
  };
  return (
    <div
      className="ph-posters-all"
      data-entering={entering || undefined}
      data-leaving={leaving || undefined}
      inert={leaving}
    >
      <p className="ph-posters-kind" aria-hidden="true">
        {at < last ? kindNames[papers[at]?.art.kind] : ''}
      </p>
      <div
        ref={row}
        className="ph-posters-row"
        role="group"
        aria-label="Your wallpapers"
        style={{ '--at': at }}
        {...events}
      >
        {papers.map((paper, i) => (
          <div
            key={paper.id}
            data-now={i === at || undefined}
            data-lifted={(i === at && lifted) || undefined}
          >
            <button
              type="button"
              tabIndex={i === at ? 0 : -1}
              aria-label={`${nameOfPaper(paper)}, ${i + 1} of ${last}`}
              aria-current={i === current || undefined}
              onClick={() => choose(i)}
            >
              <Poster paper={paper} now={now} />
            </button>
            {i === at && lifted && (
              <button
                type="button"
                className="ph-posters-bin"
                aria-label="Delete this wallpaper"
                onClick={remove}
              >
                <Symbol name="delete" size={34} width={2.2} />
              </button>
            )}
          </div>
        ))}
        <div data-now={at === last || undefined}>
          <button
            type="button"
            className="ph-posters-blank"
            tabIndex={at === last ? 0 : -1}
            onClick={() => choose(last)}
          >
            <Symbol name="add" size={34} width={2} />
            Add New
          </button>
        </div>
      </div>
      <div className="ph-posters-dots" aria-hidden="true">
        {Array.from({ length: last + 1 }, (_, i) => (
          <i key={i} data-now={i === at || undefined} />
        ))}
      </div>
      <div className="ph-posters-foot">
        <button type="button" disabled={at === last} onClick={() => customize(papers[at])}>
          Customize
        </button>
        <button type="button" aria-label="Add a wallpaper" onClick={add}>
          <Symbol name="add" size={24} width={2.6} />
        </button>
      </div>
    </div>
  );
}

// --- The gallery ------------------------------------------------------------------

/** Takes pictures from the computer, which are in Photos afterwards. */
async function choosePhoto() {
  const [file] = await chooseFiles({ many: false });
  return file && addPhoto(file, { name: file.name });
}
function Offers({ pick, close }) {
  const photos = usePhotos().filter(({ kind, sample }) => kind === 'image' && !sample);
  const rows = [
    ['Photos', photos.map(({ id }) => ({ kind: 'photo', photo: id }))],
    ['Emoji', offers.emoji],
    ['Colour', offers.colour],
    ['Collections', sceneNames.map((scene) => ({ kind: 'scene', scene }))],
  ];
  const own = async () => {
    const photo = await choosePhoto();
    if (photo) pick({ kind: 'photo', photo: photo.id });
  };
  return (
    <div className="ph-offers">
      <Top cancel={close} />
      <div className="ph-offers-list">
        {rows.map(([title, arts]) => (
          <section key={title} aria-label={title}>
            <h2>{title}</h2>
            <div>
              {title === 'Photos' && (
                <button type="button" className="ph-offers-own" onClick={own}>
                  <Sign name="wallpaper" size={30} />
                  Choose a Photo
                </button>
              )}
              {arts.map((art) => (
                <button
                  key={keyOf(art)}
                  type="button"
                  aria-label={nameOfPaper({ art })}
                  onClick={() => pick(art)}
                >
                  <Poster paper={{ art }} sample />
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

// --- The editors ------------------------------------------------------------------

const Top = ({ cancel, done, word = 'Done' }) => (
  <div className="ph-posters-top">
    <button type="button" data-ios-material="regular" data-ios-surface="bare" onClick={cancel}>
      Cancel
    </button>
    {done && (
      <button type="button" data-ios-material="regular" data-ios-surface="bare" onClick={done}>
        {word}
      </button>
    )}
  </div>
);
/** The glass at the bottom of an editor. A tap beside it, or Escape, closes it. */
function Panel({ title, close, children }) {
  const box = useRef(null);
  useEffect(() => box.current.focus({ preventScroll: true }), []);
  return (
    <div
      className="ph-posters-cover"
      onClick={(event) => event.target === event.currentTarget && close()}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
    >
      <div
        ref={box}
        className="ph-look-panel ph-posters-panel"
        role="dialog"
        aria-label={title}
        tabIndex={-1}
        data-appearance="dark"
        data-ios-material="regular"
        data-ios-surface="bare"
      >
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}
function Swatches({ value, put }) {
  const [base, setBase] = useState(value);
  const [level, setLevel] = useState(50);
  const use = (colour) => {
    setBase(colour);
    setLevel(50);
    put(colour);
  };
  return (
    <>
      <label className="ph-swatch-own" title="Another colour">
        <input
          type="color"
          aria-label="Another colour"
          value={value}
          onChange={({ target }) => use(target.value)}
        />
        <i style={{ background: value }} />
      </label>
      <div className="ph-swatches" role="radiogroup" aria-label="Colour">
        {swatches.map(([colour, name]) => (
          <button
            key={colour}
            type="button"
            role="radio"
            aria-checked={base === colour}
            aria-label={name}
            style={{ background: colour }}
            onClick={() => use(colour)}
          />
        ))}
      </div>
      <input
        type="range"
        className="ph-swatch-level"
        aria-label="Strength"
        min="0"
        max="100"
        value={level}
        style={{ '--own': value, '--ramp': `#fff, ${base}, ${shade(base, 1)}` }}
        onChange={({ target }) => {
          setLevel(Number(target.value));
          put(shade(base, target.value / 100));
        }}
      />
    </>
  );
}
function ClockPanel({ paper, put, close }) {
  const clock = { ...usualClock, ...paper.clock };
  const change = (next) => put({ clock: { ...clock, ...next } });
  const auto = clockStyle({ art: paper.art, clock: { ...clock, colour: 'auto', solid: true } }).color;
  return (
    <Panel title="Font & Colour" close={close}>
      <div className="ph-clock-fonts" role="radiogroup" aria-label="Font">
        {Object.entries(clockFonts).map(([id, [family, name]]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={clock.font === id}
            aria-label={name}
            style={{ fontFamily: family }}
            onClick={() => change({ font: id })}
          >
            12
          </button>
        ))}
      </div>
      <input
        type="range"
        className="ph-clock-weight"
        aria-label="Weight"
        min="200"
        max="800"
        step="50"
        value={clock.weight}
        onChange={({ target }) => change({ weight: Number(target.value) })}
      />
      <hr />
      <div className="ph-clock-colours" role="radiogroup" aria-label="Colour">
        {clockColours.map(([id, name]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={clock.colour === id}
            aria-label={name}
            style={{ background: id === 'auto' ? auto : id }}
            onClick={() => change({ colour: id })}
          />
        ))}
      </div>
      <div className="ph-look-modes" role="radiogroup" aria-label="Look">
        {[
          [false, 'Glass'],
          [true, 'Solid'],
        ].map(([solid, name]) => (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={clock.solid === solid}
            onClick={() => change({ solid })}
          >
            {name}
          </button>
        ))}
      </div>
    </Panel>
  );
}
function EmojiPanel({ art, put, close }) {
  return (
    <Panel title="Emoji" close={close}>
      <input
        className="ph-emoji-field"
        aria-label="Up to six emoji"
        value={art.emoji}
        onChange={({ target }) => {
          const signs = [...new Intl.Segmenter().segment(target.value)].map(({ segment }) => segment);
          put({ ...art, emoji: signs.slice(-6).join('').trim() });
        }}
      />
      <Swatches value={art.colour} put={(colour) => put({ ...art, colour })} />
    </Panel>
  );
}
function LockEditor({ paper, put, cancel, done, isNew }) {
  const now = useNow();
  const { lockWidgets } = useStore();
  const shown = lockWidgets.filter(({ kind }) => isKind(kind));
  const [panel, setPanel] = useState(isNew && paper.art.kind === 'colour' ? 'art' : null);
  const from = useRef(null);
  const { art } = paper;
  const all = Object.keys(styles[art.kind]);
  const style = art.style ?? all[0];
  const turn = (way) => put({ art: { ...art, style: styleBeside(art, way) } });
  const picture = useArt(art);
  const ink = { color: clockStyle(paper).color };
  const word = isNew ? 'Add' : 'Done';
  return (
    <div
      className="ph-editor"
      data-panel={panel || undefined}
      data-light={isLight(art) || undefined}
      onPointerDown={(event) => {
        from.current = event.target.closest('button,input,.ph-look-panel') ? null : event.clientX;
      }}
      onPointerUp={(event) => {
        const by = from.current === null ? 0 : event.clientX - from.current;
        from.current = null;
        if (Math.abs(by) > 44) turn(-Math.sign(by));
      }}
    >
      <i key={style} className="ph-poster-art" style={picture} />
      {!panel && <Top cancel={cancel} done={done} word={word} />}
      <LockClock paper={paper} now={now} />
      <button
        type="button"
        className="ph-editor-clock"
        aria-label="Font and colour of the clock"
        style={ink}
        onClick={() => setPanel('clock')}
      />
      <button
        type="button"
        className="ph-editor-widgets"
        aria-label={shown.length ? 'Change the widgets' : 'Add widgets'}
        style={ink}
        onClick={() => phone.gallery({ place: 'Lock Screen' })}
      >
        {shown.length ? (
          <span className="ph-lock-widgets" inert>
            {shown.map(({ id, kind, size, chosen }) => (
              <Widget key={id} kind={kind} family={size} chosen={chosen} />
            ))}
          </span>
        ) : (
          <>
            <Symbol name="add" size={16} width={3} />
            Add Widgets
          </>
        )}
      </button>
      {baseOf(art) && !panel && (
        <button
          type="button"
          className="ph-editor-own"
          aria-label={art.kind === 'emoji' ? 'Emoji and colour' : 'Background colour'}
          style={{ background: art.colour }}
          onClick={() => setPanel('art')}
        >
          {art.kind === 'emoji' && [...new Intl.Segmenter().segment(art.emoji)][0]?.segment}
        </button>
      )}
      <div
        className="ph-editor-style"
        role="slider"
        tabIndex={0}
        aria-label="Style"
        aria-valuemin={1}
        aria-valuemax={all.length}
        aria-valuenow={all.indexOf(style) + 1}
        aria-valuetext={styles[art.kind][style]}
        onKeyDown={(event) => {
          const way = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
          if (way) (event.preventDefault(), turn(way));
        }}
      >
        <b>{styles[art.kind][style]}</b>
        <span>
          {all.map((id) => (
            <i key={id} data-now={id === style || undefined} />
          ))}
        </span>
      </div>
      {panel === 'clock' && <ClockPanel paper={paper} put={put} close={() => setPanel(null)} />}
      {panel === 'art' &&
        (art.kind === 'emoji' ? (
          <EmojiPanel art={art} put={(next) => put({ art: next })} close={() => setPanel(null)} />
        ) : (
          <Panel title="Background Colour" close={() => setPanel(null)}>
            <Swatches value={art.colour} put={(colour) => put({ art: { ...art, colour } })} />
          </Panel>
        ))}
    </div>
  );
}
/** The real home screen in small. It is a copy, so nothing in it can be pressed. */
function HomeCopy() {
  const box = useRef(null);
  useLayoutEffect(() => {
    const copy = () => {
      const own = document.querySelector('.ph-phone > .ph-home').cloneNode(true);
      for (const name of ['data-half', 'data-folder', 'aria-hidden']) own.removeAttribute(name);
      box.current.replaceChildren(own);
    };
    copy();
    // Widgets can need a moment for their first picture.
    const timer = setTimeout(copy, 900);
    return () => clearTimeout(timer);
  }, []);
  return <div ref={box} className="ph-home-copy" inert />;
}
function HomeEditor({ paper, put, cancel, done }) {
  const [panel, setPanel] = useState(null);
  const home = { kind: 'pair', ...paper.home };
  const main = useMainColour(paper.art) || '#9eb7bd';
  const photos = usePhotos().filter(({ kind }) => kind === 'image');
  const change = (next) => put({ home: { ...home, ...next } });
  const pair = useArt(paper.art);
  const picture = useArt(homeArt(paper));
  const colour = home.colour || main;
  const blurs = canBlur(paper);
  const choose = (kind) => {
    // A second tap on a colour opens its swatches.
    if (home.kind === kind && kind !== 'pair') return setPanel(kind);
    if (kind === 'photo' && !home.photo) return setPanel(kind);
    change({ kind, colour });
  };
  const choices = [
    ['pair', 'Pair', pair],
    ['colour', 'Colour', { background: colour }],
    ['gradient', 'Gradient', { background: gradientOf(colour, 'vibrant') }],
    ['photo', 'Photo', {}],
  ];
  return (
    <div className="ph-editor ph-editor-home">
      {!panel && <Top cancel={cancel} done={done} />}
      <div className="ph-home-small">
        <i className="ph-poster-art" data-blur={(home.blur && blurs) || undefined} style={picture} />
        <HomeCopy />
      </div>
      <div className="ph-home-choices">
        <div role="radiogroup" aria-label="Home screen wallpaper">
          {choices.map(([kind, name, style]) => (
            <button
              key={kind}
              type="button"
              role="radio"
              aria-checked={home.kind === kind}
              data-kind={kind}
              onClick={() => choose(kind)}
            >
              <i style={style}>
                {kind === 'photo' && <Symbol name="picture" size={22} width={1.8} />}
                {home.kind === kind && ['colour', 'gradient'].includes(kind) && (
                  <Symbol name="add" size={18} width={2.4} />
                )}
              </i>
              {name}
            </button>
          ))}
        </div>
        <hr />
        <button
          type="button"
          aria-pressed={!!home.blur && blurs}
          disabled={!blurs}
          onClick={() => change({ blur: !home.blur })}
        >
          <i>
            <Symbol name="drop" size={20} width={2} />
          </i>
          Blur
        </button>
      </div>
      {['colour', 'gradient'].includes(panel) && (
        <Panel title="Choose Colour" close={() => setPanel(null)}>
          <Swatches value={colour} put={(next) => change({ colour: next })} />
        </Panel>
      )}
      {panel === 'photo' && (
        <Panel title="Choose Photo" close={() => setPanel(null)}>
          <div className="ph-posters-photos">
            <button
              type="button"
              aria-label="From this computer"
              onClick={async () => {
                const photo = await choosePhoto();
                if (photo) (change({ kind: 'photo', photo: photo.id }), setPanel(null));
              }}
            >
              <Symbol name="add" size={26} width={2.2} />
            </button>
            {photos.map(({ id, name }) => (
              <PhotoChoice
                key={id}
                id={id}
                name={name}
                on={home.photo === id}
                pick={() => (change({ kind: 'photo', photo: id }), setPanel(null))}
              />
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
const PhotoChoice = ({ id, name, on, pick }) => (
  <button
    type="button"
    aria-label={name}
    aria-pressed={on}
    style={useArt({ kind: 'photo', photo: id })}
    onClick={pick}
  />
);
/** The last question for a new wallpaper. */
const PairQuestion = ({ paper, pair, home, close }) => (
  <Panel title="Home Screen" close={close}>
    <PosterPair paper={paper} />
    <button type="button" className="ph-posters-set" onClick={pair}>
      Set as Wallpaper Pair
    </button>
    <button type="button" className="ph-posters-later" onClick={home}>
      Customize Home Screen
    </button>
  </Panel>
);

/** `asked` is where it starts: all, new, lock or home. */
export function Posters({ asked, shut }) {
  const [view, setView] = useState(asked);
  const [draft, setDraft] = useState(() => paperOf(get()));
  const [asks, setAsks] = useState(false);
  const box = useRef(null);
  const touched = useRef(false);
  const isNew = !get().papers.some(({ id }) => id === draft.id);
  useEffect(() => {
    if (!box.current.contains(document.activeElement)) box.current.focus({ preventScroll: true });
  }, [view]);
  const put = (next) => setDraft((old) => ({ ...old, ...next }));
  // Each editor goes back to where it was opened from.
  const back = () => {
    setAsks(false);
    if (asked === view) return shut();
    setView(!isNew ? 'all' : view === 'lock' ? 'new' : 'lock');
  };
  const save = () => {
    set(withPaper(get(), draft));
    setAsks(false);
    if (asked === 'home' || asked === 'lock') shut();
    else setView('all');
  };
  const leave = () => {
    if (asks) setAsks(false);
    else if (view === 'all') shut();
    else back();
  };
  return (
    <div
      ref={box}
      className="ph-posters"
      role="dialog"
      aria-modal="true"
      aria-label="Wallpapers"
      tabIndex={-1}
      data-view={view}
      // The finger whose hold opened this still has to leave, and presses nothing here.
      onPointerDownCapture={() => (touched.current = true)}
      onClickCapture={(event) => event.detail && !touched.current && event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        leave();
      }}
    >
      {view === 'all' && (
        <Carousel
          shut={shut}
          customize={(paper) => (setDraft(paper), setView('lock'))}
          add={() => setView('new')}
        />
      )}
      {view === 'new' && <Offers close={back} pick={(art) => (setDraft(newPaper(art)), setView('lock'))} />}
      {view === 'lock' && (
        <LockEditor
          paper={draft}
          put={put}
          isNew={isNew}
          cancel={back}
          done={() => (isNew ? setAsks(true) : save())}
        />
      )}
      {view === 'home' && <HomeEditor paper={draft} put={put} cancel={back} done={save} />}
      {asks && (
        <PairQuestion
          paper={draft}
          pair={save}
          home={() => (setAsks(false), setView('home'))}
          close={() => setAsks(false)}
        />
      )}
    </div>
  );
}
