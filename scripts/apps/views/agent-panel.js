// The Agent tab: what your coding agent does right now, and what it asks you.
// It is filled while AppPath runs on your own computer.
const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};
const took = (ms) => (ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(1) + ' s');
const clock = (time) =>
  new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });

/** What the line above the list says. */
export function stateOf(news, now = Date.now()) {
  const last = news?.log?.at(-1);
  if (!last) return { phase: 'none', words: 'No agent has used AppPath here yet.' };
  if (news.question) return { phase: 'asks', words: 'Waits for your answer' };
  // A program that was stopped leaves its last call open.
  if (last.ms === undefined && now - last.time < 150000) return { phase: 'works', words: last.words };
  return { phase: 'rests', words: 'Last used at ' + clock(last.time + (last.ms || 0)) };
}

export function createAgentPanel({ local, tell, openTab, openSettings, watch, watching, tab }) {
  let news, asked;
  $('agent-start').textContent = local
    ? 'Ask your coding agent to open a screen. What it does then comes here.'
    : 'This is the public site. An agent works with the AppPath that runs on your own computer, and then this tab lists what it does.';
  $('agent-connect').onclick = () => openSettings('agent');
  $('agent-watch').onclick = watch;

  async function answer(text) {
    const { id } = news.question;
    for (const el of $('agent-question').querySelectorAll('button,textarea')) el.disabled = true;
    try {
      const response = await fetch('/lab/hot/answer', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, text }),
      });
      if (!response.ok) throw Error(await response.text());
      if (news.question?.id === id) news = { ...news, question: undefined };
      tell('Your agent has your answer.');
    } catch (error) {
      tell('The answer was not sent. ' + (error.message || ''));
    }
    asked = undefined;
    draw();
  }
  function drawQuestion() {
    const question = news?.question;
    const box = $('agent-question');
    box.hidden = !question;
    tab.toggleAttribute('data-asks', !!question);
    // What you have begun to write stays.
    if (question?.id === asked) return;
    asked = question?.id;
    if (!question) return box.replaceChildren();
    const field = make('textarea', { rows: 2, placeholder: 'Write an answer' });
    field.setAttribute('aria-label', 'Your answer');
    const send = make('button', { type: 'button', className: 'primary', textContent: 'Send' });
    send.onclick = () => (field.value.trim() ? answer(field.value.trim()) : field.focus());
    field.onkeydown = (event) => {
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) send.click();
    };
    box.replaceChildren(
      make('h3', { textContent: 'Your agent asks' }),
      make('p', { textContent: question.text }),
      make(
        'div',
        { className: 'choices' },
        ...(question.choices || []).map((words) =>
          make('button', { type: 'button', textContent: words, onclick: () => answer(words) }),
        ),
      ),
      field,
      send,
    );
    tell('Your agent has a question.', 20000, 'Answer', () => openTab('agent'));
  }
  function draw() {
    drawQuestion();
    const { phase, words } = stateOf(news);
    $('agent-state').dataset.phase = phase;
    $('agent-state').textContent = words;
    $('agent-watch').hidden = phase === 'none' || !news.view || watching();
    $('agent-none').hidden = phase !== 'none';
    $('agent-runs').hidden = phase === 'none';
    $('agent-calls').replaceChildren(
      ...(news?.log || []).toReversed().map(({ words, time, ms, problem }) => {
        const row = make(
          'li',
          {},
          make('b', { textContent: words }),
          make('small', { textContent: clock(time) + (ms === undefined ? '' : ' · ' + took(ms)) }),
          ...(problem ? [make('p', { textContent: problem })] : []),
        );
        if (problem) row.dataset.failed = '';
        return row;
      }),
    );
  }
  draw();
  setInterval(() => news && draw(), 30000);
  return {
    draw,
    heard(next) {
      news = next;
      draw();
    },
  };
}
