// The panel beside the phone: device settings, recordings, the code behind the
// screen, and what the app asks of other servers.
import { cleanSteps, createRecorder, packSteps, replay, sayStep, unpackSteps } from './recorder.js';
import { maestroFlow, playwrightTest } from './export-test.js';
import { describePlace, readLines, sourceAt } from './source.js';
import { readAloud } from './accessibility.js';
import { checkScreen, kinds } from './checks.js';
import { deviceOf, devices, locales } from './devices.js';
import { textSizes, usual, writeSettings } from './settings.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

export function createTools({ settings, change, restart, tell, remember }) {
  const panel = $('tools');
  const tabs = [...panel.querySelectorAll('[role=tab]')];
  let frame, row, phoneReady;

  // Panels
  function show(name, focus) {
    for (const tab of tabs) {
      const chosen = tab.dataset.panel === name;
      tab.setAttribute('aria-selected', String(chosen));
      tab.tabIndex = chosen ? 0 : -1;
      $('panel-' + tab.dataset.panel).hidden = !chosen;
      if (chosen && focus) tab.focus();
    }
    if (name !== 'code') pick(false);
    showChecks(name === 'checks');
    remember(name);
  }
  function toggle(open) {
    panel.hidden = !open;
    $('open-tools').setAttribute('aria-expanded', String(open));
    if (!open) {
      pick(false);
      showChecks(false);
      remember('');
    } else show(tabs.find((tab) => tab.ariaSelected === 'true')?.dataset.panel || 'device');
  }
  $('open-tools').onclick = () => toggle(panel.hidden);
  $('close-tools').onclick = () => {
    toggle(false);
    $('open-tools').focus();
  };
  for (const tab of tabs) {
    tab.onclick = () => show(tab.dataset.panel);
    tab.onkeydown = (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.stopPropagation();
      show(tabs.at((tabs.indexOf(tab) + step) % tabs.length).dataset.panel, true);
    };
  }

  // Device
  const size = $('text-size');
  size.max = textSizes.length - 1;
  $('model').append(...Object.entries(devices).map(([id, { name }]) => new Option(name, id)));
  $('locale').append(
    new Option('As in the browser', 'auto'),
    ...Object.entries(locales).map(([id, name]) => new Option(name, id)),
  );
  function drawSettings() {
    for (const group of ['scheme', 'turn'])
      for (const button of $(group).children)
        button.setAttribute('aria-pressed', String(button.value === settings[group]));
    const index = textSizes.findIndex(([id]) => id === settings.text);
    size.value = index;
    size.setAttribute('aria-valuetext', textSizes[index][1]);
    $('text-name').textContent = textSizes[index][1];
    $('motion').checked = settings.motion === 'reduce';
    $('model').value = settings.device;
    $('model-size').textContent = deviceOf(settings.device).size.join(' × ') + ' pt';
    $('locale').value = settings.locale;
    $('locale-note').hidden = settings.locale === 'auto';
    $('clock').checked = settings.clock === 'test';
    $('offline').checked = settings.offline;
    $('usual').disabled = Object.keys(usual).every((key) => settings[key] === usual[key]);
    const query = new URLSearchParams({ view: row?.id || 'explore' });
    writeSettings(query, settings);
    $('compare').href = './lab/variants/?' + query;
  }
  const set = (next) => {
    const changed = Object.fromEntries(
      Object.entries(next).filter(([key, value]) => settings[key] !== value),
    );
    Object.assign(settings, next);
    drawSettings();
    change(changed);
    checkSoon();
  };
  for (const group of ['scheme', 'turn'])
    $(group).onclick = (event) => event.target.value && set({ [group]: event.target.value });
  size.oninput = () => set({ text: textSizes[size.value][0] });
  $('motion').onchange = (event) => set({ motion: event.target.checked ? 'reduce' : 'auto' });
  $('model').onchange = (event) => set({ device: event.target.value });
  $('locale').onchange = (event) => set({ locale: event.target.value });
  $('clock').onchange = (event) => set({ clock: event.target.checked ? 'test' : 'real' });
  $('offline').onchange = (event) => set({ offline: event.target.checked });
  $('usual').onclick = () => set(usual);

  // Checks
  let checking = false,
    checkKind = 'design',
    checkTimer;
  function showChecks(on) {
    checking = on;
    $('marks').hidden = !on;
    if (on) runChecks();
  }
  // The screen moves under the marks, so look again when it rests.
  function checkSoon() {
    if (!checking) return;
    clearTimeout(checkTimer);
    $('marks').replaceChildren();
    checkTimer = setTimeout(runChecks, 700);
  }
  function runChecks() {
    const view = frame?.contentWindow;
    if (!checking || !view?.document.body) return;
    const speech = checkKind === 'speech';
    let list,
      notes = [];
    if (speech) {
      list = readAloud(view).map(({ box, speech: text, issues }) => ({ box, title: text, issues }));
      notes.push(
        'Read from the names and roles in the app. A real iPhone can group or order them another way.',
      );
    } else {
      const found = checkScreen(view, settings);
      notes = found.notes;
      list = found.items.map(({ box, kind, text }) => ({ box, title: kinds[kind], text }));
    }
    const wrong = list.filter(({ issues }) => issues?.length).length;
    $('check-count').textContent = speech
      ? `${list.length} spoken${wrong ? ', ' + wrong + ' to fix' : ''}`
      : list.length
        ? list.length + (list.length === 1 ? ' finding' : ' findings')
        : 'Nothing found on this screen';
    const { innerWidth: w, innerHeight: h } = view;
    const marks = list.map(({ box: [x, y, width, height], issues }, i) => {
      const mark = make('i');
      mark.dataset.n = i + 1;
      if (issues?.length) mark.dataset.problem = '';
      Object.assign(mark.style, {
        left: (100 * x) / w + '%',
        top: (100 * y) / h + '%',
        width: (100 * width) / w + '%',
        height: (100 * height) / h + '%',
      });
      return mark;
    });
    $('marks').dataset.kind = checkKind;
    $('marks').replaceChildren(...marks);
    $('findings').replaceChildren(
      ...list.map(({ title, text, issues = [] }, i) => {
        const button = make('button', {}, make('b', { textContent: title }), text || '');
        button.append(...issues.map((issue) => make('em', { textContent: issue })));
        const choose = (on) => marks[i].toggleAttribute('data-chosen', on);
        button.onpointerenter = button.onfocus = () => choose(true);
        button.onpointerleave = button.onblur = () => choose(false);
        return make('li', {}, button);
      }),
    );
    $('check-notes').replaceChildren(...notes.map((textContent) => make('p', { textContent })));
  }
  $('check-again').onclick = runChecks;
  $('check-kind').onclick = ({ target }) => {
    if (!target.value) return;
    checkKind = target.value;
    for (const button of $('check-kind').children)
      button.setAttribute('aria-pressed', String(button === target));
    runChecks();
  };

  // Record
  let state = 'idle',
    recording = [],
    recordedOn,
    stopReplay;
  const recorder = createRecorder(() => {
    if (state !== 'recording') return;
    recording = recorder.steps();
    drawSteps();
  });
  function drawSteps(current = -1) {
    $('record').textContent = state === 'recording' ? 'Stop' : recording.length ? 'Record again' : 'Record';
    $('record').dataset.state = state;
    $('record').disabled = state === 'replaying' || state === 'opening';
    $('replay').textContent = state === 'replaying' ? 'Stop' : 'Play';
    $('replay').disabled = !recording.length || state === 'recording' || state === 'opening';
    for (const button of $('share').children) button.disabled = !recording.length || state !== 'idle';
    $('share').hidden = $('typed-note').hidden = !recording.length;
    $('typed-note').hidden = !recording.some((step) => step.do === 'type' && step.text);
    $('record-help').hidden = !!recording.length || state !== 'idle';
    $('steps').replaceChildren(
      ...recording.map((step, i) => {
        const item = make('li', { textContent: sayStep(step) });
        if (i === current) item.setAttribute('aria-current', 'step');
        return item;
      }),
    );
    (
      $('steps').querySelector('[aria-current]') ||
      (state === 'recording' && $('steps').lastElementChild)
    )?.scrollIntoView?.({ block: 'nearest' });
  }
  const note = (text) => ($('record-note').textContent = text);
  $('record').onclick = () => {
    if (state === 'recording') {
      state = 'idle';
      note(
        recording.length
          ? recording.length + (recording.length === 1 ? ' step' : ' steps')
          : 'Nothing recorded',
      );
      return drawSteps();
    }
    recording = [];
    recordedOn = row;
    state = 'opening';
    note('Opening the view from its start…');
    drawSteps();
    phoneReady = () => {
      state = 'recording';
      recorder.start();
      note('Recording. Use the phone.');
      drawSteps();
    };
    restart(row);
  };
  async function run(steps, quick) {
    state = 'replaying';
    stopReplay = new AbortController();
    note('Playing…');
    const { done, problem, at } = await replay(frame, steps, {
      signal: stopReplay.signal,
      quick,
      onstep: drawSteps,
    });
    state = 'idle';
    drawSteps(problem ? at : -1);
    note(done ? 'Every step worked' : problem ? `Step ${at + 1}: ${problem}` : 'Stopped');
    $('panel-record').dataset.result = done ? 'done' : problem ? 'problem' : 'stopped';
  }
  $('replay').onclick = () => {
    if (state === 'replaying') return stopReplay.abort();
    state = 'opening';
    delete $('panel-record').dataset.result;
    note('Opening the view from its start…');
    drawSteps();
    phoneReady = () => run(recording);
    restart(recordedOn);
  };
  const addressOf = async () => {
    const url = new URL(location.href);
    url.hash = recordedOn.id + '?replay=' + (await packSteps(recording));
    return url.href;
  };
  $('copy-recording').onclick = async () => {
    const address = await addressOf();
    try {
      await navigator.clipboard.writeText(address);
      tell('Link to this recording copied', 2200);
    } catch {
      history.replaceState(null, '', address);
      tell('Copy the address in your browser to share this recording.');
    }
  };
  function save(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    make('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  $('save-playwright').onclick = () => {
    const query = new URLSearchParams();
    writeSettings(query, settings);
    const text = playwrightTest({
      row: recordedOn,
      steps: recording,
      settings: query.toString(),
      site: new URL('./', location.href).href,
    });
    save(recordedOn.id + '.spec.js', text);
  };
  $('save-maestro').onclick = () =>
    save(recordedOn.id + '.yaml', maestroFlow({ row: recordedOn, steps: recording }));
  drawSteps();

  // Code
  const outline = $('outline');
  let picking = false;
  function pick(on) {
    picking = on;
    $('pick').setAttribute('aria-pressed', String(on));
    $('pick').textContent = on ? 'Click something on the phone' : 'Pick on the phone';
    $('picker').hidden = !on;
    if (!on) outline.hidden = true;
  }
  $('pick').onclick = () => pick(!picking);
  const spot = (event) => {
    const box = $('picker').getBoundingClientRect();
    const view = frame.contentWindow;
    return [
      ((event.clientX - box.left) / box.width) * view.innerWidth,
      ((event.clientY - box.top) / box.height) * view.innerHeight,
    ];
  };
  const look = (event) => frame?.contentDocument && sourceAt(frame.contentWindow, ...spot(event));
  $('picker').onpointermove = (event) => {
    const found = look(event);
    outline.hidden = !found;
    if (!found) return;
    const { innerWidth: w, innerHeight: h } = frame.contentWindow;
    const { left, top, width, height } = found.box;
    outline.style.inset = `${(100 * top) / h}% ${100 - (100 * (left + width)) / w}% ${100 - (100 * (top + height)) / h}% ${(100 * left) / w}%`;
  };
  $('picker').onclick = async (event) => {
    const found = look(event);
    if (!found) {
      $('code-note').textContent = 'Nothing here has a known source.';
      return $('places').replaceChildren();
    }
    const places = await found.places();
    const app = row.app;
    $('code-note').textContent = !places.length
      ? `No code was found for “${found.label}”.`
      : found.exact
        ? `“${found.label}” and what contains it, nearest first.`
        : `Best matches for the words in “${found.label}”. Swift does not record the exact line.`;
    const rows = await Promise.all(places.map((place) => describePlace(place, app)));
    $('places').replaceChildren(
      ...rows.map((place, i) => {
        const code = make('pre', { tabIndex: 0 });
        const details = make(
          'details',
          {},
          make(
            'summary',
            {},
            make('b', { textContent: place.name.split('/').at(-1) + ':' + place.line }),
            make('small', { textContent: place.name.split('/').slice(0, -1).join('/') }),
          ),
          code,
          make('a', {
            href: place.href,
            textContent: place.live ? 'Open in the editor' : 'Open on GitHub',
            ...(!place.live && { target: '_blank', rel: 'noopener' }),
          }),
        );
        details.ontoggle = async () => {
          if (!details.open || code.childElementCount) return;
          code.textContent = 'Loading…';
          try {
            const lines = await readLines(place);
            code.replaceChildren(
              ...lines.map(({ number, value }) =>
                make(number === place.line ? 'mark' : 'span', { textContent: `${number}  ${value}\n` }),
              ),
            );
          } catch {
            code.textContent = 'The code could not be loaded. Use the link below.';
          }
        };
        details.open = i === 0;
        return details;
      }),
    );
  };

  // Network
  let unlisten = () => {};
  const open = new Set();
  function drawNetwork(rows) {
    const failed = rows.filter((request) => request.failed || request.status >= 400).length;
    $('network-count').textContent =
      rows.length +
      (rows.length === 1 ? ' request' : ' requests') +
      (failed ? ', ' + failed + ' failed' : '');
    $('network-empty').hidden = !!rows.length;
    $('requests').replaceChildren(
      ...rows
        .slice(-150)
        .reverse()
        .map((request) => {
          const { id, url, method, type, status, failed, ms, size: bytes, source } = request;
          const { hostname, pathname } = new URL(url);
          const facts = [
            failed || status || 'waiting',
            ms !== undefined && ms + ' ms',
            bytes && Math.max(1, Math.round(bytes / 1024)) + ' KB',
          ].filter(Boolean);
          const details = make(
            'details',
            {},
            make(
              'summary',
              {},
              make('b', { textContent: pathname.split('/').filter(Boolean).at(-1) || '/' }),
              make('small', { textContent: hostname }),
              make('i', { textContent: facts.join(' · ') }),
            ),
            make('p', { textContent: method + ' ' + url }),
            make('p', { textContent: `Asked with ${type} by the ${source}` }),
          );
          if (failed || status >= 400) details.dataset.failed = '';
          details.open = open.has(id);
          details.ontoggle = () => (details.open ? open.add(id) : open.delete(id));
          return details;
        }),
    );
  }
  $('clear-network').onclick = () => frame?.contentWindow?.AppPathDevice?.settings.network.clear();
  drawNetwork([]);
  drawSettings();
  pick(false);

  return {
    toggle,
    show,
    // The view has a new phone. Its document arrives a little later.
    opened(nextFrame, nextRow) {
      unlisten();
      drawNetwork([]);
      if (state === 'replaying') stopReplay.abort();
      if (state === 'recording' || (nextRow !== recordedOn && state === 'opening')) {
        state = 'idle';
        phoneReady = undefined;
        note(recording.length ? 'Stopped when another view opened' : '');
      }
      frame = nextFrame;
      row = nextRow;
      drawSettings();
      drawSteps();
      $('marks').replaceChildren();
      $('findings').replaceChildren();
      $('check-count').textContent = 'Opening…';
    },
    documentSeen() {
      for (const type of ['pointerup', 'wheel', 'scroll', 'input', 'keyup'])
        frame.contentDocument.addEventListener(type, checkSoon, { capture: true, passive: true });
      recorder.start();
      recorder.attach(frame);
      const network = frame.contentWindow.AppPathDevice?.settings?.network;
      if (!network) return false;
      unlisten = network.subscribe(drawNetwork);
      drawNetwork(network.rows());
      return true;
    },
    ready() {
      const act = phoneReady;
      phoneReady = undefined;
      act?.();
      checkSoon();
    },
    failed() {
      if (!phoneReady) return;
      phoneReady = undefined;
      state = 'idle';
      note('The view did not open.');
      drawSteps();
    },
    // The hot reload server had to start the app again. Go back to where the
    // person was by doing the same things.
    resume(sameRow) {
      const steps = cleanSteps(recorder.steps()).filter((step) => !step.secret);
      if (state !== 'idle') return restart(sameRow);
      phoneReady = async () => {
        const { problem } = await replay(frame, steps, { quick: true });
        if (problem) tell('The app started again. ' + problem);
      };
      restart(sameRow);
    },
    async load(text, forRow) {
      const steps = await unpackSteps(text);
      if (!steps.length) return tell('This link’s recording could not be read.');
      recording = steps;
      recordedOn = forRow;
      state = 'idle';
      toggle(true);
      show('record');
      note('This link has a recording. Check the steps, then press Play.');
      drawSteps();
    },
  };
}
