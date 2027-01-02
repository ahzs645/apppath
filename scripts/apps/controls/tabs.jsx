import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PackGlyph, SymbolView, useLook } from '../icons.jsx';
import { releaseCurve, sampleDrag, trackStretch } from './motion.js';

import { Glyph, glyphSource } from './glyphs.jsx';

export function MapBar({ tabs, selectedTab, onSelectionChange, dark, selectedColor, fallback: Fallback }) {
  const host = useRef(null);
  const track = useRef(null);
  const drag = useRef(null);
  const lens = useRef(null);
  const stretch = useRef(null);
  const look = useLook();
  const [width, measure] = useState(0);
  const [scrub, setScrub] = useState(null);
  // On iOS a short tap raises the glass too. It lands about 0.3 seconds later.
  const [lifted, lift] = useState(false);
  const landing = useRef();
  useLayoutEffect(() => () => clearTimeout(landing.current), []);
  const held = !!scrub || lifted;
  useLayoutEffect(() => {
    const box = host.current;
    const observer = new ResizeObserver(() => measure(box.clientWidth));
    observer.observe(box);
    measure(box.clientWidth);
    return () => observer.disconnect();
  }, []);
  const spec = useMemo(() => ({ items: tabs, selected: selectedTab, width }), [tabs, selectedTab, width]);
  const bar = useMemo(() => width > 0 && window.appPathUIKit.mapTabs(spec), [spec]);
  const selected = bar?.selected ?? 0;
  // PGMaps requests UITabBar.ItemPositioning.fill. Keep UIKitWeb's compact
  // layout until its natural width leaves at least 20pt per side. On wide
  // phones the lens extends 7pt beyond each side of the item's hit region.
  const expanded = bar && width - Math.round(bar.width) >= 40;
  const plateWidth = expanded ? Math.min(width - 40, 400) : bar?.width;
  const inset = expanded ? 12 : 4;
  const rim = expanded ? 5 : 4;
  const pitch = bar ? (plateWidth - 2 * inset) / tabs.length : 0;
  const active = scrub?.index ?? selected;
  const offset = scrub?.offset ?? selected * pitch;
  function cancel() {
    drag.current = null;
    stretch.current?.reset();
    setScrub(null);
  }
  function choose(index) {
    // Let UITabBar dispatch UIControl.primaryActionTriggered, then use the
    // delegate's event, exactly as requireNativeView would do on an iPhone.
    const event = window.appPathUIKit.mapTabs({ ...spec, tap: index })?.event;
    if (event) onSelectionChange({ nativeEvent: { tab: event } });
  }
  function key(event, index) {
    const n = tabs.length;
    const next = { ArrowLeft: (index + n - 1) % n, ArrowRight: (index + 1) % n, Home: 0, End: n - 1 }[
      event.key
    ];
    if (next === undefined) return;
    event.preventDefault();
    track.current.querySelectorAll('button')[next].focus();
    choose(next);
  }
  function down(e) {
    if (!e.isPrimary || e.button !== 0) return;
    const button = e.target.closest('button');
    if (!button) return;
    button.setPointerCapture(e.pointerId);
    const index = Array.from(track.current.querySelectorAll('button')).indexOf(button);
    drag.current = {
      id: e.pointerId, x: e.clientX, y: e.clientY, index, start: e.timeStamp,
      lastY: -e.clientX, lastTime: e.timeStamp, velocity: 0,
    };
    const { left, top } = track.current.getBoundingClientRect();
    track.current.style.transformOrigin = `${e.clientX - left}px ${e.clientY - top}px`;
    stretch.current ??= trackStretch(lens.current);
    lens.current.style.removeProperty('--ap-release');
    setScrub({ index, offset: index * pitch, rise: 0 });
  }
  function move(e) {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
    d.moved = true;
    sampleDrag(d, -e.clientX, e.timeStamp);
    stretch.current.move(e.clientX, e.timeStamp);
    const rect = track.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * plateWidth) / rect.width - inset;
    const nearest = Math.floor(x / pitch);
    const outside =
      e.clientY < rect.top - 35 ||
      e.clientY > rect.bottom + 35 ||
      e.clientX < rect.left - 35 ||
      e.clientX > rect.right + 35;
    d.index = outside ? null : Math.max(0, Math.min(tabs.length - 1, nearest));
    const offset = Math.max(0, Math.min((tabs.length - 1) * pitch, x - pitch / 2));
    const rise = Math.max(-6, Math.min(6, (e.clientY - d.y) * 0.15));
    d.offset = offset;
    setScrub(outside ? null : { index: d.index, offset, rise });
  }
  function up(e) {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    move(e);
    cancel();
    if (!d.moved) {
      lift(true);
      clearTimeout(landing.current);
      landing.current = setTimeout(() => lift(false), Math.max(0, 300 - (e.timeStamp - d.start)));
      return;
    }
    const curve = releaseCurve('lens', (d.index ?? selected) * pitch - d.offset, d.velocity);
    if (curve) lens.current.style.setProperty('--ap-release', curve);
    // Pointer capture produces a click on the original button after a drag.
    // Ignore just that click. Keyboard and assistive activation still work.
    const swallow = (event) => {
      if (event.detail) event.stopPropagation();
    };
    const el = track.current;
    el.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => el.removeEventListener('click', swallow, true), 0);
    if (d.index != null) choose(d.index);
  }
  return (
    <div ref={host} className="pg-tab-host">
      {bar ? (
        <div
          className="pg-tabs"
          ref={track}
          role="tablist"
          aria-label="Map sections"
          data-appearance={dark ? 'dark' : 'light'}
          data-control="UITabBar"
          data-held={held}
          data-dragging={!!drag.current?.moved}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={cancel}
          onLostPointerCapture={cancel}
          style={{
            width: plateWidth,
            height: Math.max(64, bar.height),
            '--accent': selectedColor,
            '--pg-rim': rim + 'px',
            '--slot': pitch + 2 * (inset - rim) + 'px',
            '--offset': offset + 'px',
            '--rise': (scrub?.rise || 0) + 'px',
          }}
        >
          <span className="pg-platter" data-ios-material="bar" data-ios-surface={tabs[selected]?.id==='explore'?'map':'bar'} data-testid="glass-tabs" aria-hidden="true" />
          <span ref={lens} className="pg-selector" data-ios-material="lens" data-held={held} aria-hidden="true" />
          {tabs.map((t, i) => (
            <button
              type="button"
              key={t.id}
              role="tab"
              aria-label={bar.items[i].label}
              title={bar.items[i].label}
              id={bar.items[i].identifier}
              aria-selected={selected === i}
              tabIndex={selected === i ? 0 : -1}
              data-testid={(selected === i ? 'current-' : 'tab-') + t.id}
              data-active={active === i}
              style={{ left: inset + i * pitch, width: pitch }}
              onKeyDown={(event) => key(event, i)}
              onClick={() => choose(i)}
            >
              {look?.chosen(t.ios) ? (
                <PackGlyph name={t.ios} active={active === i} size={29} />
              ) : glyphSource(t.ios) ? (
                <Glyph name={t.ios} active={active === i} />
              ) : (
                <SymbolView name={t.ios} size={25} />
              )}
            </button>
          ))}
        </div>
      ) : width ? (
        <Fallback tabs={tabs} selectedTab={selectedTab} onSelectionChange={onSelectionChange} />
      ) : null}
    </div>
  );
}
