import React, { useLayoutEffect, useRef, useState } from 'react';
import { profiles, sampleDrag, springCurve } from './motion.js';
import { holdBack, picture } from './picture.js';

// The inline toolbar owns its leading item. A nested sheet starts a new
// stack and must never inherit the parent page's Back action.
export const BackAction = React.createContext(null);
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)');
const fraction = (x) => Math.max(0, Math.min(1, x));
const refresh = () => window.dispatchEvent(new Event('apppath-page'));

// React takes the old page away in the commit that adds the new one. Keep a
// picture of it, with what was scrolled and drawn, to move away underneath.
export class PageStack extends React.Component {
  host = React.createRef();
  getSnapshotBeforeUpdate(before) {
    if (this.props.depth <= before.depth || reduceMotion().matches) return null;
    return picture(this.host.current.firstElementChild);
  }
  componentDidUpdate(before, state, old) {
    const page = old && this.host.current.querySelector('.pg-page[data-enter=true]');
    if (!page) return;
    const under = document.createElement('div');
    under.className = 'pg-page-under';
    under.dataset.picture = 'true';
    under.inert = true;
    under.setAttribute('aria-hidden', 'true');
    under.append(old.node);
    page.prepend(under);
    old.scroll();
    const front = page.querySelector(':scope > .pg-page-front');
    const back = holdBack(page, front, under, { arriving: true });
    const motion = front.getAnimations().find((item) => item.animationName === 'pg-forward');
    // A drag or Back takes over with the live page, so the picture goes at once.
    const done = () => {
      under.remove();
      back?.();
    };
    if (motion) motion.finished.then(done, done);
    else done();
  }
  render() {
    return (
      <div ref={this.host} style={{ display: 'contents' }}>
        {this.props.children}
      </div>
    );
  }
}

export function PushedPage({ onBack, underneath, children, enter = true }) {
  const node = useRef(null),
    front = useRef(null),
    under = useRef(null),
    slide = useRef(null),
    restore = useRef(null),
    latest = useRef(onBack);
  const [phase, setPhase] = useState('idle');
  const [incoming, setIncoming] = useState(() => enter && !reduceMotion().matches);
  const dragging = phase !== 'idle';
  latest.current = onBack;
  useLayoutEffect(() => {
    refresh();
    return refresh;
  }, []);

  // Admission belongs to this mount. Restoring motion later must not
  // replay a push on a page that's already open.
  useLayoutEffect(() => {
    if (!incoming) return;
    const page = front.current;
    const reduced = reduceMotion();
    const complete = (event) => {
      if (event.target === page && event.animationName === 'pg-forward') setIncoming(false);
    };
    const change = () => {
      if (reduced.matches) setIncoming(false);
    };
    page.addEventListener('animationend', complete);
    page.addEventListener('animationcancel', complete);
    reduced.addEventListener('change', change);
    change();
    return () => {
      page.removeEventListener('animationend', complete);
      page.removeEventListener('animationcancel', complete);
      reduced.removeEventListener('change', change);
    };
  }, [incoming]);

  // An edge drag or Back can interrupt pg-forward. Start at the actual
  // visible offset, but decide whether to pop using the finger's travel.
  function begin(drag) {
    const bounds = node.current.getBoundingClientRect();
    if (!bounds.width) return false;
    drag.width = bounds.width;
    drag.origin = fraction((front.current.getBoundingClientRect().left - bounds.left) / drag.width);
    if (front.current.contains(document.activeElement)) restore.current = document.activeElement;
    setIncoming(false);
    return true;
  }
  function position(drag, distance) {
    drag.distance = fraction(distance / drag.width);
    drag.ratio = fraction(drag.origin + drag.distance);
    node.current.style.setProperty('--progress', String(drag.ratio));
  }
  function down(e) {
    if (!e.isPrimary || e.button !== 0 || slide.current || !node.current) return;
    // WebKit may otherwise start a document selection and never deliver
    // the release to the pointer capture owner.
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    slide.current = {
      id: e.pointerId,
      x: e.clientX,
      lastY: -e.clientX,
      lastTime: e.timeStamp,
      velocity: 0,
    };
  }
  function move(e) {
    const drag = slide.current;
    if (e.pointerId !== drag?.id || drag.pop !== undefined) return;
    sampleDrag(drag, -e.clientX, e.timeStamp);
    const distance = e.clientX - drag.x;
    if (!drag.width) {
      if (distance < 6 || !begin(drag)) return;
      setPhase('dragging');
    }
    position(drag, distance);
    refresh();
  }
  function finish(e, cancelled) {
    const drag = slide.current;
    if (e.pointerId !== drag?.id || drag.pop !== undefined) return;
    if (!drag.width) {
      slide.current = null;
      return;
    }
    sampleDrag(drag, -e.clientX, e.timeStamp);
    drag.pop = !cancelled && (drag.distance >= 0.45 || (drag.distance > 0.13 && drag.velocity > 0.65));
    setPhase('settling');
  }
  function back() {
    if (!node.current || slide.current) return;
    if (reduceMotion().matches) return latest.current();
    const drag = { pop: true, velocity: 0 };
    if (!begin(drag)) return latest.current();
    slide.current = drag;
    position(drag, 0);
    setPhase('settling');
  }

  // Wait for the same React commit to mount the destination and retire
  // the entrance, even when a quick swipe ends before the next paint.
  useLayoutEffect(() => {
    const view = node.current;
    // The Back button keeps its place under a finger too.
    if (phase === 'dragging') return holdBack(view, front.current, under.current);
    if (phase === 'idle') {
      view.style.removeProperty('--progress');
      const previous = restore.current;
      restore.current = null;
      if (previous?.isConnected && document.activeElement === document.body)
        previous.focus({ preventScroll: true });
      return;
    }
    if (phase !== 'settling') return;
    const drag = slide.current;
    const pages = [front.current, under.current].filter(Boolean);
    const starts = pages.map((page) => getComputedStyle(page).transform);
    view.style.setProperty('--progress', drag.pop ? '1' : '0');
    const reduced = reduceMotion();
    const remaining = Number(drag.pop) - drag.ratio;
    let active = true;
    function complete() {
      if (!active || !view.isConnected || slide.current !== drag) return;
      slide.current = null;
      setPhase('idle');
      if (drag.pop) {
        restore.current = null;
        latest.current();
      }
      refresh();
    }
    if (reduced.matches || !front.current.animate || Math.abs(remaining) <= 0.002) {
      complete();
      return;
    }
    const { duration: full, omega } = profiles.push;
    const duration = Math.max(110, full * Math.sqrt(Math.abs(remaining)));
    const velocity = Math.max(-5, Math.min(12, (drag.velocity * 1000) / (drag.width * remaining)));
    const easing = CSS.supports('animation-timing-function', 'linear(0,1)')
      ? springCurve({ ...profiles.push, duration, omega: (omega * full) / duration }, velocity)
      : 'cubic-bezier(.2,.78,.2,1)';
    const settled = holdBack(view, front.current, under.current, { leaving: drag.pop && duration });
    const animations = pages.map((page, i) =>
      page.animate(
        [{ transform: starts[i] }, { transform: getComputedStyle(page).transform }],
        { duration, easing },
      ),
    );
    const stop = () => animations.forEach((item) => item.finish());
    reduced.addEventListener('change', stop);
    Promise.allSettled(animations.map((item) => item.finished)).then(complete);
    return () => {
      active = false;
      reduced.removeEventListener('change', stop);
      animations.forEach((item) => item.cancel());
      settled?.();
    };
  }, [phase]);

  return (
    <div ref={node} className="pg-page" data-ios-page="pushed" data-sliding={dragging} data-enter={incoming}>
      {dragging && underneath && (
        <div ref={under} className="pg-page-under" aria-hidden="true" inert>
          <BackAction.Provider value={null}>{underneath}</BackAction.Provider>
        </div>
      )}
      <div ref={front} className="pg-page-front" inert={dragging || undefined}>
        <BackAction.Provider value={back}>{children}</BackAction.Provider>
      </div>
      <div
        className="pg-page-edge"
        aria-hidden="true"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => finish(e, false)}
        onPointerCancel={(e) => finish(e, true)}
        onLostPointerCapture={(e) => finish(e, true)}
      />
    </div>
  );
}
