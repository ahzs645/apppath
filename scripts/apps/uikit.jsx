// A hosted UIKitWeb tree per primitive. RN Web still supplies flex layout,
// scrolling, accessible names and the browser's keyboard/pointer handling.
import React, { forwardRef, useLayoutEffect, useRef, useState } from 'react';
import * as Web from 'react-native-web';
import { labelContext, labelStyle } from './controls/typography.js';
import { platformColor } from './controls/native/colors.js';
import { SheetScale } from './controls/sheet.jsx';
export * from 'react-native-web';
// The thinnest line of a phone is one of its pixels. React Native Web says 1.
export const StyleSheet = Object.assign(Object.create(Web.StyleSheet), {
  hairlineWidth: devicePixelRatio >= 2 ? 0.5 : 1,
});

const kit = window.appPathUIKit;
let nextID = 0;
const actions = new Map();
kit.activate = (id) => actions.get(id)?.();

function colorChannels(css) {
  if (!/^rgba?\(/.test(css)) return;
  const [r, g, b, alpha = 1] = css.match(/[\d.]+/g).map(Number);
  return { red: r / 255, green: g / 255, blue: b / 255, alpha };
}

// Each painted canvas is a layer that the browser composes again for every frame that
// moves. So only what is on the screen or near it has one. The rest is the browser's
// own text, which is also what is there before anything is painted.
const near = 300;
const seen = new WeakMap();
const watcher =
  window.IntersectionObserver &&
  new IntersectionObserver(
    (entries) => {
      // The last entry of each says where it is now.
      for (const [box, shown] of new Map(entries.map((one) => [one.target, one.isIntersecting])))
        seen.get(box)?.(shown);
    },
    { root: document, rootMargin: near + 'px', scrollMargin: near + 'px' },
  );
function isNear(box) {
  const { left, top, right, bottom } = box.getBoundingClientRect();
  return right > -near && bottom > -near && left < innerWidth + near && top < innerHeight + near;
}
// Many labels change together. All are measured first and then all are painted, so that
// the browser lays the page out once and not once for each of them.
const waiting = new Set();
function soon(paint) {
  if (!waiting.size)
    queueMicrotask(() => {
      const all = [...waiting];
      waiting.clear();
      for (const put of all.map((measure) => measure())) put?.();
    });
  waiting.add(paint);
}

function Surface({ kind, text, fill, id, disabled, title, paintOnDemand, wrap, fit }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const box = canvas.parentElement;
    const label = kind === 'UILabel';
    // UIKitWeb makes a line smaller to fit. iOS cuts it, which the browser does
    // too, and only makes it smaller for a text that asks.
    function cut(words, width) {
      if (words.style.fontSize) words.style.fontSize = '';
      const natural = words.offsetWidth;
      if (natural <= Math.ceil(width)) return false;
      // The space between letters stays as it is, so once is not always enough.
      for (let size = 1, turn = 0; fit != null && size > fit && turn < 4 && words.offsetWidth >= width; turn++) {
        size = Math.max(fit, (size * (width - 1)) / words.offsetWidth);
        words.style.fontSize = size + 'em';
      }
      return true;
    }
    // What is away is measured again when it comes back.
    let stale = true;
    function show(now) {
      if (now === canvas.near) return;
      canvas.near = now;
      canvas.style.display = now ? '' : 'none';
      const painted = canvas.dataset.uikit;
      if (painted && label) canvas.previousElementSibling.style.opacity = now ? '0' : '';
      else if (painted && fill) box.toggleAttribute('data-uikit-fill', now);
      if (now && stale) soon(measure);
    }
    // Reads the page and gives what to write to it, if there is something new.
    function measure() {
      canvas.near ??= !watcher || isNear(box);
      stale = !canvas.near;
      if (stale) return () => (canvas.style.display = 'none');
      const css = getComputedStyle(box);
      // A view fills the space under its border too, which a canvas inside the
      // border cannot reach. The browser draws both as iOS does.
      const bordered = !label && fill && parseFloat(css.borderTopWidth) && parseFloat(css.borderLeftWidth);
      function clear() {
        canvas.width = canvas.height = 0;
        delete canvas.dataset.uikit;
        box.removeAttribute('data-uikit-fill');
      }
      if (bordered && kind !== 'UIButton') {
        delete canvas.lastPaint;
        return clear;
      }
      const ink = colorChannels(label ? css.color : getComputedStyle(canvas).color);
      const left = label ? parseFloat(css.paddingLeft) : 0;
      const top = label ? parseFloat(css.paddingTop) : 0;
      // UIKitWeb measures at a 2× scale. clientWidth rounds fractional
      // advances to integers, silently triggering adjustsFontSizeToFitWidth.
      const extent = (dimension, client, start, end) => {
        if (!label) return client;
        const outer = parseFloat(css[dimension]);
        const inset = parseFloat(css['padding' + start]) + parseFloat(css['padding' + end]);
        const borders = parseFloat(css['border' + start + 'Width']) + parseFloat(css['border' + end + 'Width']);
        const inner = !isFinite(outer) ? client - inset :
          css.boxSizing === 'border-box' ? outer - inset - borders : outer;
        return Math.ceil(inner * 2) / 2;
      };
      const width = extent('width', box.clientWidth, 'Left', 'Right');
      const height = extent('height', box.clientHeight, 'Top', 'Bottom');
      if (!ink || width <= 0 || height <= 0 || width * height > 1000000) return;
      if (label && css.whiteSpace === 'nowrap' && cut(canvas.previousElementSibling, width)) {
        delete canvas.lastPaint;
        return () => {
          clear();
          canvas.previousElementSibling.style.opacity = '';
        };
      }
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
        // The painter only knows left, centre and right.
        align: css.textAlign === 'start' && css.direction === 'rtl' ? 'right' : css.textAlign,
        fontSize,
        weight: Number(css.fontWeight),
        ...(label && {
          letterSpacing: css.letterSpacing,
          fontFamily: css.fontFamily,
          fontStyle: css.fontStyle,
          fontVariantNumeric: css.fontVariantNumeric,
          lineHeight: css.lineHeight,
        }),
        lines: height < fontSize * 1.9 || css.whiteSpace === 'nowrap' ? 1 : 0,
      };
      const key = JSON.stringify(spec);
      if (canvas.lastPaint === key) return;
      canvas.lastPaint = key;
      return () => {
        // UIKitWeb moves a word down to keep the last line from being short, and
        // has its own line height. The browser breaks such text more like SwiftUI.
        if (label && !spec.lines) {
          clear();
          box.style.textWrap = wrap;
          canvas.previousElementSibling.style.opacity = '';
          return;
        }
        canvas.width = Math.ceil(width * scale);
        canvas.height = Math.ceil(height * scale);
        Object.assign(canvas.style, {
          width: width + 'px',
          height: height + 'px',
          left: left + 'px',
          top: top + 'px',
        });
        const painted = kit.paint(spec, label ? labelContext(canvas, css) : canvas.getContext('2d'));
        // Painting is also what gives UIKit the button to press.
        if (bordered) clear();
        else if (painted) {
          canvas.dataset.uikit = kind;
          if (label) canvas.previousElementSibling.style.opacity = '0';
          else if (fill) box.setAttribute('data-uikit-fill', '');
        } else {
          delete canvas.dataset.uikit;
          if (label) canvas.previousElementSibling.style.opacity = '';
          else box.removeAttribute('data-uikit-fill');
        }
      };
    }
    const observer = new ResizeObserver(() => soon(measure));
    observer.observe(box);
    const styles = new MutationObserver(() => soon(measure));
    styles.observe(box, { attributes: true, attributeFilter: ['class', 'style'] });
    if (watcher) {
      seen.set(box, show);
      watcher.observe(box);
    }
    if (paintOnDemand)
      paintOnDemand.current = () => {
        show(true);
        measure()?.();
      };
    soon(measure);
    return () => {
      if (paintOnDemand) paintOnDemand.current = null;
      waiting.delete(measure);
      if (watcher && seen.get(box) === show) {
        seen.delete(box);
        watcher.unobserve(box);
      }
      observer.disconnect();
      styles.disconnect();
      delete canvas.lastPaint;
      if (fill) box.removeAttribute('data-uikit-fill');
    };
  }, [text, fill, id, disabled, title, kind, paintOnDemand, wrap, fit]);
  return (
    <canvas
      aria-hidden="true"
      ref={ref}
      // Canvas text would otherwise start from the other side in a right to left page.
      style={{ position: 'absolute', pointerEvents: 'none', direction: 'ltr', color: fill || 'transparent' }}
    />
  );
}

// Rich, nested text remains with the browser. Keep the original plain text
// available to assistive technology and use it to measure the flex item.
// A Text inside another takes the outer one's limit on the reader's text size.
const Outer = React.createContext(null);
const phone = window.AppPathDevice?.settings;
const none = () => () => {};
export function useTextScale({ allowFontScaling: allow, maxFontSizeMultiplier: most } = {}) {
  const outer = React.useContext(Outer);
  const chosen = React.useSyncExternalStore(phone?.subscribe ?? none, phone?.fontScale ?? (() => 1));
  if ((allow ?? outer?.allow) === false) return 1;
  const limit = most ?? outer?.most;
  return limit >= 1 ? Math.min(chosen, limit) : chosen;
}
export function scaleText(style, factor, nested) {
  if (factor === 1) return style;
  const { fontSize = nested ? undefined : 14, lineHeight } = Web.StyleSheet.flatten(style) || {};
  return [
    style,
    typeof fontSize === 'number' && { fontSize: fontSize * factor },
    typeof lineHeight === 'number' && { lineHeight: lineHeight * factor },
  ];
}
const createText = (wrap) => forwardRef(({ children, allowFontScaling, maxFontSizeMultiplier, adjustsFontSizeToFit, minimumFontScale, ...props }, ref) => {
  const scale = React.useContext(SheetScale);
  const outer = React.useContext(Outer);
  const factor = useTextScale({ allowFontScaling, maxFontSizeMultiplier });
  const limits = React.useMemo(
    () => ({ allow: allowFontScaling ?? outer?.allow, most: maxFontSizeMultiplier ?? outer?.most }),
    [allowFontScaling, maxFontSizeMultiplier, outer],
  );
  const parts = React.Children.toArray(children);
  const plain = parts.length && parts.every((p) => typeof p === 'string' || typeof p === 'number');
  // A text with no words is still one line high on iOS.
  const empty = !outer && parts.every((p) => p === '');
  return (
    <Web.Text {...props} ref={ref} {...(empty && { dataSet: { ...props.dataSet, apEmpty: 'true' } })}
      style={labelStyle(scaleText(props.style, factor, !!outer), Web.StyleSheet.flatten, scale)}>
      {plain ? (
        <>
          <span>{children}</span>
          <Surface kind="UILabel" text={parts.join('')} wrap={wrap}
            fit={adjustsFontSizeToFit ? minimumFontScale ?? 0 : undefined} />
        </>
      ) : (
        <Outer.Provider value={limits}>{children}</Outer.Provider>
      )}
    </Web.Text>
  );
});
export const Text = createText('pretty');
// React Native's own text fills each line, also when one word is left over.
export const NativeText = createText('wrap');

export const TextInput = forwardRef(({ allowFontScaling, maxFontSizeMultiplier, ...props }, ref) => {
  const factor = useTextScale({ allowFontScaling, maxFontSizeMultiplier });
  const dark = Web.useColorScheme() === 'dark';
  // iOS takes text between the tags. An input of the browser cannot.
  const { children, ...rest } = props;
  if (children != null) rest[props.onChangeText ? 'value' : 'defaultValue'] ??= textOf(children);
  return (
    <Web.TextInput placeholderTextColor={platformColor(dark, 'placeholderText')} {...rest} ref={ref}
      style={[{ color: 'black', outlineStyle: 'none' }, props.multiline && inset(props.style), scaleText(props.style, factor)]} />
  );
});
// iOS moves several lines down a little, unless the style has its own space.
const inset = (style) => {
  const { padding, paddingVertical, paddingTop } = Web.StyleSheet.flatten(style) || {};
  return padding == null && paddingVertical == null && paddingTop == null && { paddingTop: 5 };
};
const textOf = (node) =>
  React.Children.toArray(node)
    .map((part) => (typeof part === 'object' ? textOf(part.props?.children) : part))
    .join('');

// React Native groups these properties. RN Web consumes individual ARIA
// attributes. Keep an explicit web override, including a false value.
function withAccessibilityState(props) {
  if (!props.accessibilityState) return props;
  const {accessibilityState: state, ...result} = props;
  for (const key of ['checked', 'busy', 'expanded', 'selected', 'disabled']) {
    if (state[key] == null) continue;
    const attr = key === 'selected' && props.accessibilityRole === 'button' ? 'pressed' : key;
    result['aria-'+attr] ??= state[key];
  }
  return result;
}

// `paddingTop` wins over `padding` in React Native, whichever comes first. The
// browser takes the last one.
const wide = Object.fromEntries(
  ['padding', 'margin'].flatMap((name) => [
    [name, 0],
    ...['Vertical', 'Horizontal'].map((side) => [name + side, 1]),
    ...['Top', 'Bottom', 'Left', 'Right', 'Start', 'End'].map((side) => [name + side, 2]),
  ]),
);
function narrowLast(style) {
  let most = 0;
  for (const key in style) {
    const rank = wide[key];
    if (rank < most)
      return Object.fromEntries(Object.entries(style).sort(([a], [b]) => (wide[a] ?? 0) - (wide[b] ?? 0)));
    if (rank > most) most = rank;
  }
  return style;
}

// iOS only draws these two of React Native's filters.
const filterOf = (list) =>
  list
    .flatMap((part) => Object.entries(part))
    .filter(([name]) => name === 'brightness' || name === 'opacity')
    .map(([name, value]) => `${name}(${value})`)
    .join(' ') || 'none';

export const View = forwardRef(({ children, ...props }, ref) => {
  props = withAccessibilityState(props);
  // React Native exposes adjustable controls through increment/decrement
  // accessibility actions. RN Web maps the role but expects scalar ARIA
  // values, and doesn't forward arrow keys as those native callbacks.
  if (props.accessibilityRole === 'adjustable' && props.onAccessibilityAction) {
    const {accessibilityValue:value,accessibilityActions:actions,onAccessibilityAction,onKeyDown}=props;
    props={
      ...props,
      tabIndex:props.tabIndex ?? 0,
      'aria-valuemin':value?.min,
      'aria-valuemax':value?.max,
      'aria-valuenow':value?.now,
      'aria-valuetext':value?.text,
      style:[props.style,{touchAction:'none'}],
      onKeyDown(event){
        onKeyDown?.(event);
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
        const actionName={ArrowLeft:'decrement',ArrowDown:'decrement',ArrowUp:'increment',ArrowRight:'increment'}[event.key];
        if (!actionName || !actions?.some(action=>action.name===actionName))return;
        event.preventDefault();
        onAccessibilityAction({nativeEvent:{actionName}});
      }
    };
  }
  let flat = Web.StyleSheet.flatten(props.style);
  const ordered = narrowLast(flat);
  if (ordered !== flat) props = { ...props, style: (flat = ordered) };
  if (Array.isArray(flat?.filter)) props = { ...props, style: (flat = { ...flat, filter: filterOf(flat.filter) }) };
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
  props = withAccessibilityState(props);
  const [id] = useState(() => ++nextID);
  const paintOnDemand = useRef(null);
  useLayoutEffect(() => () => kit.release(id), [id]);
  function trigger(event) {
    // UIKit's UIAction calls activate synchronously. Do not retain events
    // or React state inside the long-lived Wasm instance.
    actions.set(id, () => onPress(event));
    try {
      // A child of a closed <dialog> has no size when its layout effect
      // runs. showModal() can make it actionable before the first resize
      // callback registers its UIButton. Retry only a rejected activation.
      if (!props.disabled && kit.press(id) === false) {
        paintOnDemand.current?.();
        kit.press(id);
      }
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
              paintOnDemand={paintOnDemand}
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
