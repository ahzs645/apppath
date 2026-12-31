import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { dismissOnEscape } from './escape.js';
import { beginEntrance, landing, releaseCurve, sampleDrag, slideOut } from './motion.js';
import { rubberBand } from './springs.js';

// An inset iPhone sheet projects its content into a narrower viewport.
// Pass that ratio to UILabel so it measures its own text at the final size.
// The browser still lays out a full-height line and a full-size tap target.
export const SheetScale = React.createContext(1);
export const SheetTint = React.createContext(null);
// A sheet with its own opaque surface, such as the results table, holds content
// that scrolls by itself. The toolbar gives it the whole width and height.
export const SheetSurface = React.createContext(false);
// A project's sheet, whose search field stands at the bottom, as on iOS 27.2.
export const SheetPaper = React.createContext(false);
// Whether the content lies above the page, which iOS shows with lighter greys in the dark.
export const SheetRaised = React.createContext(false);
// While its search field is in use, a form stands at full height. The app is not
// told: closing the search brings back the height that it had.
export const SheetSearch = React.createContext(null);
const key = (value) => (typeof value === 'string' ? value : (value?.height ?? 'fraction-' + value?.fraction));
const viewport = () => window.visualViewport?.height || window.innerHeight;

function sheetSize(detent, maximum) {
  const raw = typeof detent === 'string' ? detent : (detent.height ?? detent.fraction * maximum);
  return window.appPathUIKit.detentHeight(raw, maximum);
}

// Keep sheet heights, selection callbacks, and dismissal rules from the
// source Group. Neither a transparent overlay nor a modal focus lock should
// intercept gestures on the exposed map at an interactive detent.
export function MapSheet({ group, close, closing, onExit }) {
  // React Native Web puts a full-screen Modal into a separate stacking
  // context and traps focus there. Present a nested sheet inside its own
  // modal. A sheet on the map must stay below any subsequently opened modal.
  const anchor = useRef(null);
  const [host, setHost] = useState(null);
  useLayoutEffect(() => {
    setHost(anchor.current.closest('[aria-modal="true"]:not(.pg-sheet)') || document.body);
  }, []);
  return <>
    <span ref={anchor} hidden aria-hidden="true" />
    {host && <SheetPanel host={host} group={group} close={close} closing={closing} onExit={onExit} />}
  </>;
}

function SheetPanel({ host, group, close, closing, onExit }) {
  const prop = (name) => group.props.modifiers.find((m) => m?.name === name)?.args ?? [];
  const [sizes, options = {}] = prop('presentationDetents');
  const [locked] = prop('interactiveDismissDisabled');
  const [background] = prop('presentationBackgroundInteraction');
  const [onLayout] = prop('onGeometryChange');
  const [surface] = prop('presentationBackground');
  const [{height,width}, resize] = useState(()=>({height:viewport(),width:window.innerWidth}));
  const [changed, commit] = useState(null);
  const [tracking, follow] = useState(null);
  const [searching, search] = useState(false);
  const pointer = useRef(null);
  const release = useRef(null);
  const frame = useRef(null);
  const latest = useRef({});
  // Take the name from the same navigationTitle that the source passed
  // down to its toolbar. The wrapper Group carries only presentation state.
  const navigation = React.Children.toArray(group.props.children)[0];
  const toolbar = React.Children.toArray(navigation?.props?.children)[0];
  const body = React.Children.toArray(toolbar?.props?.children)[0];
  const title = [body, ...React.Children.toArray(body?.props?.children)]
    .flatMap((view) => view?.props?.modifiers ?? [])
    .find((m) => m?.name === 'navigationTitle')?.args[0];
  // Ride options presents a Form over its own full-screen modal. The
  // card colour applies to the expanded form. The resting one is glass.
  const ride=host!==document.body && title==='Ride options' && height>width && width<700;
  const [tint]=prop('tint');
  const table=!ride && typeof surface==='string';
  // On an iPhone held upright every height below the full one floats: forms,
  // tables, and the reader's strip. Wide split views keep their own layout.
  const form=height>width && width<700;
  const top=(form && window.appPathSafeArea?.top) || Math.min(54,Math.round(height*.06));
  const max=Math.max(1,height-top);
  const gap=8;
  // UIKitWeb resolves half the available height. The medium form uses
  // that midpoint as its top and includes the lower safe area below it.
  // The resting edge bisects the area clear of the 44pt bar.
  const medium=height-44;
  // A height in points is that of the content above the home indicator.
  const below=window.appPathSafeArea?.bottom ?? 0;
  const size=value=>{
    if(!form || value==='large') return sheetSize(value,max);
    if(value==='medium') return height-gap-sheetSize(value,medium);
    return Math.min(max-gap,sheetSize(value,max)+Math.max(0,below-gap));
  };
  const stops = sizes
    .map((value) => ({ value, id: key(value), height: size(value) }))
    .filter((s) => s.height > 0)
    .sort((a, b) => a.height - b.height);
  if (!stops.length) stops.push({ id: 'large', value: 'large', height: max });
  const first = stops[0];
  const last = stops.at(-1);
  const requested = key(options.selection ?? first.value);
  const tall = searching && stops.find((s) => s.id === 'large');
  const current = tall || (stops.find((s) => s.id === (changed ?? requested)) ?? first);
  const floating=form && current.id!=='large';
  // Ride options is glass at rest and solid once it is pulled up.
  // The thick material of a project looks solid on iOS, in both heights.
  const paper=!ride && !table && !!surface;
  const solid=ride ? !floating : table || paper;
  // Every other form is a list on a solid page once it is pulled up.
  const full=!ride && !table && form && !floating;
  const inset=floating?gap:0;
  const index = stops.indexOf(current);
  const interactive =
    background === 'enabled' ||
    background?.type === 'enabled' ||
    (background?.type === 'enabledUpThrough' && current.height <= size(background.detent) + 0.1);
  const geometry = { x: inset, y: height - current.height-inset, width: width-2*inset, height: current.height };
  latest.current = { onLayout, close, locked: locked || closing, onExit };
  const hasSteps = stops.length > 1;

  useLayoutEffect(() => beginEntrance(frame.current, 'pg-show'), []);
  useLayoutEffect(() => {
    if (interactive) return;
    return beginEntrance(frame.current.parentElement.querySelector('.pg-dim'), 'pg-dim-in');
  }, [interactive]);

  useLayoutEffect(() => {
    if (!closing) {
      release.current = null;
      return;
    }
    pointer.current = null;
    const panel = frame.current;
    return slideOut(panel, 'panel', () => latest.current.onExit?.(),
      panel.parentElement.querySelector('.pg-dim'), release.current?.speed);
  }, [closing]);

  useLayoutEffect(() => {
    const update = () => resize(previous=>{
      const height=viewport(),width=window.innerWidth;
      return height===previous.height && width===previous.width?previous:{height,width};
    });
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);
  useLayoutEffect(() => {
    commit(null);
    follow(null);
    pointer.current = null;
  }, [requested, sizes.map(key).join('/')]);
  useLayoutEffect(() => {
    // The phone reports where the content of the table starts, not the sheet's
    // own edge, so the map scale rests mostly behind it.
    const content = floating && table ? { ...geometry, y: geometry.y + 37 } : geometry;
    const token = requestAnimationFrame(() => latest.current.onLayout?.(content));
    return () => cancelAnimationFrame(token);
  }, [geometry.y, geometry.width, geometry.height, floating && table, !!onLayout]);

  // Retain the form's own input focus. Return to the opener after dismissal.
  useLayoutEffect(() => {
    const previous = document.activeElement;
    const panel = frame.current;
    const keyDown = (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented || latest.current.locked) return;
      if (document.querySelector('dialog[open]')) return;
      const modal = document.querySelector('[aria-modal="true"][role="dialog"]:not(.pg-sheet)');
      if (modal && modal !== host) return;
      if ([...host.querySelectorAll('.pg-sheet')].at(-1) !== panel) return;
      dismissOnEscape(event);
      latest.current.close();
    };
    document.addEventListener('keydown', keyDown);
    return () => {
      document.removeEventListener('keydown', keyDown);
      // Let cleanup restore interactivity before trying to focus the opener.
      queueMicrotask(() => {
        if (previous?.isConnected && !panel.contains(previous)) previous.focus?.({ preventScroll: true });
      });
    };
  }, [host]);
  useLayoutEffect(() => {
    if (interactive) return;
    const roots = host === document.body
      ? [document.getElementById('mobile')].filter(Boolean)
      : [...host.children].filter(node => !node.contains(frame.current));
    const enabled = roots.filter(node => !node.inert);
    for (const node of enabled) node.inert = true;
    if (!frame.current.contains(document.activeElement)) frame.current.focus({ preventScroll: true });
    return () => {
      for (const node of enabled) node.inert = false;
    };
  }, [host, interactive]);
  function select(next, speed = 0) {
    const node = frame.current;
    node.style.removeProperty('--ap-release');
    const curve = next && releaseCurve('panel', next.height - node.getBoundingClientRect().height, speed);
    if (curve) node.style.setProperty('--ap-release', curve);
    if (!next || next.id === current.id) return;
    search(false);
    commit(next.id);
    options.onSelectionChange?.(next.value);
  }
  function down(e) {
    if (e.button !== 0 || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    // Capture the visible presentation height if a previous detent is
    // still settling. Grabbing the handle should never cause a jump.
    const from = frame.current.getBoundingClientRect().height;
    pointer.current = { id: e.pointerId, start: e.clientY, from, lastY:e.clientY, lastTime:e.timeStamp, velocity:0 };
    follow(from);
  }
  function move(e) {
    const p = pointer.current;
    if (p?.id !== e.pointerId) return;
    sampleDrag(p, e.clientY, e.timeStamp);
    const next = p.from + p.start - e.clientY;
    // The finger keeps moving the sheet past its last detent with growing
    // resistance. The room above it is the limit, so it never leaves the screen.
    const low = locked ? first.height : Math.min(60, first.height);
    if (next > last.height) follow(last.height + rubberBand(next - last.height, height - 2 * inset - last.height));
    else if (locked && next < low) follow(low + rubberBand(next - low, low / 3));
    else follow(Math.max(low, next));
  }
  function up(e) {
    const p = pointer.current;
    if (p?.id !== e.pointerId) return;
    const distance = p.start - e.clientY;
    sampleDrag(p, e.clientY, e.timeStamp);
    pointer.current = null;
    follow(null);
    if (Math.abs(distance) < 5) return;
    // Suppress the click following pointerup on the grabber.
    const el = e.currentTarget;
    const skip = (click) => {
      if (click.detail) click.stopPropagation();
    };
    el.addEventListener('click', skip, { capture: true, once: true });
    setTimeout(() => el.removeEventListener('click', skip, true), 0);
    const target=landing(stops,index,p.from,distance,p.velocity,locked);
    if (target < 0) {
      // Begin the dismissal at the visible height. Restoring the detent
      // here would pull the handle back up as the card slides down.
      release.current = {height:frame.current.getBoundingClientRect().height, speed:-p.velocity};
      close();
    } else select(stops[target],p.velocity);
  }
  function keyboard(event) {
    const positions = { ArrowUp: index + 1, ArrowDown: index - 1, Home: 0, End: stops.length - 1 };
    if (positions[event.key] === undefined) return;
    event.preventDefault();
    select(stops[positions[event.key]]);
  }
  return createPortal(
    <div className="pg-sheet-layer" inert={closing || undefined} data-closing={closing || undefined}
      data-blocked={!interactive} data-floating={floating} data-form={form} style={{padding:inset}}>
      {!interactive && (
        <div
          className="pg-dim"
          onClick={() => {
            if (!locked) close();
          }}
        />
      )}
      <div
        className="pg-sheet"
        role="dialog"
        tabIndex={-1}
        aria-modal={!interactive}
        aria-label={typeof title === 'string' ? title : 'Map panel'}
        data-ios-ride={ride || undefined}
        data-ios-table={table || undefined}
        data-ios-full={full || undefined}
        data-ios-paper={paper || undefined}
        data-ios-material={solid ? undefined : 'sheet'}
        data-ios-density={surface?.material}
        ref={frame}
        data-control="UISheetPresentationController.Detent"
        data-detent={current.id}
        data-dragging={tracking != null}
        data-locked={!!locked}
        style={{
          '--ride-tint': tint,
          '--app-tint': tint,
          '--pg-reserve': Math.max(0, Math.min(window.appPathSafeArea?.top ?? top, height-2*inset-Math.max(last.height,tracking ?? 0)))+'px',
          height: (closing ? release.current?.height : null) ?? tracking ?? current.height,
          backgroundColor: typeof surface === 'string' ? surface : undefined,
        }}
      >
        {prop('presentationDragIndicator')[0] !== 'hidden' && (
          <button
            type="button"
            className="pg-handle"
            title={hasSteps ? 'Change panel height' : 'Dismiss panel'}
            aria-label={hasSteps ? 'Change panel height' : 'Dismiss panel'}
            disabled={!hasSteps && !!locked}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onKeyDown={keyboard}
            onPointerCancel={() => {
              pointer.current = null;
              follow(null);
            }}
            onClick={() => {
              if (hasSteps) select(current === last ? first : stops[index + 1]);
              else if (!locked) close();
            }}
          >
            <span />
          </button>
        )}
        <div className="pg-sheet-body" style={(ride || table || !title) && floating ? {zoom:geometry.width/width}:undefined}>
          <SheetScale.Provider value={floating && !ride && !table && title ? geometry.width / width : 1}>
            <SheetTint.Provider value={tint}>
              <SheetSurface.Provider value={table}>
                <SheetRaised.Provider value={true}>
                  <SheetPaper.Provider value={paper && form}>
                    <SheetSearch.Provider value={search}>{group.props.children}</SheetSearch.Provider>
                  </SheetPaper.Provider>
                </SheetRaised.Provider>
              </SheetSurface.Provider>
            </SheetTint.Provider>
          </SheetScale.Provider>
        </div>
      </div>
    </div>,
    host,
  );
}
