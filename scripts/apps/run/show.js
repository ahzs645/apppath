// Draws a run: the steps, a playhead, the screen before and after a step, and
// what the app asked for, said and stored in it. The saved file has this code
// too, so it uses nothing of the site. Everything from a run is set as text.
import { momentAt, nextMark, placeOf, playedTo, sayTime, scrubber } from './scrub.js';
import { issueLink, issueOf, repositoryOf } from './issue.js';
import { forAgent, isWrong, sayFacts, sayStored, screenChanges } from './words.js';

const element = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter((child) => child !== undefined && child !== false));
  return el;
};
const drawing = (tag, props) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(props)) el.setAttribute(name, value);
  return el;
};
const counted = (n, one) => `${n} ${n === 1 ? one : one + 's'}`;

// The browser can refuse, for example for a page from a file. Then the text is
// there to copy by hand.
async function copyText(text, told) {
  try {
    await navigator.clipboard.writeText(text);
    told('Copied');
  } catch {
    const area = element('textarea', { value: text, readOnly: true, rows: 14 });
    const box = element(
      'dialog',
      { className: 'box' },
      element('h2', { textContent: 'Copy this text' }),
      area,
      element('form', { method: 'dialog' }, element('button', { className: 'button', textContent: 'Done' })),
    );
    box.onclose = () => box.remove();
    document.body.append(box);
    box.showModal();
    area.select();
  }
}

// Nothing is sent from here. The person copies the text, or opens GitHub's own
// form with it and decides there.
function issueBox(run, told) {
  const draft = issueOf(run);
  const title = element('input', { value: draft.title, id: 'issue-title' });
  const body = element('textarea', { value: draft.body, rows: 14, id: 'issue-body', spellcheck: false });
  const repository = element('input', {
    value: run.source?.repo || '',
    placeholder: 'owner/name',
    id: 'issue-repository',
    spellcheck: false,
  });
  const go = element('a', {
    className: 'button main',
    target: '_blank',
    rel: 'noopener noreferrer',
    textContent: 'Open on GitHub',
  });
  const why = element('p', { className: 'quiet' });
  const update = () => {
    const link = issueLink({ title: title.value, body: body.value }, repository.value);
    if (link) go.href = link;
    else go.removeAttribute('href');
    go.setAttribute('aria-disabled', String(!link));
    why.textContent = link
      ? 'Nothing is sent until you submit it on GitHub. Read it first: it has texts from the app.'
      : repositoryOf(repository.value)
        ? 'The text is too long for a link. Copy it, or make it shorter.'
        : 'Write the repository as owner/name to open it there.';
  };
  for (const input of [title, body, repository]) input.oninput = update;
  update();
  const label = (id, textContent) => element('label', { htmlFor: id, textContent });
  const box = element(
    'dialog',
    { className: 'box', id: 'issue' },
    element('h2', { textContent: 'Issue for GitHub' }),
    ...[label('issue-title', 'Title'), title, label('issue-body', 'Text'), body],
    ...[label('issue-repository', 'Repository'), repository, why],
    element(
      'form',
      { method: 'dialog', className: 'row' },
      element('button', { className: 'button', textContent: 'Close' }),
      element('button', {
        className: 'button',
        type: 'button',
        id: 'copy-issue',
        textContent: 'Copy',
        onclick: () => copyText(`${title.value}\n\n${body.value}`, told),
      }),
      go,
    ),
  );
  box.onclose = () => box.remove();
  document.body.append(box);
  box.showModal();
}

export function showRun(root, run, { picture = () => undefined, step: first, back, save, chosen } = {}) {
  const model = scrubber(run);
  const failed = run.steps.findIndex(({ ok }) => !ok);
  const stop = new AbortController();
  let current = -1,
    at = 0,
    playing;

  const said = element('span', { className: 'said', role: 'status' });
  let quiet;
  const told = (text) => {
    clearTimeout(quiet);
    said.textContent = text;
    quiet = setTimeout(() => (said.textContent = ''), 2500);
  };
  const button = (id, textContent, onclick, props) =>
    element('button', { className: 'button', id, textContent, onclick, ...props });

  // The steps
  const rows = run.steps.map((step, i) => {
    const wrong = step.requests.filter(isWrong).length;
    const errors = step.messages.filter(({ kind }) => kind === 'error').length;
    const facts = [
      wrong && counted(wrong, 'failed request'),
      errors && counted(errors, 'error'),
      step.stored.length && counted(step.stored.length, 'stored change'),
    ].filter(Boolean);
    const press = element(
      'button',
      { onclick: () => choose(i) },
      element('i', { textContent: step.ok ? i + 1 : '!' }),
      element(
        'span',
        {},
        element('b', { textContent: step.say }),
        !step.ok && element('small', { className: 'wrong', textContent: step.problem || 'It did not work' }),
        !!facts.length && element('small', { textContent: facts.join(', ') }),
      ),
    );
    const item = element('li', {}, press);
    item.dataset.ok = step.ok;
    if (i === failed) item.dataset.first = '';
    return item;
  });

  // The two screens
  const figure = (name) => {
    const image = element('img', { alt: '' });
    const none = element('p', { textContent: 'No picture was kept' });
    const marks = drawing('svg', {
      viewBox: '0 0 100 100',
      preserveAspectRatio: 'none',
      'aria-hidden': true,
    });
    const finger = element('span', { className: 'finger', hidden: true });
    const shot = element('div', { className: 'shot' }, image, none, marks, finger);
    const caption = element('figcaption', { textContent: name });
    const el = element('figure', {}, caption, shot);
    return {
      el,
      set(index, press) {
        const screen = run.screens[index];
        const source = screen?.picture && picture(screen.picture);
        const [width, height] = screen?.size || [402, 874];
        shot.style.aspectRatio = `${width} / ${height}`;
        shot.style.setProperty('--wide', width / height);
        shot.style.setProperty('--corner', (screen?.corner ?? 5) + '%');
        image.hidden = !source;
        none.hidden = !!source;
        none.textContent = screen ? 'No picture was kept' : 'Nothing was open yet';
        if (source) image.src = source;
        else image.removeAttribute('src');
        image.alt = screen
          ? `${name}: ${screen.words
              .slice(0, 6)
              .map((line) => line[4])
              .join(', ')}`
          : '';
        el.dataset.screen = index ?? '';
        marks.replaceChildren();
        finger.hidden = !press?.at;
        if (!press?.at) return;
        [finger.style.left, finger.style.top] = press.at.map((n) => n + '%');
        const { box, to } = press;
        if (box) marks.append(drawing('rect', { x: box[0], y: box[1], width: box[2], height: box[3] }));
        if (to) marks.append(drawing('line', { x1: press.at[0], y1: press.at[1], x2: to[0], y2: to[1] }));
      },
    };
  };
  const [before, after] = [figure('Before'), figure('After')];

  // The playhead
  const track = element('input', { type: 'range', min: 0, max: 1000, step: 'any', value: 0, id: 'playhead' });
  track.setAttribute('aria-label', 'Time in the run');
  const time = element('output', { htmlFor: 'playhead' });
  const play = button('play', 'Play', () => (playing ? pause() : start()));
  const marks = element(
    'div',
    { className: 'marks' },
    ...(model?.marks || []).map((mark) => {
      const el = element('i');
      el.style.left = mark.at * 100 + '%';
      el.dataset.ok = mark.ok;
      return el;
    }),
  );
  function move(next, follow = true) {
    if (!model) return;
    const moment = momentAt(model, next);
    ({ at } = moment);
    track.value = at * 1000;
    time.textContent = `${sayTime(moment.passed)} of ${sayTime(model.long)}`;
    track.setAttribute('aria-valuetext', time.textContent);
    if (follow && moment.step !== undefined && moment.step !== current) draw(moment.step);
    for (const { el } of [before, after])
      el.toggleAttribute(
        'data-now',
        moment.screen !== undefined && el.dataset.screen === String(moment.screen),
      );
  }
  function pause() {
    cancelAnimationFrame(playing);
    playing = undefined;
    play.textContent = 'Play';
  }
  function start() {
    const from = at >= 1 ? 0 : at;
    const began = performance.now();
    play.textContent = 'Pause';
    const tick = () => {
      move(playedTo(model, from, performance.now() - began, 1));
      if (at >= 1) pause();
      else playing = requestAnimationFrame(tick);
    };
    playing = requestAnimationFrame(tick);
  }
  track.oninput = () => {
    pause();
    move(track.value / 1000);
  };

  // What belongs to the step
  const details = element('aside', { id: 'details' });
  const group = (title, list, { open = true, empty } = {}) => {
    if (!list.length && !empty) return undefined;
    const box = element(
      'details',
      { className: 'part', open },
      element('summary', {}, title, element('span', { textContent: list.length || '' })),
      list.length ? element('ul', { className: 'group' }, ...list) : element('p', { textContent: empty }),
    );
    return box;
  };
  const row = (strong, small, mark, className = '') => {
    const item = element(
      'li',
      { className },
      element('b', { textContent: strong }),
      !!small && element('small', { textContent: small }),
    );
    if (mark) item.dataset.mark = mark;
    return item;
  };
  function requestRow(item) {
    const { method, url, status, failed: problem, ms, asked, answered, type, from } = item;
    let short = url;
    let host = '';
    try {
      const { hostname, pathname } = new URL(url);
      short = pathname.split('/').filter(Boolean).at(-1) || '/';
      host = hostname;
    } catch {
      // It is shown as it is.
    }
    const head = (title, headers) =>
      Object.entries(headers || {}).map(([name, value]) => `${title} ${name}: ${value}`);
    const el = element(
      'details',
      {},
      element(
        'summary',
        {},
        element('b', { textContent: short }),
        element('small', {
          textContent: [host, problem || status || 'no answer yet', ms !== undefined && ms + ' ms']
            .filter(Boolean)
            .join(' · '),
        }),
      ),
      element('pre', {
        textContent: [
          `${method} ${url}`,
          type && `Asked with ${type}${from ? ' by the ' + from : ''}`,
          ...head('>', asked),
          ...head('<', answered),
        ]
          .filter(Boolean)
          .join('\n'),
      }),
    );
    return element('li', { className: isWrong(item) ? 'wrong' : '' }, el);
  }
  function draw(index) {
    current = index;
    const step = run.steps[index];
    rows.forEach((item, i) => {
      if (i === index) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
    const list = rows[index].parentElement;
    if (list) {
      const [box, inside] = [rows[index].getBoundingClientRect(), list.getBoundingClientRect()];
      if (box.top < inside.top) list.scrollTop += box.top - inside.top - 8;
      else if (box.bottom > inside.bottom) list.scrollTop += box.bottom - inside.bottom + 8;
    }
    before.set(step.before, step.press);
    after.set(step.after);
    const { came, left } = screenChanges(run, step);
    const words = (screen) => (run.screens[screen]?.words || []).map((line) => row(line[4], ''));
    const checks = run.checks.filter((check) => check.after === index);
    const long = Date.parse(step.endedAt) - Date.parse(step.startedAt);
    details.replaceChildren(
      element(
        'div',
        { className: 'about' },
        element('h2', { textContent: step.say }),
        element('p', {
          className: step.ok ? 'right' : 'wrong',
          textContent: step.ok ? 'It worked' : step.problem || 'It did not work',
        }),
        element('p', {
          className: 'quiet',
          textContent: [`Step ${index + 1} of ${run.steps.length}`, long >= 0 && sayTime(long)]
            .filter(Boolean)
            .join(' · '),
        }),
      ),
      ...[
        group('Requests', step.requests.map(requestRow), {
          empty: 'The app asked other servers for nothing.',
        }),
        group(
          'Console',
          step.messages.map(({ kind, text }) =>
            row(text, kind, '', kind === 'error' ? 'wrong said-text' : 'said-text'),
          ),
          { empty: 'The app wrote nothing.' },
        ),
        group(
          'Stored data',
          step.stored.map((item) =>
            row(
              item.name,
              sayStored(item).replace(`${item.area}: ${item.name} `, item.area + ', '),
              { added: '+', removed: '−', changed: '±' }[item.kind],
            ),
          ),
          { empty: 'Nothing changed.' },
        ),
        group('Came and went on the screen', [
          ...came.map((text) => row(text, '', '+')),
          ...left.map((text) => row(text, '', '−')),
        ]),
        ...checks.map(({ kind, lines }) =>
          group(
            kind + ' check',
            lines.map((text) => row(text, '')),
            { empty: 'Nothing was found.' },
          ),
        ),
        group('VoiceOver, before', words(step.before), { open: false }),
        group('VoiceOver, after', words(step.after), { open: false }),
      ].filter(Boolean),
    );
  }
  function choose(index, how) {
    pause();
    if (index < 0 || index >= run.steps.length) return;
    draw(index);
    move(model ? placeOf(model, index) : 0, false);
    if (how !== 'first') chosen?.(index);
  }
  function key(way) {
    if (!model) return choose(current + way);
    const next = momentAt(model, nextMark(model, at, way)).step;
    choose(next === current ? current + way : next);
  }
  addEventListener(
    'keydown',
    (event) => {
      const way = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!way || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target !== track && event.target.closest?.('input,textarea,dialog')) return;
      event.preventDefault();
      key(way);
    },
    { signal: stop.signal },
  );

  const when = new Date(run.startedAt);
  const facts = [
    run.app,
    run.by === 'agent' ? 'Your agent' : 'Replay',
    new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(when),
    run.phone,
  ];
  const builds = [
    run.source?.commit && `${run.source.repo} at ${run.source.commit.slice(0, 7)}`,
    run.site?.commit &&
      `AppPath at ${run.site.commit.slice(0, 7)}${run.site.changed ? ', with later edits' : ''}`,
  ].filter(Boolean);
  root.replaceChildren(
    element(
      'header',
      { className: 'top' },
      back && button('back', '‹ Runs', back, { className: 'plain' }),
      element(
        'div',
        { className: 'name' },
        element('h1', { textContent: run.title || run.view }),
        element('p', { textContent: facts.filter(Boolean).join(' · ') }),
      ),
      said,
      save && button('save', 'Save as one file', save),
      button('copy', 'Copy for your agent', () => copyText(forAgent(run, current), told)),
      button('make-issue', 'Issue for GitHub…', () => issueBox(run, told)),
    ),
    element(
      'div',
      { className: 'parts' },
      element(
        'nav',
        { ariaLabel: 'Steps' },
        element('p', {
          className: failed < 0 ? 'right' : 'wrong',
          textContent: sayFacts(run) + (run.endedAt ? '' : ', not finished'),
        }),
        element('ol', {}, ...rows),
        ...[...builds, ...run.notes].map((textContent) => element('p', { className: 'quiet', textContent })),
      ),
      element(
        'section',
        { ariaLabel: 'Screens' },
        element('div', { className: 'screens' }, before.el, after.el),
        element(
          'div',
          { className: 'track' },
          !!model && play,
          !!model && element('div', { className: 'line' }, track, marks),
          !!model && time,
          failed >= 0 &&
            button('first-failure', 'First failure', () => choose(failed), { className: 'button wrong' }),
        ),
      ),
      details,
    ),
  );
  if (run.steps.length)
    choose(first >= 1 && first <= run.steps.length ? first - 1 : Math.max(0, failed), 'first');
  return {
    step: () => current,
    close() {
      pause();
      clearTimeout(quiet);
      stop.abort();
      root.replaceChildren();
    },
  };
}
