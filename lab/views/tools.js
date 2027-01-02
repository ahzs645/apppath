// The panel beside the phone: device settings, recordings, the code behind the
// screen, and what the app asks of other servers.
import { flowOfRecording, requestNames } from '../board/flows.js';
import { listen } from '../run/phone.js';
import { keepReplay } from '../run/replay.js';
import { canFilm, film } from './film.js';
import {
  cleanSteps,
  createRecorder,
  packSteps,
  perform,
  replay,
  sayStep,
  textAt,
  unpackSteps,
} from './recorder.js';
import { maestroFlow, playwrightTest } from './export-test.js';
import { createPlaceMap } from './place-map.js';
import { addPack, listPacks, own } from '../packs/pack.js';
import { optionGroups, options, sayOption } from './options.js';
import { describePlace, handOver, readLines, sourceAt } from './source.js';
import { readAloud } from './accessibility.js';
import { checkScreen, kinds } from './checks.js';
import {
  androids,
  colourFilters,
  deviceOf,
  devices,
  families,
  isAndroid,
  isSpot,
  locales,
  places as spots,
  timeZones,
} from './devices.js';
import { createNetworkPanel } from './network-panel.js';
import { postureOf, postures } from './fold.js';
import {
  describeSettings,
  ignoredBy,
  phoneSize,
  textSizes,
  usual,
  usualFor,
  writeSettings,
} from './settings.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

export function createTools({
  settings,
  hinge,
  turnTo,
  fit,
  change,
  restart,
  goTo,
  tell,
  link,
  picks = () => {},
  keepNote,
  drawn = () => {},
  openTab,
  followAgent = () => 'ask',
}) {
  let frame, row, phoneReady;

  // Another tab of the panel is open, or none.
  function show(name) {
    if (name !== 'code' && picking === 'code') pick(false);
    if (!name && picking) pick(false);
    if (checking !== (name === 'checks')) showChecks(name === 'checks');
  }

  // Device
  const placeMap = createPlaceMap($('place-map'), $('map-note'), (location) => set({ location }));
  const groups = ['scheme', 'turn', 'glass', 'look'];
  const switches = {
    motion: 'reduce',
    transparency: 'reduce',
    contrast: 'more',
    clock: 'test',
    borders: true,
    offline: true,
    slow: true,
    slowmo: true,
  };
  const size = $('text-size');
  size.max = textSizes.length - 1;
  const iPhones = () => [
    ...families.map(([label, ids]) =>
      ids.length > 1
        ? make('optgroup', { label }, ...ids.map((id) => new Option(devices[id].name, id)))
        : new Option(devices[ids[0]].name, ids[0]),
    ),
  ];
  const androidPhones = () => Object.entries(androids).map(([id, { name }]) => new Option(name, id));
  // Android has its own names for some settings. Those of iOS alone are hidden.
  function showKind() {
    const android = isAndroid(settings.device);
    const kind = android ? 'android' : 'ios';
    if (document.body.dataset.kind === kind) return;
    document.body.dataset.kind = kind;
    $('model').replaceChildren(...(android ? androidPhones() : iPhones()));
    $('model-kind').textContent = android ? 'Phone' : 'iPhone';
    for (const el of document.querySelectorAll('[data-android]')) {
      el.dataset.ios ??= el.textContent;
      el.textContent = el.dataset[kind];
    }
    $('link-text').placeholder = android ? 'tcger://search?q=charizard' : 'pgmaps-field://map/transit';
    $('link-note').textContent = '';
  }
  const list = (id, first, rows) =>
    $(id).append(new Option(...first), ...Object.entries(rows).map(([key, name]) => new Option(name, key)));
  const firstOf = (rows) => Object.fromEntries(Object.entries(rows).map(([key, [name]]) => [key, name]));
  list('zone', ['As in the browser', 'auto'], timeZones);
  list('filter', ['None', 'none'], firstOf(colourFilters));
  list('place', ['As in the browser', 'browser'], {
    off: 'Not allowed',
    ...firstOf(spots),
    spot: 'Another place…',
  });
  $('locale').append(
    new Option('As in the browser', 'auto'),
    ...Object.entries(locales).map(([id, name]) => new Option(name, id)),
  );
  const onlyIos = (name) =>
    Object.values(options).some(({ group, android }) => group === name && android) ? '' : 'ios-only';
  // Every option of options.js, with the control that fits it.
  $('options').append(
    ...optionGroups.flatMap((name) => [
      make('h3', { textContent: name, className: onlyIos(name) }),
      make(
        'section',
        { className: 'card ' + onlyIos(name) },
        ...Object.entries(options)
          .filter(([, { group }]) => group === name)
          .map(([key, option]) => {
            const id = 'option-' + key;
            const label = make('label', { htmlFor: id, textContent: option.title });
            const field = option.range
              ? make('input', { type: 'range', min: option.range[0], max: option.range[1], step: 1 })
              : make('select', {}, ...option.values.map((value) => new Option(option.labels[value], value)));
            field.id = id;
            field[option.range ? 'oninput' : 'onchange'] = ({ target }) =>
              set({ [key]: option.range ? Number(target.value) : target.value });
            const only = option.android ? '' : ' ios-only';
            return option.range
              ? make(
                  'div',
                  { className: 'setting tall' + only },
                  label,
                  make('output', { id: id + '-said' }),
                  field,
                )
              : make('div', { className: 'setting' + only }, label, field);
          }),
      ),
    ]),
  );
  // Packs of symbols and letters: those that this site or this computer has, and a file of your own.
  const packKinds = ['symbols', 'fonts'];
  const packNote = make('small', { role: 'status' });
  const packFile = make('input', { type: 'file', accept: '.apppack', hidden: true });
  const addOne = make('button', {
    type: 'button',
    textContent: 'Add a pack…',
    onclick: () => packFile.click(),
  });
  $('option-fonts')
    .closest('.card')
    .append(make('div', { className: 'setting ios-only' }, packNote, addOne, packFile));
  async function showPacks() {
    const packs = await listPacks('lab/packs/');
    for (const kind of packKinds)
      for (const option of $('option-' + kind).options)
        option.hidden = option.disabled =
          option.value !== 'usual' &&
          option.value !== settings[kind] &&
          !packs[option.value]?.has.includes(kind);
  }
  showPacks();
  packFile.onchange = async () => {
    const [file] = packFile.files;
    packFile.value = '';
    if (!file) return;
    try {
      const { name, has } = await addPack(file);
      packNote.textContent = name + ' was added. It stays in this browser.';
      await showPacks();
      // The same value again would change nothing.
      if (has.some((kind) => settings[kind] === own))
        set(Object.fromEntries(has.map((kind) => [kind, 'usual'])));
      set(Object.fromEntries(has.map((kind) => [kind, own])));
    } catch (error) {
      packNote.textContent = error.message;
    }
  };
  function showOptions() {
    for (const [key, option] of Object.entries(options)) {
      $('option-' + key).value = settings[key];
      if (option.range) $('option-' + key + '-said').textContent = sayOption(option, settings[key]);
    }
  }
  // A setting that this app does not use is grey, with the reason. Of the long list below,
  // which is about AppPath's own phone, only what the app uses stays.
  function showIgnored() {
    const reasons = ignoredBy(row);
    for (const id of ['renderer', 'slowmo', 'zone', 'option-ios']) {
      const field = $(id);
      const why = reasons[id.replace('option-', '')];
      const setting = field.closest('.setting');
      for (const part of field.matches('input, select') ? [field] : field.children) part.disabled = !!why;
      setting.classList.toggle('ignored', !!why);
      setting.querySelector('.why')?.remove();
      // The reason stands in for what the setting does.
      const about = setting.querySelector('span > small');
      if (about) about.hidden = !!why;
      if (why)
        (about?.parentElement || setting).append(
          make('small', { className: 'why', id: id + '-why', textContent: why }),
        );
      if (why) field.setAttribute('aria-describedby', id + '-why');
      else field.removeAttribute('aria-describedby');
    }
    const hidden = Object.keys(options).filter((key) => key !== 'ios' && reasons[key]);
    for (const key of Object.keys(options))
      $('option-' + key).closest('.setting').hidden = hidden.includes(key);
    for (const card of $('options').querySelectorAll('.card'))
      card.hidden = card.previousElementSibling.hidden = [...card.children].every((el) => el.hidden);
    const note = $('options-note');
    note.hidden = !hidden.length;
    note.textContent = reasons.camera
      ? 'The instant preview has no camera, Face ID, permissions or notifications. Its bars and its keyboard are its own. So the settings for them are not here.'
      : hidden.length
        ? reasons[hidden[0]] + '. So the settings for them are not here.'
        : '';
  }
  function drawSettings() {
    for (const group of groups)
      for (const button of $(group).children)
        button.setAttribute('aria-pressed', String(button.value === settings[group]));
    const index = textSizes.findIndex(([id]) => id === settings.text);
    size.value = index;
    size.setAttribute('aria-valuetext', textSizes[index][1]);
    $('text-name').textContent = textSizes[index][1];
    for (const [id, on] of Object.entries(switches)) $(id).checked = settings[id] === on;
    $('tint-row').hidden = settings.glass !== 'tinted';
    $('tint').value = settings.tint;
    $('tint-amount').textContent = settings.tint + '%';
    showKind();
    showIgnored();
    // Seen beside the app where a flat picture does not cover the bent half.
    const dark =
      settings.scheme === 'dark' ||
      (settings.scheme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    $('phone').style.setProperty('--behind', dark ? '#000' : '#fff');
    $('model').value = settings.device;
    const folds = !!deviceOf(settings.device).screens;
    $('fold').hidden = !folds;
    $('turns').hidden = settings.look !== '3d';
    $('flat-row').hidden = settings.look === '3d';
    showHinge(folds ? (hinge.angle ?? settings.hinge) : 180);
    // Opened, it is wider than it is high before you turn it.
    const [upright, turned] = $('turn').children;
    upright.textContent = folds ? 'Upright' : 'Portrait';
    turned.textContent = folds ? 'Turned' : 'Landscape';
    $('zone').value = settings.zone;
    $('filter').value = settings.filter;
    showOptions();
    const spot = isSpot(settings.location);
    placeMap.set(settings.location);
    $('place').value = spot ? 'spot' : settings.location;
    $('spot').hidden = !spot;
    if (spot) $('spot-text').value = settings.location.replace(',', ', ');
    $('place-note').textContent =
      {
        browser:
          'PGMaps opens as if location were off. Its main and campus maps can ask this browser when you press the button.',
        off: 'The app is told that you did not allow it.',
        walk: 'The phone moves, a little every second, while an app follows it.',
        drive: 'The phone moves, a little every second, while an app follows it.',
      }[settings.location] || 'The app is allowed to know where it is, and is told this place.';
    if (ignoredBy(row).location) $('place-note').textContent = ignoredBy(row).location + '.';
    $('locale').value = settings.locale;
    $('locale-note').hidden = settings.locale === 'auto';
    $('usual').disabled = Object.entries(usualNow()).every(([key, value]) => settings[key] === value);
    const query = new URLSearchParams({ view: row?.id || 'explore' });
    writeSettings(query, settings);
    $('compare').href = './lab/variants/?' + query;
    drawn();
  }
  const usualNow = () => ({ ...usual, device: usualFor(row || {}) });
  function showHinge(angle) {
    const at = Math.round(angle);
    $('hinge').value = at;
    $('hinge-angle').textContent = at + '°';
    for (const button of $('posture').children)
      button.setAttribute('aria-pressed', String(button.value === postureOf(at)));
    $('flat').closest('label').hidden = postureOf(at) !== 'partial';
    $('model-size').textContent =
      phoneSize({ ...settings, hinge: angle }).join(' × ') + (isAndroid(settings.device) ? ' dp' : ' pt');
    drawn();
  }
  const set = (next, sudden = false) => {
    const before = { ...settings };
    const changed = Object.fromEntries(
      Object.entries(next).filter(([key, value]) => settings[key] !== value),
    );
    Object.assign(settings, next);
    drawSettings();
    change(sudden ? { ...changed, sudden } : changed, before);
    checkSoon();
  };
  for (const group of groups)
    $(group).onclick = (event) => event.target.value && set({ [group]: event.target.value });
  for (const [id, on] of Object.entries(switches))
    $(id).onchange = (event) => set({ [id]: event.target.checked ? on : usual[id] });
  for (const id of ['locale', 'zone', 'filter'])
    $(id).onchange = (event) => set({ [id]: event.target.value });
  size.oninput = () => set({ text: textSizes[size.value][0] });
  $('model').onchange = (event) => set({ device: event.target.value });
  $('posture').onclick = ({ target }) => {
    if (!target.value) return;
    hinge.stop();
    set({ hinge: postures[target.value] });
    // It can already have the setting and still be on its way or playing.
    if (hinge.angle !== settings.hinge) hinge.set(settings.hinge);
  };
  $('tint').oninput = (event) => set({ tint: Number(event.target.value) });
  $('hinge').oninput = (event) => set({ hinge: Number(event.target.value) }, true);
  $('fold-play').onclick = () => {
    if (hinge.playing) hinge.set(settings.hinge);
    else hinge.play();
    folded(hinge.angle, hinge.playing);
  };
  $('flat').onchange = fit;
  $('sides').onclick = ({ target }) => target.value && turnTo(target.value);
  function folded(angle, playing) {
    if ($('fold').hidden) return;
    showHinge(angle);
    $('fold-play').textContent = playing ? 'Stop folding' : 'Play folding';
    $('fold-play').setAttribute('aria-pressed', String(!!playing));
  }

  // Send
  $('place').onchange = ({ target }) => {
    if (target.value !== 'spot') return set({ location: target.value });
    $('spot').hidden = false;
    $('spot-text').focus();
  };
  $('spot').onsubmit = (event) => {
    event.preventDefault();
    const text = $('spot-text').value.replace(/\s/g, '');
    if (isSpot(text)) set({ location: text });
    else tell('Write the place as latitude, longitude. For example 53.9169, -122.7494');
  };
  const inPhone = () => frame?.contentWindow?.AppPathDevice;
  $('link-form').onsubmit = (event) => {
    event.preventDefault();
    const link = $('link-text').value.trim();
    if (!link || !inPhone()?.openLink) return;
    inPhone().openLink(link);
    $('link-note').textContent =
      row.app === 'PGMaps'
        ? 'Sent to PGMaps. It opens links such as pgmaps-field://map/transit and leaves web pages alone.'
        : row.app === 'Android'
          ? 'Sent to TCGer. It opens links such as tcger://search?q=charizard and leaves others alone.'
          : 'Sent, but TCGer has no code that opens links yet.';
  };
  $('notice-form').onsubmit = (event) => {
    event.preventDefault();
    inPhone()?.notify?.({
      title: $('notice-title').value.trim(),
      body: $('notice-body').value.trim() || 'This is how a notification looks over this screen.',
      link: $('notice-link').value.trim(),
    });
  };
  $('usual').onclick = () => set(usualNow());

  // Checks
  let checking = false,
    checkKind = 'design',
    checkTimer;
  function showChecks(on) {
    checking = on;
    fit();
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
        `Read from the names and roles in the app. ${isAndroid(settings.device) ? 'TalkBack on a real phone' : 'A real iPhone'} can group or order them another way.`,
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
    stopReplay,
    began,
    ticking,
    heard = [];
  const recorder = createRecorder(() => {
    if (state !== 'recording') return;
    recording = recorder.steps();
    drawSteps();
  });
  function drawSteps(current = -1) {
    $('record').textContent = state === 'recording' ? 'Stop' : recording.length ? 'Record again' : 'Record';
    $('record').dataset.state = state;
    $('record').disabled = state === 'replaying' || state === 'opening';
    drawn();
    $('replay').textContent = state === 'replaying' ? 'Stop' : 'Play';
    $('replay').disabled = !recording.length || state === 'recording' || state === 'opening';
    for (const button of $('share').children) button.disabled = !recording.length || state !== 'idle';
    $('share').hidden = $('typed-note').hidden = !recording.length;
    $('typed-note').hidden = !recording.some((step) => step.do === 'type' && step.text);
    $('record-help').hidden = !!recording.length || state !== 'idle';
    $('steps').replaceChildren(
      ...recording.map((step, i) => {
        const item = make('li', {}, make('span', { textContent: sayStep(step) }));
        if (i === current) item.setAttribute('aria-current', 'step');
        if (state !== 'idle') return item;
        const act = (sign, name, onclick) => {
          const button = make('button', { textContent: sign, title: name, onclick });
          button.setAttribute('aria-label', `${name} ${i + 1}: ${sayStep(step)}`);
          item.append(button);
        };
        act('▸', 'Do only step', async () => {
          const problem = await perform(frame, step, { patience: 2500, fingers: true });
          note(problem ? `Step ${i + 1}: ${problem}` : `Step ${i + 1} worked`);
        });
        act('×', 'Remove step', () => {
          recording = recording.toSpliced(i, 1);
          drawSteps();
        });
        return item;
      }),
    );
    drawLive();
    (
      $('steps').querySelector('[aria-current]') ||
      (state === 'recording' && $('steps').lastElementChild)
    )?.scrollIntoView?.({ block: 'nearest' });
  }
  const seeRun = make('p', { hidden: true });
  $('record-note').after(seeRun);
  const note = (text) => {
    $('record-note').textContent = text;
    seeRun.hidden = true;
  };
  // On the stage, so that it is in sight without the panel.
  function drawLive() {
    const on = state === 'recording' || state === 'watching';
    $('live-bar').hidden = !on;
    $('live-bar').dataset.who = state === 'watching' ? 'agent' : 'you';
    $('live-check').hidden = state !== 'recording';
    $('add-check').hidden = !['recording', 'idle'].includes(state) || (state === 'idle' && !recording.length);
    $('save-video').hidden = !canFilm() || !recording.length;
    $('save-video').disabled = state !== 'idle';
    clearInterval(ticking);
    if (!on) return;
    const many = recording.length + (recording.length === 1 ? ' step' : ' steps');
    const last = recording.at(-1);
    $('live-name').textContent = state === 'watching' ? 'Your agent' : 'Recording';
    const say = () => {
      const seconds = Math.floor((Date.now() - began) / 1000);
      const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
      $('live-note').textContent =
        state === 'watching' ? (last ? sayStep(last) : 'Opening the view…') : `${time} · ${many}`;
    };
    say();
    if (state === 'recording') ticking = setInterval(say, 500);
  }
  $('live-stop').onclick = () => (state === 'watching' ? stopWatching() : $('record').click());
  $('live-check').onclick = $('add-check').onclick = () => pick(!picking, 'check');
  $('record').onclick = () => {
    if (state === 'recording') {
      state = 'idle';
      pick(false);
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
      began = Date.now();
      recorder.start();
      note('Recording. Use the phone.');
      drawSteps();
    };
    restart(row);
  };
  async function run(steps, { quick, keep = true } = {}) {
    state = 'replaying';
    stopReplay = new AbortController();
    note('Playing…');
    drawSteps();
    // What the app shows at each step is kept, to look at afterwards.
    const kept =
      keep &&
      (await keepReplay({
        ...{ frame, settings, row: recordedOn, messages: heard },
        phone: describeSettings(settings),
      }).catch(() => undefined));
    const { done, problem, at } = await replay(frame, steps, {
      signal: stopReplay.signal,
      quick,
      onstep: drawSteps,
      ...(kept && { around: kept.step }),
    });
    state = 'idle';
    drawSteps(problem ? at : -1);
    note(done ? 'Every step worked' : problem ? `Step ${at + 1}: ${problem}` : 'Stopped');
    $('panel-record').dataset.result = done ? 'done' : problem ? 'problem' : 'stopped';
    const said = $('record-note').firstChild;
    const page = await kept?.finish().catch(() => undefined);
    // Unless something else has been said since.
    if (!page || !said.isConnected) return;
    seeRun.replaceChildren(
      make('a', { id: 'see-run', href: page, target: '_blank', textContent: 'See what happened' }),
    );
    seeRun.hidden = false;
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
  $('save-video').onclick = async () => {
    const problem = await film($('phone').parentElement, {
      name: recordedOn.id,
      save: (url, name) => make('a', { href: url, download: name }).click(),
      act: () =>
        new Promise((done) => {
          state = 'opening';
          drawSteps();
          phoneReady = () => run(recording, { keep: false }).then(done, done);
          restart(recordedOn);
        }),
    });
    if (problem) tell(problem);
  };

  // An agent on this computer uses its own phone. This one does the same.
  let agent;
  const stopWatching = (text = 'Stopped watching') => {
    if (state !== 'watching') return;
    state = 'idle';
    agent.on = false;
    note(text);
    drawSteps();
  };
  async function watchAgent(news) {
    if (agent?.id !== news.id) agent = { id: news.id, on: agent?.on && state === 'watching' };
    agent.news = news;
    // It never takes the phone from a person who did not ask.
    const follow = followAgent();
    if (follow === 'never') return;
    if (follow === 'always' && !agent.asked) agent.asked = agent.on = true;
    if (!agent.on && !agent.asked) {
      const mine = agent;
      mine.asked = true;
      tell('Your agent is using the app.', 20000, 'Watch', () => {
        mine.on = true;
        watchAgent(agent.news);
      });
    }
    if (!agent.on || agent.busy) return;
    const mine = agent;
    mine.busy = true;
    try {
      if (!mine.open) {
        state = 'watching';
        recording = [];
        mine.open = true;
        const opened = new Promise((done) => (phoneReady = done));
        drawSteps();
        recordedOn = goTo(news.view);
        if (!recordedOn) return stopWatching('The agent opened a view that this list does not have.');
        await opened;
        state = 'watching';
        drawSteps();
      }
      while (agent === mine && mine.on && recording.length < mine.news.steps.length) {
        const [step] = cleanSteps([mine.news.steps[recording.length]]);
        if (!step) break;
        recording = [...recording, step];
        drawSteps(recording.length - 1);
        const problem = await perform(frame, step, { fingers: true });
        if (problem) note(`Step ${recording.length}: ${problem}`);
        await new Promise((next) => setTimeout(next, 500));
      }
    } finally {
      mine.busy = false;
    }
    if (agent !== mine && agent.on) return watchAgent(agent.news);
  }
  $('name-steps').onclick = async () => {
    const start = recordedOn.view || recordedOn;
    const text = requestNames({
      app: start.app === 'Android' ? 'TCGer for Android' : start.app,
      link: await addressOf(),
      folder: document.documentElement.dataset.flows,
      text: flowOfRecording(wholeRecording(), {
        name: start.title,
        start: start.id,
        first: start.title.replaceAll(/[:\n]|->|→/g, ' '),
      }),
    });
    try {
      await navigator.clipboard.writeText(text);
      tell('Copied. Paste the answer under Workflows.');
    } catch {
      tell('The browser did not allow copying.');
    }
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
  // A screen of a workflow is some steps after a view.
  const wholeRecording = () => [
    ...(recordedOn.steps || []).map((step) => ({ wait: 600, ...step })),
    ...recording,
  ];
  function save(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    make('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  $('save-playwright').onclick = () => {
    const query = new URLSearchParams();
    writeSettings(query, settings);
    const text = playwrightTest({
      row: recordedOn.view || recordedOn,
      steps: wholeRecording(),
      settings: query.toString(),
      site: new URL('./', location.href).href,
    });
    save(recordedOn.id + '.spec.js', text);
  };
  $('save-maestro').onclick = () =>
    save(
      recordedOn.id + '.yaml',
      maestroFlow({ row: recordedOn.view || recordedOn, steps: wholeRecording() }),
    );
  drawSteps();

  // Code
  const outline = $('outline');
  let picking = false;
  function pick(on, purpose = 'code') {
    picking = on && purpose;
    const checks = on && purpose === 'check';
    for (const id of ['live-check', 'add-check']) {
      $(id).setAttribute('aria-pressed', String(checks));
      $(id).textContent = checks ? 'Click a text on the phone' : 'Add a check';
    }
    on = on && !checks;
    $('pick').setAttribute('aria-pressed', String(on));
    $('pick').textContent = on ? 'Click something on the phone' : 'Pick on the phone';
    $('picker').hidden = !picking;
    if (!picking) outline.hidden = true;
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
  const look = (event) => {
    if (!frame?.contentDocument) return undefined;
    if (picking !== 'check') return sourceAt(frame.contentWindow, ...spot(event));
    const found = textAt(frame.contentWindow, ...spot(event));
    if (!found) return undefined;
    const [left, top, width, height] = found.box;
    return { text: found.text, box: { left, top, width, height } };
  };
  $('picker').onpointermove = (event) => {
    const found = look(event);
    outline.hidden = !found;
    if (!found) return;
    const { innerWidth: w, innerHeight: h } = frame.contentWindow;
    const { left, top, width, height } = found.box;
    outline.style.inset = `${(100 * top) / h}% ${100 - (100 * (left + width)) / w}% ${100 - (100 * (top + height)) / h}% ${(100 * left) / w}%`;
  };
  // What a coding agent needs to know about the thing that was picked.
  let picked;
  const sayPhone = () =>
    [...new Set([deviceOf(settings.device).name, ...describeSettings(settings).split(', ')])].join(', ');
  const prompt = () =>
    handOver(picked, {
      note: $('ask').value,
      link: link(),
      settings: sayPhone(),
      size: phoneSize({ ...settings, hinge: hinge.angle ?? settings.hinge }),
    });
  // The code of the whole screen, for a request without a picked part.
  async function around() {
    const view = frame?.contentWindow;
    if (!view?.appPathInstant) return [];
    const found = sourceAt(view, view.innerWidth / 2, view.innerHeight / 2);
    if (!found) return [];
    const files = new Map();
    for (const place of (await found.places()).toReversed()) files.set(place.replace(/:\d+$/, ''), place);
    return Promise.all(
      [...files.values()].toReversed().map((place) => describePlace(place, row.app, found.version)),
    );
  }
  $('keep-note').onclick = () => {
    const { innerWidth: w, innerHeight: h } = frame.contentWindow;
    const { left, top, width, height } = picked.box;
    keepNote({
      view: row.id,
      title: row.title,
      label: picked.label,
      said: $('ask').value.trim(),
      text: prompt(),
      spot: [(left + width / 2) / w, (top + height / 2) / h],
    });
    $('ask').value = '';
    tell('Kept in this browser, with a pin on the board.');
  };
  $('hand-over').onsubmit = async (event) => {
    event.preventDefault();
    const text = prompt();
    try {
      await navigator.clipboard.writeText(text);
      tell('Copied. Paste it into your coding agent.');
    } catch {
      tell('The browser did not allow copying.');
    }
  };
  $('picker').onclick = async (event) => {
    const found = look(event);
    if (picking === 'check') {
      if (!found) return tell('There is no text here.');
      if (state === 'recording') recorder.check(found.text.slice(0, 200));
      else recording = [...recording, { do: 'see', text: found.text.slice(0, 200), wait: 300 }];
      pick(false);
      return drawSteps();
    }
    if (!found) {
      $('code-note').textContent = 'Nothing here has a known source.';
      $('hand-over').hidden = true;
      return $('places').replaceChildren();
    }
    const places = await found.places();
    const app = row.app;
    $('code-note').textContent = !places.length
      ? `No code was found for “${found.label}”.`
      : found.exact
        ? `“${found.label}” and what contains it, nearest first.`
        : `Best matches for the words in “${found.label}”. Swift does not record the exact line.`;
    const rows = await Promise.all(places.map((place) => describePlace(place, app, found.version)));
    picked = { label: found.label, exact: found.exact, box: found.box, app, title: row.title, rows };
    $('hand-over').hidden = false;
    picks(picked);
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
  const network = createNetworkPanel({
    list: $('requests'),
    filter: $('network-filter'),
    errors: $('network-errors'),
    count: $('network-count'),
    empty: $('network-empty'),
    copy: (text, done) =>
      navigator.clipboard.writeText(text).then(
        () => tell(done),
        () => tell('Copying is not allowed here'),
      ),
    make,
  });
  $('clear-network').onclick = () => frame?.contentWindow?.AppPathDevice?.settings.network.clear();
  drawSettings();
  pick(false);

  return {
    show,
    folded,
    draw: drawSettings,
    sayPhone,
    around,
    watchAgent,
    // From the Agent tab. It begins where the agent began.
    watchNow() {
      if (!agent) return;
      agent.asked = agent.on = true;
      watchAgent(agent.news);
    },
    recording: () => ({ row: recordedOn, steps: recording }),
    // The same phone is at another screen of its workflow.
    moved(nextRow) {
      row = nextRow;
      picked = undefined;
      $('hand-over').hidden = true;
      $('places').replaceChildren();
      checkSoon();
    },
    set,
    get watching() {
      return state === 'watching';
    },
    get marking() {
      return checking;
    },
    get flat() {
      return $('flat').checked;
    },
    // The view has a new phone. Its document arrives a little later.
    opened(nextFrame, nextRow) {
      unlisten();
      network.clear();
      if (state === 'replaying') stopReplay.abort();
      if (state === 'watching' && !phoneReady) stopWatching();
      if (state === 'recording' || (nextRow !== recordedOn && state === 'opening')) {
        state = 'idle';
        phoneReady = undefined;
        note(recording.length ? 'Stopped when another view opened' : '');
      }
      if (nextRow !== row) {
        picked = undefined;
        $('hand-over').hidden = true;
        $('places').replaceChildren();
        $('code-note').textContent = 'Pick something on the phone to see the code that draws it.';
      }
      frame = nextFrame;
      row = nextRow;
      // A map has to keep its picture for the run. This is before the app starts.
      if (state === 'opening') frame.appPathPictures = true;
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
      if (
        state === 'opening' &&
        listen(frame.contentWindow, (item) => heard.length < 500 && heard.push(item))
      )
        heard = [];
      const asked = frame.contentWindow.AppPathDevice?.settings?.network;
      if (!asked) return false;
      unlisten = asked.subscribe(network.draw);
      network.draw(asked.rows());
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
      if (agent) agent.on = false;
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
      openTab('record');
      note('This link has a recording. Check the steps, then press Play.');
      drawSteps();
    },
  };
}
