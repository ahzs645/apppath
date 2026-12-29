const $ = (id) => document.getElementById(id);
function el(parent, tag, text) {
  const child = document.createElement(tag);
  child.textContent = text ?? '';
  parent.append(child);
  return child;
}
const links = {
  canvas: ['Open TCGer in UIKitWeb', '../../AppPath-Views.html#uikit-home'],
  openpeach: ['OpenPeach previews', '../../legacy.html'],
  dom: ['SwiftUI DOM', '../dom/'],
  crossswift: ['SwiftUI browser sample', '../cross/'],
  websim: ['Objective-C sample', '../objc/'],
  wasmany: ['Run Records.ipa', '../wasmany/'],
};
async function read(name) {
  const res = await fetch(name + '.json');
  if (!res.ok) throw Error(name + ' unavailable');
  return res.json();
}

try {
  const [probes, wasm, linux, projects, more, release] = await Promise.all(
    ['probes', 'wasm', 'linux', 'projects', 'additional', 'release-imports'].map(read),
  );
  const names = Object.keys(release.imports);
  const available = names.filter((name) => release.imports[name] === 'ok');
  $('import-summary').textContent = available.length + ' of ' + names.length + ' imports passed';
  $('available').textContent = available.join(', ');
  $('unavailable').textContent = names.filter((name) => release.imports[name] === 'missing').join(', ');
  const byID = new Map(projects.map((item) => [item.id, item]));
  const projectsView = $('catalogue');
  const projectRows = projects.map((item) => {
    const card = el(projectsView, 'article');
    card.dataset.evidence = item.evidence;
    card.id = 'project-' + item.id;
    const meta = el(card, 'small', item.kind);
    el(meta, 'strong', item.evidence === 'review' ? 'Review only' : 'Tested locally');
    el(el(card, 'h3'), 'a', item.name).href = item.repo;
    el(card, 'p', item.surface);
    el(card, 'p', item.limits);
    const example = links[item.id];
    if (example) el(card, 'a', example[0]).href = example[1];
    return { card, item, key: [item.name, item.kind, item.surface, item.limits].join(' ').toLowerCase() };
  });
  function filter() {
    const words = $('query').value.toLowerCase().trim().split(/\s+/);
    let n = 0;
    for (const { card, item, key } of projectRows) {
      card.hidden =
        ($('evidence').value && $('evidence').value !== item.evidence) ||
        !words.every((word) => key.includes(word));
      if (!card.hidden) n++;
    }
    $('total').textContent = n + (n === 1 ? ' project' : ' projects');
    $('no-match').hidden = n !== 0;
  }
  function clear() {
    $('query').value = $('evidence').value = '';
    filter();
  }
  $('query').oninput = $('evidence').onchange = filter;
  $('clear').onclick = () => {
    clear();
    $('query').focus();
  };
  filter();

  const results = [
    ['UIKitWeb', 'canvas', wasm.UIKitWeb],
    ...Object.entries(more.targets).map(([name, t]) => [name, t.project, probes.map((p) => t.checks[p.key])]),
    ['OpenPeach', 'openpeach', wasm.OpenPeach],
    ['Swiftboard', 'swiftboard', wasm.Swiftboard],
    ['Piki', 'piki', linux.Piki.checks],
  ];
  const mode = $('mode'),
    left = $('left'),
    right = $('right');
  for (const select of [left, right]) {
    results.forEach(([name], i) => select.add(new Option(name, String(i))));
  }
  right.value = '1';
  if (matchMedia('(max-width:730px)').matches) mode.value = 'pair';
  const detail = $('detail');
  const matrix = $('matrix');
  let current = probes.findIndex((r) => r.key === 'layout');
  function draw(change) {
    const pair = mode.value === 'pair';
    right.hidden = left.hidden = !pair;
    if (left.value === right.value) {
      const other = change?.target === left ? right : left;
      other.value = String((Number(other.value) + 1) % results.length);
    }
    const chosen = pair ? [results[left.value], results[right.value]] : results;
    const head = matrix.tHead,
      body = matrix.tBodies[0];
    head.replaceChildren();
    body.replaceChildren();
    const header = el(head, 'tr');
    el(header, 'th', 'Swift example').scope = 'col';
    for (const [name, id, checks] of chosen) {
      const th = el(header, 'th');
      th.scope = 'col';
      const jump = el(th, 'a', name);
      jump.href = '#project-' + id;
      jump.onclick = clear;
      el(th, 'span', checks.filter((x) => x === 'ok').length + ' / ' + probes.length);
    }
    function select(index, scroll) {
      const { title, key, src } = probes[index];
      current = index;
      body.querySelector('[data-current]')?.removeAttribute('data-current');
      body.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
      body.rows[index].dataset.current = 'true';
      body.rows[index].querySelector('button').setAttribute('aria-pressed', 'true');
      detail.replaceChildren();
      el(detail, 'h3', title);
      el(detail, 'pre', src);
      const failed = chosen.filter(([, , checks]) => checks[index] !== 'ok');
      if (!failed.length) el(detail, 'p', 'All selected targets compiled this example.');
      for (const [name, , checks] of failed) {
        const item = el(detail, 'p');
        el(item, 'strong', name + ' · ');
        item.append(checks[index]);
      }
      if (key === 'layout')
        el(
          detail,
          'p',
          'On Linux, UIKitWeb produced [' +
            linux.UIKitWeb.frame.join(', ') +
            '] as requested. Piki produced [' +
            linux.Piki.frame.join(', ') +
            '].',
        );
      if (key === 'story')
        el(
          detail,
          'p',
          'UIKitWeb accepts the initializer but returns no initial scene. WasmAny can read some compiled storyboards.',
        );
      if (key === 'glass')
        el(
          detail,
          'p',
          'The glass API requires the iOS 26 target in isim. The browser preview uses backdrop filtering, a translucent rim and pressed states. Verify the final appearance on an iPhone.',
        );
      if (scroll) detail.scrollIntoView({ block: 'nearest' });
    }
    probes.forEach(({ title, key }, i) => {
      const row = el(body, 'tr');
      row.dataset.probe = key;
      const button = el(el(row, 'td'), 'button', title);
      button.setAttribute('aria-controls', 'detail');
      button.setAttribute('aria-pressed', 'false');
      for (const [name, , checks] of chosen) {
        const success = checks[i] === 'ok';
        const cell = el(row, 'td', success ? 'Pass' : 'Error');
        if (!success) cell.className = 'fail';
        cell.title = name + ' · ' + (success ? 'Compiled' : checks[i]);
      }
      row.onclick = () => select(i, true);
    });
    select(current, false);
    matrix.parentElement.scrollLeft = 0;
  }
  mode.onchange = left.onchange = right.onchange = draw;
  draw();

  for (const { project, buttonCalls, onEditingEvent, navigation, tabMethods } of more.actions) {
    const row = el($('actions').tBodies[0], 'tr');
    const name = project === 'canvas' ? 'UIKitWeb' : byID.get(project).name;
    const jump = el(el(row, 'td'), 'a', name);
    jump.href = '#project-' + project;
    jump.onclick = clear;
    for (const [value, expected] of [
      [buttonCalls, 2],
      [onEditingEvent, 1],
      [navigation, 1],
    ]) {
      const cell = el(row, 'td', value + ' / ' + expected);
      if (value !== expected) cell.className = 'fail';
    }
    const tabs = el(row, 'td', tabMethods === 'ok' ? 'Compiled' : 'Missing APIs');
    if (tabMethods !== 'ok') {
      tabs.className = 'fail';
      tabs.title = tabMethods;
    }
  }
  if (location.hash.startsWith('#project-')) $(location.hash.slice(1))?.scrollIntoView({ block: 'center' });
} catch (error) {
  $('load-error').hidden = false;
  console.error(error);
}
