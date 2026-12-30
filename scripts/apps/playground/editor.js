import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { basicSetup, EditorView } from 'codemirror';
import { keymap } from '@codemirror/view';
import { indentWithTab } from '@codemirror/commands';
import { javascript } from '@codemirror/lang-javascript';
import { compile } from './compile.js';
import { samples } from './samples.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(key) {
    try {
      return localStorage.getItem('apppath-playground-' + key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem('apppath-playground-' + key, value);
    } catch {
      // Without storage the code lasts until the page closes.
    }
  },
};
let frame,
  font,
  started = false,
  sent = 0,
  timer;
let renderer = store.get('renderer') === 'skia' ? 'skia' : 'page';

function report(message, error = false) {
  $('status').textContent = message;
  $('status').toggleAttribute('data-error', error);
}
const post = (message) => frame.contentWindow.postMessage(message, '*');

function run() {
  if (!started) return;
  try {
    post({ type: 'run', id: ++sent, code: compile(view.state.doc.toString()) });
  } catch (error) {
    // The last version that compiled keeps running.
    report(error.message.replace(/^Error transforming App\.tsx: /, ''), true);
  }
}
function restart() {
  started = false;
  report('Starting…');
  frame?.remove();
  frame = document.createElement('iframe');
  frame.title = 'App preview';
  // No allow-same-origin: edited code must not reach this site's data.
  frame.sandbox = 'allow-scripts';
  frame.src = 'preview.html' + (renderer === 'skia' ? '?ap-renderer=skia' : '');
  $('phone').append(frame);
}
addEventListener('message', async ({ source, data }) => {
  if (source !== frame?.contentWindow) return;
  if (data.type === 'ready') {
    font ??= fetch('../mobile/Inter.woff2').then(
      (response) => (response.ok ? response.arrayBuffer() : null),
      () => null,
    );
    post({ type: 'start', font: await font });
  } else if (data.type === 'started') {
    started = true;
    run();
  } else if (data.type === 'ran') {
    if (data.id === sent) report('Up to date');
  } else if (data.type === 'error') report(String(data.message), true);
});

// The colours of the code, in light and dark.
const words = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword, tags.modifier], color: 'light-dark(#9b2393, #ff7ab2)' },
  { tag: [tags.string, tags.special(tags.string)], color: 'light-dark(#c41a16, #ff8170)' },
  { tag: [tags.number, tags.bool, tags.null], color: 'light-dark(#1c00cf, #d9c97c)' },
  { tag: [tags.comment], color: 'light-dark(#5d6c79, #8fa0ae)' },
  { tag: [tags.tagName, tags.typeName, tags.className], color: 'light-dark(#0b4f79, #6bdfff)' },
  { tag: [tags.attributeName, tags.propertyName], color: 'light-dark(#326d74, #78c2b3)' },
]);
const view = new EditorView({
  doc: store.get('code') || samples.counter.code,
  parent: $('editor'),
  extensions: [
    basicSetup,
    syntaxHighlighting(words),
    javascript({ jsx: true, typescript: true }),
    keymap.of([indentWithTab]),
    EditorView.contentAttributes.of({ 'aria-label': 'App.tsx' }),
    EditorView.updateListener.of((update) => {
      if (!update.docChanged) return;
      store.set('code', update.state.doc.toString());
      clearTimeout(timer);
      timer = setTimeout(run, 250);
    }),
  ],
});
$('sample').append(
  new Option('Your code', ''),
  ...Object.entries(samples).map(([id, { title }]) => new Option(title, id)),
);
$('sample').onchange = ({ target }) => {
  const sample = samples[target.value];
  target.value = '';
  // Undo brings back the previous code.
  if (sample) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: sample.code } });
};
$('restart').onclick = restart;
function showRenderer() {
  for (const button of $('renderer').children)
    button.setAttribute('aria-pressed', String(button.dataset.renderer === renderer));
}
$('renderer').onclick = ({ target }) => {
  const next = target.closest('button')?.dataset.renderer;
  if (!next || next === renderer) return;
  renderer = next;
  store.set('renderer', next);
  showRenderer();
  restart();
};
new ResizeObserver(([{ contentRect: box }]) => {
  $('phone').style.setProperty(
    '--scale',
    String(Math.max(0.3, Math.min(1, (box.width - 12) / 402, (box.height - 12) / 874))),
  );
}).observe($('stage'));
showRenderer();
restart();
