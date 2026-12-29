import React, { useLayoutEffect, useRef } from 'react';
import { SymbolView } from '../icons.jsx';
import { bindRideControl } from './ride-controls.js';

// Keep the normal material spring and primary-touch glow. The same press
// scale also applies to a second thumb while the first steers the ride.
const thumbStyle = `
  @media (prefers-reduced-motion: no-preference) {
    button[data-ride-thumb]:is([data-ios-pressed='true'], [data-ride-held], :active) {
      scale: 1.23;
      transition-duration: 115ms;
    }
  }
`;

// The upstream RideButton passes the identifier, action, symbol and tint
// through Expo. RideScreen still owns placement and all simulator commands.
export function RideControl({
  style,
  identifier,
  spokenLabel,
  symbol,
  caption,
  prominent,
  accent,
  hold,
  meter,
  onPhase,
}) {
  const button = useRef<HTMLButtonElement>(null);
  const latest = useRef(onPhase);
  useLayoutEffect(() => {
    latest.current = onPhase;
  });
  useLayoutEffect(
    () => bindRideControl(button.current, hold, (phase) => latest.current({ nativeEvent: { phase } })),
    [hold, identifier],
  );
  const progress = meter >= 0 ? Math.min(100, Math.trunc(meter)) + '%' : undefined;
  const thumb = !!caption && !!symbol;
  const dark = document.documentElement.dataset.appearance === 'dark';
  const color = prominent || dark ? '#fff' : '#000';
  return (
    <button
      ref={button}
      type="button"
      data-testid={identifier}
      data-ride-thumb={thumb || undefined}
      aria-label={spokenLabel}
      aria-description={progress}
      data-ios-material="regular"
      data-ios-tinted={prominent || undefined}
      data-ios-interactive="true"
      style={{
        ...style,
        boxSizing: 'border-box',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        appearance: 'none',
        border: 0,
        borderRadius: 999,
        padding: 3,
        color,
        backgroundColor: prominent ? accent : undefined,
        font: '400 14px/17px var(--app-font, system-ui, sans-serif)',
        cursor: 'pointer',
        touchAction: 'none',
        userSelect: 'none',
        WebkitTouchCallout: 'none',
      }}
    >
      {thumb && (
        <style href="pgmaps-ride-thumb" precedence="ride">
          {thumbStyle}
        </style>
      )}
      {!!symbol && <SymbolView name={symbol} variant="ride" tintColor={color} size={caption ? 22 : 28} />}
      {!!caption && (
        <span
          style={{ maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
        >
          {caption}
        </span>
      )}
      {progress && (
        <span
          aria-hidden="true"
          style={{
            pointerEvents: 'none',
            position: 'absolute',
            bottom: 10,
            width: '45%',
            height: 4,
            backgroundColor: 'rgb(120 120 128 / 24%)',
            borderRadius: 4,
          }}
        >
          <span
            style={{
              display: 'block',
              height: '100%',
              width: progress,
              backgroundColor: prominent ? '#fff' : accent,
              borderRadius: 4,
            }}
          />
        </span>
      )}
    </button>
  );
}
