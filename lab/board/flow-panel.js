// The part of the Record panel for workflows: ask an agent for them, paste its
// answer, or save a recording as one.
import { addWork } from './links.js';
import { flowOfRecording, removeFlow, requestFlows, savedFlows } from './flows.js';

const $ = (id) => document.getElementById(id);

export function createFlowPanel({ rows, link, changed, open, tell, folder, recording }) {
  let row;
  function draw(problems = []) {
    const own = new Set(savedFlows().map(({ name }) => name));
    const first = rows().filter((item) => item.links && item.app === row?.app && !item.parentId);
    $('flow-list').replaceChildren(
      ...first.map(({ id, group, own: mine }) => {
        const name = group.replace('Workflow: ', '');
        const item = document.createElement('li');
        const show = Object.assign(document.createElement('button'), { textContent: name });
        show.onclick = () => open(id);
        item.append(show);
        if (!mine || !own.has(name)) return item;
        const copy = Object.assign(document.createElement('button'), { textContent: 'Copy' });
        copy.setAttribute('aria-label', 'Copy ' + name + ' as text');
        copy.onclick = async () => {
          try {
            await navigator.clipboard.writeText(savedFlows().find((flow) => flow.name === name).text);
            tell('Copied as text');
          } catch {
            tell('The browser did not allow copying.');
          }
        };
        const remove = Object.assign(document.createElement('button'), { textContent: '×' });
        remove.setAttribute('aria-label', 'Remove ' + name);
        remove.onclick = () => {
          removeFlow(name);
          changed();
        };
        item.append(copy, remove);
        return item;
      }),
    );
    $('flow-none').hidden = !!first.length;
    $('flow-note').textContent = problems.join(' ');
  }
  $('flow-ask').onsubmit = async (event) => {
    event.preventDefault();
    const start = row.view || row;
    const text = requestFlows({
      app: start.app === 'Android' ? 'TCGer for Android' : start.app,
      view: start.id,
      title: start.title,
      idea: $('flow-idea').value,
      link: link(start),
      folder: folder(),
    });
    try {
      await navigator.clipboard.writeText(text);
      tell('Copied. Give it to your coding agent.');
    } catch {
      tell('The browser did not allow copying.');
    }
  };
  const add = (text) => {
    const { added, links, problems } = addWork(text);
    if (added.length || links.length) changed(added);
    draw(problems);
    return added.length || links.length;
  };
  $('flow-text').onsubmit = (event) => {
    event.preventDefault();
    if (add($('flow-answer').value)) $('flow-answer').value = '';
  };
  $('save-flow').onclick = () => {
    const { row: from, steps } = recording();
    const start = from.view || from;
    add(
      flowOfRecording([...(from.steps || []), ...steps], {
        name:
          start.title +
          ', recorded ' +
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }).replace(':', '.'),
        start: start.id,
        first: start.title.replaceAll(/[:\n]|->|→/g, ' '),
      }),
    );
  };
  return {
    draw,
    opened(next) {
      row = next;
      draw();
    },
  };
}
