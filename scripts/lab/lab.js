import apps from './apps.js';
import available from './available.js';
const gallery = 'pchelnikov/Liquid-Glass-Examples';
const all = {
  ...Object.fromEntries(
    apps.map((key) => {
      const [id, mode] = key.split('-'),
        tc = id === 'tcger',
        peach = mode === 'peach';
      const app = tc ? 'TCGer' : 'PGMaps';
      if (mode === 'ios')
        return [
          key,
          [
            'TCGer · iOS on UIKitWeb',
            'Compiled SwiftUI dashboard and binder views. Local cards, sample art and temporary edits.',
            'ahzs645/TCGer/blob/4a67a93699ebf881eafa8128bb114947e2b3d329/mobile-apps/ios/TCGer/TCGer/Views/DashboardView.swift',
            './tcger-ios/',
          ],
        ];
      return [
        key,
        [
          app + ' · ' + { peach: 'OpenPeach', web: 'RN Web', uikit: 'RN + UIKitWeb' }[mode],
          tc
            ? 'Mobile app · Choose Try demo for 12 cards or start a local library. No server sign-in.'
            : 'Mobile app · Explore Prince George, then try Maps or Saved. ' +
              (peach ? 'Map updates in snapshots.' : 'Pan and zoom the live map.'),
          'ahzs645/' +
            app +
            '/blob/' +
            (tc ? '4a67a93699ebf881eafa8128bb114947e2b3d329' : '3e16038e0cd08efbf9a606e65b53349031cad7f9') +
            '/apps/mobile/src/App.tsx',
          './' + key + '/' + (peach ? '?embed' : ''),
        ],
      ];
    }),
  ),

  wasmany: [
    'WasmAny · ARM64',
    'WasmAny runs Records.ipa in a worker. AppPath draws the guest’s live UIKit tree with browser controls.',
    'felix021/wasmany/tree/4e0d40506dbe38a52ea7e83beb7a044ce7b24a46/pkg/ios',
  ],
  objc: [
    'Web Sim · ARM64',
    'Compiled Objective-C UIKit sample. Web Sim executes the code and AppPath adds glass styling to its buttons.',
    'nearbycoder/web-sim/tree/main/runtime/ios',
  ],
  gallery: [
    'SwiftUI · Gallery',
    'Six gallery examples compiled for the DOM. Compare Variants with the reference, then try Tint.',
    gallery,
  ],
  paint: [
    'Web Sim · Paint',
    'Web Sim’s glass painter with HTML controls. AppPath supplies sample state, no IPA loaded.',
    'nearbycoder/web-sim/blob/main/web/paint.ts',
  ],
  dom: [
    'SwiftUI · DOM',
    'Embedded Swift → HTML. Try the glass buttons over the gradient.',
    'Vitorsilveira31/SwiftUIWeb',
  ],
  canvas: [
    'SwiftUI · Canvas',
    'Swift → Canvas. Uses ZStack for button hit testing. Check the tint and contrast.',
    'iamcgn/swiftui-web',
  ],
  uikit: [
    'UIKitWeb · Swift sample',
    'Programmatic UIKit with the gallery’s regular and clear surfaces adapted for UIKitWeb.',
    'iamcgn/swiftui-web/tree/main/Packages/UIKitWeb',
  ],
  cross: [
    'CrossSwift · HTML',
    'Compiled Xcode project fixture. Standard controls only. Glass styles omitted.',
    'crossswift/crossswift',
  ],
  tcger: [
    'Preview · TCGer',
    'SwiftUI preview. Open Favorites Binder → Charizard ex → add a copy. The scanner is simulated.',
    'ahzs645/apppath/blob/main/scripts/pages/Preview.swift',
    '../tcger/?embed',
  ],
  pgmaps: [
    'Preview · PGMaps',
    'React Native preview. Switch to Transit, tap the map and save a stop. Local map and fixed position.',
    'ahzs645/apppath/blob/main/scripts/pages/Field.jsx',
    '../pgmaps/?embed',
  ],
  ...Object.fromEntries(
    [
      'glass-variants',
      'glass-container',
      'background-contrast',
      'light-dark',
      'coretext-lettering',
      'catalog',
    ].map((key) => [
      key,
      [
        'Reference · ' + key.replaceAll('-', ' '),
        'Static screenshot from Michael Pchelnikov’s Liquid Glass Examples. No interaction.',
        gallery,
        './references/' + key + '.png',
      ],
    ]),
  ),
};
const keys = [...new Set([...apps, ...available, ...Object.keys(all).filter((k) => all[k][3])])];
const make = (side) => {
  const node = document.querySelector('template').content.firstElementChild.cloneNode(true);
  node.querySelector('.side').textContent = side;
  const select = node.querySelector('select');
  select.setAttribute('aria-label', 'Renderer ' + side);
  for (const key of keys) select.add(new Option(all[key][0], key));
  const viewport = node.querySelector('.viewport');
  const stage = node.querySelector('.stage');
  function fit() {
    const scale = Math.min(1, (stage.clientWidth - 20) / 402, Math.max(0.65, (innerHeight - 200) / 874));
    viewport.style.width = 402 * scale + 'px';
    viewport.style.height = 874 * scale + 'px';
    if (viewport.firstChild?.tagName === 'IFRAME')
      viewport.firstChild.style.transform = 'scale(' + scale + ')';
  }
  new ResizeObserver(fit).observe(stage);
  addEventListener('resize', fit);
  const tools = node.querySelector('.tune');
  function tune() {
    const target = viewport.querySelector('iframe');
    target?.contentWindow?.setPaintStyle?.(
      tools.querySelector('select').value,
      Number(tools.querySelector('input').value),
    );
  }
  tools.oninput = tune;
  function render(key) {
    tools.hidden = key !== 'paint';
    tools.querySelector('input').value = 23;
    tools.querySelector('select').value = 'original';
    select.value = key;
    const [label, note, source, url = './' + key + '/'] = all[key];
    node.querySelector('p').textContent = note;
    node.querySelector('.source').href = 'https://github.com/' + source;
    node.querySelector('.launch').href = apps.includes(key) ? url : url.replace('?embed', '');
    const isImage = url.endsWith('.png');
    const item = document.createElement(isImage ? 'img' : 'iframe');
    item.title = label;
    if (isImage) {
      item.alt = label;
      item.style.cssText = 'width:100%;height:100%;object-fit:contain';
    }
    item.src = url;
    viewport.replaceChildren(item);
    fit();
  }
  select.onchange = () => {
    render(select.value);
    sync();
  };
  node.querySelector('button').onclick = () => render(select.value);
  document.querySelector('.grid').append(node);
  return { render, select };
};
const panes = ['A', 'B'].map(make);

const presets = [
  ['UIKitWeb', 'tcger-ios', 'pgmaps-uikit'],
  ['TCGer', 'tcger-ios', 'tcger-uikit'],
  ['RN + UIKitWeb', 'tcger-uikit', 'pgmaps-uikit'],
  ['PGMaps', 'pgmaps-uikit', 'pgmaps-web'],
  ['RN Web', 'tcger-web', 'pgmaps-web'],
  ['OpenPeach', 'tcger-peach', 'pgmaps-peach'],
  ['Gallery', 'gallery', 'glass-variants'],
  ['Painter', 'paint', 'glass-variants'],
  ['SwiftUI', 'dom', 'canvas'],
  ['UIKit', 'canvas', 'uikit'],
  ['ARM64', 'uikit', 'objc'],
  ['Web Sim vs WasmAny', 'objc', 'wasmany'],
  ['Glass reference', 'glass-variants', 'uikit'],
  ['App previews', 'tcger', 'pgmaps'],
];
function sync() {
  const value = panes.map((p) => p.select.value).join('/');
  history.replaceState(null, '', '#' + value);
  for (const b of document.querySelectorAll('#pairs button'))
    b.setAttribute('aria-pressed', b.dataset.pair === value);
}
function show(keys) {
  panes.forEach((p, i) => p.render(keys[i]));
  sync();
}
for (const [label, a, b] of presets) {
  if (!keys.includes(a) || !keys.includes(b)) continue;
  const button = document.createElement('button');
  button.textContent = label;
  button.dataset.pair = a + '/' + b;
  button.onclick = () => show([a, b]);
  document.querySelector('#pairs').append(button);
}
function start() {
  const pair = location.hash.slice(1).split('/');
  show(pair.length === 2 && pair.every((k) => keys.includes(k)) ? pair : keys.slice(0, 2));
}
document.querySelector('#reset').onclick = start;
addEventListener('hashchange', start);
start();
import catalog from './catalog.js';
for (const example of catalog) {
  const link = document.createElement('a');
  link.href =
    'https://github.com/' +
    gallery +
    '/blob/07ef7a2ca5e1d361a41dc14a076f9f8a2b6ec0bc/LiquidGlassGallery/Examples/' +
    example.name +
    '.swift';
  link.textContent = example.title;
  link.target = '_blank';
  link.rel = 'noopener';
  const row = document.createElement('div');
  row.append(link);
  if (example.result) {
    const result = document.createElement('p');
    result.style.cssText = 'font-size:12px;overflow-wrap:anywhere;margin:4px 0';
    if (example.result === 'pass') {
      result.textContent = 'Type check passed';
      result.style.color = 'var(--ok)';
    } else result.textContent = example.result;
    row.append(result);
  }
  document.querySelector('#catalog').append(row);
}
