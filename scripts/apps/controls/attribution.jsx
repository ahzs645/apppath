import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { beginEntrance, leave } from './motion.js';

const published = new Map();

// Keep the app's credits outside the phone in the gallery, even for projects
// with two comparison maps. Remove a map's sources when that map goes away.
function publish(owner) {
  const items = [];
  const seen = new Set();
  for (const { nodes, text } of published.values()) {
    if (!text || seen.has(text)) continue;
    seen.add(text);
    if (items.length) items.push({ text: ' | ' });
    items.push(...nodes);
  }
  if (owner.showCredits(items)) {
    document.documentElement.dataset.externalCredits = 'true';
    return true;
  }
  delete document.documentElement.dataset.externalCredits;
  return false;
}

export function trackCredits(container, showControl = true) {
  const control = container.querySelector('.maplibregl-ctrl-attrib');
  if (!control) return;
  const owner = window.frameElement;
  // An explicitly disabled native ornament still supplies changing metadata
  // to the app's info button. Don't put the GL JS pill on top of that button.
  control.hidden = !showControl;
  if (typeof owner?.showCredits === 'function') {
    const update = () => {
      published.set(control, readCredits(container));
      control.hidden = publish(owner) || !showControl;
    };
    const observer = watchCredits(container, update);
    update();
    return () => {
      observer?.disconnect();
      published.delete(control);
      publish(owner);
    };
  }
  if (!showControl) return;
  return positionControl(control);
}

function watchCredits(container, callback) {
  const control = container?.querySelector('.maplibregl-ctrl-attrib');
  if (!control) return;
  const observer = new MutationObserver(callback);
  observer.observe(control, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['href', 'class'],
  });
  return observer;
}

// GL JS has already parsed the current TileJSON and style sources. Use only
// plain text and safe links, including labels nested inside formatting tags.
// Preserve unlinked source runs, as MLNAttributionInfo does on iOS.
export function readCredits(container) {
  const row = container?.querySelector('.maplibregl-ctrl-attrib-inner');
  const nodes = [];
  function collect(node, href) {
    if (node.nodeType === 3) {
      if (!node.data) return;
      const previous = nodes.at(-1);
      if (previous && previous.href === href) previous.text += node.data;
      else nodes.push(href ? { text: node.data, href } : { text: node.data });
      return;
    }
    if (node.nodeType !== 1 || ['SCRIPT', 'STYLE', 'TEMPLATE'].includes(node.tagName)) return;
    if (node.tagName === 'A') {
      try {
        const url = new URL(node.getAttribute('href'));
        if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) href = url.href;
      } catch {
        /* An invalid URL is still part of the visible credit. */
      }
    }
    for (const child of node.childNodes) collect(child, href);
  }
  // GL JS leaves the last HTML intact when all attributed sources go away.
  if (row && !row.closest('.maplibregl-attrib-empty')) collect(row);
  const text = nodes
    .map((item) => item.text)
    .join('')
    .trim();
  const actions = [];
  const seen = new Set();
  for (const item of nodes) {
    const title = item.text
      .trim()
      .replace(/^[\s|·,;:–.]+|[\s|·,;:–.]+$/g, '')
      .replace(/\s+/g, ' ');
    if (!title) continue;
    const key = item.href || title;
    if (seen.has(key)) continue;
    seen.add(key);
    actions.push({ ...item, key, text: title.replace(/(^|\s)\p{Ll}/gu, (part) => part.toLocaleUpperCase()) });
  }
  return { text, nodes, actions };
}

// The list stands beside the button that opened it and points at it, as on iOS
// 27.2. A press anywhere else closes it.
const POINTER = 13;
function placeBeside(dialog) {
  const page = getComputedStyle(document.documentElement);
  const edge = (name, least) => Math.max(least, parseFloat(page.getPropertyValue(name)) || 0);
  const top = edge('--ap-top', 12);
  const end = innerHeight - edge('--ap-bottom', 12);
  // Three maps can be mounted. The one on show has the only button with a size.
  const button = [...document.querySelectorAll('[aria-label="Map information"]')]
    .filter((node) => !node.closest('[aria-hidden="true"]') && node.getClientRects().length)
    .at(-1);
  dialog.style.maxHeight = end - top + 'px';
  const { offsetWidth: width, offsetHeight: height } = dialog;
  const area = (button?.querySelector('[data-testid="glass"]') ?? button)?.getBoundingClientRect();
  dialog.toggleAttribute('data-pointer', !!area);
  if (!area) {
    Object.assign(dialog.style, { left: (innerWidth - width) / 2 + 'px', top: (top + end - height) / 2 + 'px' });
    return;
  }
  // The tip reaches the symbol, not the edge of its round glass.
  const middle = area.top + area.height / 2;
  const left = Math.max(12, area.right - 38 - POINTER - width);
  const y = Math.max(top, Math.min(end - height, middle - height / 2));
  const tip = Math.max(34 + 14, Math.min(height - 34 - 14, middle - y));
  Object.assign(dialog.style, { left: left + 'px', top: y + 'px', transformOrigin: `100% ${tip}px` });
  dialog.style.setProperty('--credit-tip', tip + 'px');
}

export function MapInformation({ container, onClose }) {
  const ref = useRef(null);
  const [info, setInfo] = useState(() => readCredits(container));
  useLayoutEffect(() => {
    const dialog = ref.current;
    const update = () => setInfo(readCredits(container));
    const observer = watchCredits(container, update);
    update();
    const finishEntry = beginEntrance(dialog, 'pg-credit-in');
    dialog.showModal();
    const place = () => placeBeside(dialog);
    const resized = new ResizeObserver(place);
    resized.observe(dialog);
    window.addEventListener('resize', place);
    place();
    return () => {
      finishEntry?.();
      observer?.disconnect();
      resized.disconnect();
      window.removeEventListener('resize', place);
      leave(dialog);
      dialog.close();
    };
  }, [container]);
  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby="pg-map-credits-title"
      className="pg-credits"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div data-ios-material="sheet">
        <h2 id="pg-map-credits-title">MapLibre Native iOS</h2>
        {!info.actions.length && <p role="status">Waiting for map credits…</p>}
        {info.actions.map(({ key, href, text }) =>
          href ? (
            <a key={key} href={href} target="_blank" rel="noopener noreferrer" onClick={onClose}>
              {text}
            </a>
          ) : (
            <button key={key} type="button" onClick={onClose}>
              {text}
            </button>
          ),
        )}
      </div>
    </dialog>,
    document.body,
  );
}

// PGMaps draws its own location, route and imagery banners. Keep attribution
// visible under the banners, including after a route or a map style changes.
// Do not introduce a layout pass on every map frame.
const material =
  '[data-testid="glass"],[data-testid="glass-clear"],[data-testid="story-mode"],[data-testid="map-notice"]';
const credits = new Set();
let frame, resize, changes;
function schedule() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = undefined;
    const blocks = [...document.querySelectorAll(material)]
      .filter((el) => !el.closest('[aria-hidden="true"],[role=dialog]'))
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.height > 0 && r.top < innerHeight * 0.35)
      .sort((a, b) => a.top - b.top);
    for (const control of credits) {
      const box = control.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const base = box.top - (parseFloat(control.style.getPropertyValue('--credit-shift')) || 0);
      let y = base;
      for (const block of blocks) {
        if (
          block.left < box.right &&
          block.right > box.left &&
          block.top < y + box.height + 4 &&
          block.bottom > y - 4 &&
          block.bottom < innerHeight * 0.44
        )
          y = block.bottom + 4;
      }
      const offset = y > base ? Math.ceil(y - base) + 'px' : '';
      if (control.style.getPropertyValue('--credit-shift') !== offset)
        control.style.setProperty('--credit-shift', offset);
    }
  });
}
function positionControl(control) {
  if (!credits.size) {
    resize = new ResizeObserver(schedule);
    for (const element of document.querySelectorAll(material)) resize.observe(element);
    changes = new MutationObserver((records) => {
      let update = false;
      for (const record of records) {
        if (record.target.closest?.('.maplibregl-ctrl-attrib')) {
          update = true;
          continue;
        }
        for (const key of ['addedNodes', 'removedNodes']) {
          for (const node of record[key]) {
            if (node.nodeType !== 1 || node.tagName === 'CANVAS') continue;
            const controls = node.matches(material) ? [node] : node.querySelectorAll(material);
            for (const target of controls) {
              if (key === 'addedNodes') resize.observe(target);
              else resize.unobserve(target);
              update = true;
            }
          }
        }
      }
      if (update) schedule();
    });
    changes.observe(document.getElementById('mobile') || document.body, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    document.addEventListener('transitionend', schedule, true);
  }
  credits.add(control);
  resize.observe(control);
  schedule();
  return () => {
    credits.delete(control);
    resize.unobserve(control);
    if (!credits.size) {
      window.removeEventListener('resize', schedule);
      document.removeEventListener('transitionend', schedule, true);
      cancelAnimationFrame(frame);
      frame = undefined;
      changes.disconnect();
      resize.disconnect();
      changes = resize = undefined;
    }
  };
}
