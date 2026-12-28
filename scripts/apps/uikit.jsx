// A hosted UIKitWeb tree per primitive. RN Web still supplies flex layout,
// scrolling, accessible names and the browser's keyboard/pointer handling.
import React, { forwardRef, useLayoutEffect, useRef, useState } from 'react';
import * as Web from 'react-native-web';
export * from 'react-native-web';

const kit = window.appPathUIKit;
let nextID = 0;
const actions = new Map();
kit.activate = (id) => actions.get(id)?.();

function colorChannels(css) {
  if (!/^rgba?\(/.test(css)) return;
  const [r, g, b, alpha = 1] = css.match(/[\d.]+/g).map(Number);
  return { red: r / 255, green: g / 255, blue: b / 255, alpha };
}

function Surface({ kind, text, fill, id, disabled, title }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const box = canvas.parentElement;
    const label = kind === 'UILabel';
    function paint() {
      const css = getComputedStyle(box);
      const ink = colorChannels(label ? css.color : getComputedStyle(canvas).color);
      const left = label ? parseFloat(css.paddingLeft) : 0;
      const top = label ? parseFloat(css.paddingTop) : 0;
      const width = box.clientWidth - left - (label ? parseFloat(css.paddingRight) : 0);
      const height = box.clientHeight - top - (label ? parseFloat(css.paddingBottom) : 0);
      if (!ink || width <= 0 || height <= 0 || width * height > 1000000) return;
      const scale = Math.min(3, Math.max(2, devicePixelRatio));
      const fontSize = parseFloat(css.fontSize);
      const spec = {
        id,
        kind,
        width,
        height,
        scale,
        disabled,
        title,
        ...ink,
        radius: parseFloat(css.borderTopLeftRadius) || 0,
        text: css.textTransform === 'uppercase' ? text?.toUpperCase() : text,
        align: css.textAlign,
        fontSize,
        weight: Number(css.fontWeight),
        lines: height < fontSize * 1.9 || css.whiteSpace === 'nowrap' ? 1 : 0,
      };
      const key = JSON.stringify(spec);
      if (canvas.lastPaint === key) return;
      canvas.lastPaint = key;
      canvas.width = Math.ceil(width * scale);
      canvas.height = Math.ceil(height * scale);
      Object.assign(canvas.style, {
        width: width + 'px',
        height: height + 'px',
        left: left + 'px',
        top: top + 'px',
      });
      if (kit.paint(spec, canvas.getContext('2d'))) {
        canvas.dataset.uikit = kind;
        if (label) canvas.previousElementSibling.style.opacity = '0';
        else if (fill) box.setAttribute('data-uikit-fill', '');
      } else {
        delete canvas.dataset.uikit;
        if (label) canvas.previousElementSibling.style.opacity = '';
        else box.removeAttribute('data-uikit-fill');
      }
    }
    const observer = new ResizeObserver(paint);
    observer.observe(box);
    const styles = new MutationObserver(paint);
    styles.observe(box, { attributes: true, attributeFilter: ['class', 'style'] });
    paint();
    return () => {
      observer.disconnect();
      styles.disconnect();
      delete canvas.lastPaint;
      if (fill) box.removeAttribute('data-uikit-fill');
    };
  }, [text, fill, id, disabled, title, kind]);
  return (
    <canvas
      aria-hidden="true"
      ref={ref}
      style={{ position: 'absolute', pointerEvents: 'none', color: fill || 'transparent' }}
    />
  );
}

// Rich, nested text remains with the browser. Keep the original plain text
// available to assistive technology and use it to measure the flex item.
export const Text = forwardRef(({ children, ...props }, ref) => {
  const parts = React.Children.toArray(children);
  const plain = parts.length && parts.every((p) => typeof p === 'string' || typeof p === 'number');
  return (
    <Web.Text {...props} ref={ref}>
      {plain ? (
        <>
          <span>{children}</span>
          <Surface kind="UILabel" text={parts.join('')} />
        </>
      ) : (
        children
      )}
    </Web.Text>
  );
});

export const View = forwardRef(({ children, ...props }, ref) => {
  const flat = Web.StyleSheet.flatten(props.style);
  const color = flat?.backgroundColor;
  const paint =
    typeof color === 'string' &&
    color !== 'transparent' &&
    !props.testID?.startsWith('glass') &&
    !flat.backgroundImage;
  return (
    <Web.View {...props} ref={ref}>
      {paint && <Surface kind="UIView" fill={color} />}
      {children}
    </Web.View>
  );
});

export const Pressable = forwardRef(({ children, onPress, style, ...props }, ref) => {
  const [id] = useState(() => ++nextID);
  useLayoutEffect(() => () => kit.release(id), [id]);
  function trigger(event) {
    // UIKit's UIAction calls activate synchronously. Do not retain events
    // or React state inside the long-lived Wasm instance.
    actions.set(id, () => onPress(event));
    try {
      kit.press(id);
    } finally {
      actions.delete(id);
    }
  }
  return (
    <Web.Pressable {...props} style={style} ref={ref} onPress={onPress ? trigger : undefined}>
      {(state) => {
        const flat = Web.StyleSheet.flatten(typeof style === 'function' ? style(state) : style);
        return (
          <>
            <Surface
              kind="UIButton"
              id={id}
              disabled={!!props.disabled}
              title={props.accessibilityLabel}
              fill={flat?.backgroundColor}
            />
            {typeof children === 'function' ? children(state) : children}
          </>
        );
      }}
    </Web.Pressable>
  );
});
