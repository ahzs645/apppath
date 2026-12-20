import { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { zipSync, strToU8 } from 'fflate';
import {
  Play,
  Plus,
  Check,
  Download,
  PanelLeft,
  ChevronDown,
  ChevronsUpDown,
  ChevronRight,
  ChevronLeft,
  GitBranch,
  Smartphone,
  FileArchive,
  FileCode,
  Timer,
  Sun,
  Unplug,
  MapPinned,
  Layers3,
  Monitor,
  Columns3,
} from 'lucide-react';
import { Dialog, IconButton, download, src } from './common.jsx';
import { renderers } from './renderers.jsx';
import { Recorder } from './recorder.jsx';

import { Connections } from './connections.jsx';
import { profiles } from '../profiles.js';
import { groupFor } from './compare.jsx';

const {
  reviews: initial,
  engines,
  renderer,
  links,
  initialStep,
} = JSON.parse(document.querySelector('#data').textContent);

function exportReview(review, renderer, zip, peers, initialStep) {
  const { doc, images, ...meta } = review;
  if (zip) {
    const files = {
      'journey.json': strToU8(JSON.stringify(doc, null, 2)),
      'app.json': strToU8(JSON.stringify(meta, null, 2)),
    };
    for (const [path, image] of Object.entries(images)) {
      files[path] = Uint8Array.from(atob(image.split(',')[1]), (c) => c.charCodeAt(0));
    }
    download(doc.id + '.zip', zipSync(files, { level: 0 }), 'application/zip');
  } else {
    const data = document.querySelector('#data').cloneNode(false);
    data.textContent = JSON.stringify({
      reviews: [review, ...peers.filter((r) => r !== review)],
      renderer,
      initialStep,
    }).replaceAll('<', '\\u003c');
    const html =
      '<!doctype html><html lang="en">' +
      document.head.outerHTML +
      '<body><div id="root"></div>' +
      data.outerHTML +
      document.querySelector('#client').outerHTML +
      '</body></html>';
    download(doc.id + '.html', html, 'text/html');
  }
}

function Menu({ label, button, children, className = '' }) {
  const [show, setShow] = useState(false);
  const ref = useRef();
  useEffect(() => {
    if (!show) return;
    const outside = (e) => {
      if (e.key === 'Escape' || !ref.current.contains(e.target)) setShow(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', outside);
    };
  }, [show]);
  return (
    <div ref={ref} className={'menu ' + className}>
      <button aria-label={label} className="menu-button" aria-expanded={show} onClick={() => setShow(!show)}>
        {button}
      </button>
      {show && (
        <div className="popup" onClick={() => setShow(false)}>
          {children}
        </div>
      )}
    </div>
  );
}

function Logo() {
  return (
    <div className="logo">
      <svg viewBox="0 0 34 34" width="32" height="32" fill="none" aria-hidden="true">
        <rect width="34" height="34" rx="10" fill="#6b50ec" />
        <path
          d="M10 24V13a3 3 0 0 1 3-3h7m-6 14 9-9"
          stroke="white"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <circle cx="23" cy="10" r="3.2" stroke="white" strokeWidth="2.4" />
        <circle cx="10" cy="24" r="4" fill="white" />
      </svg>
      AppPath
    </div>
  );
}

function Presentation({ review, start, close }) {
  const { doc } = review;
  const groups = [doc.graph, ...doc.branches];
  const [id, select] = useState(start);
  const route = groups.find((group) => group.nodes.some((n) => n.id === id));
  const i = route.nodes.findIndex((n) => n.id === id);
  const node = route.nodes[i],
    prev = route.nodes[i - 1]?.id || route.from,
    next = route.nodes[i + 1];
  const { width, height, provenance } = doc.screens[node.screen].variants.light;
  useEffect(() => {
    const keys = (e) => {
      if (e.key === 'ArrowLeft' && prev) select(prev);
      if (e.key === 'ArrowRight' && next) select(next.id);
    };
    document.addEventListener('keydown', keys);
    return () => document.removeEventListener('keydown', keys);
  }, [prev, next]);
  return (
    <Dialog title="Present journey" className={'presentation ' + review.platform} close={close}>
      <img src={src(review, node)} alt={node.title} />
      <div className="details">
        <small>{route.title || doc.title}</small>
        <h2>{node.title}</h2>
        <p>{node.state}</p>
        <div className="arrows">
          <IconButton
            label="Previous screen"
            icon={ChevronLeft}
            onClick={() => select(prev)}
            disabled={!prev}
          />
          <span>
            {i + 1} / {route.nodes.length}
          </span>
          <IconButton
            label="Next screen"
            icon={ChevronRight}
            onClick={() => select(next.id)}
            disabled={!next}
          />
        </div>
        {doc.branches
          .filter((b) => b.from === id)
          .map((b) => (
            <button className="branch-choice" key={b.id} onClick={() => select(b.nodes[0].id)}>
              <GitBranch size={16} />
              {b.title}
              <ChevronRight size={14} />
            </button>
          ))}
        {route.from && (
          <button className="branch-choice" onClick={() => select(route.from)}>
            Return to main flow
          </button>
        )}
        <dl>
          {[
            ['Device', review.device],
            ['Runtime', review.runtime],
            ['Image', width + ' × ' + height],
            ['Captured', new Date(provenance.captureDate).toLocaleDateString()],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <a download={doc.screens[node.screen].variants.light.src.split('/').pop()} href={src(review, node)}>
          <Download size={15} />
          Save screenshot
        </a>
      </div>
    </Dialog>
  );
}

function startingStep(group) {
  if (!group.some((item) => item.runtime.includes('OpenPeach')) || !group[0].project) return null;
  const shared = group[0].doc.graph.nodes.filter((n) => group.every((r) => r.doc.screens[n.id]));
  const id = (shared.find((n) => n.id === 'workspace') || shared[0])?.id;
  return id ? { id } : null;
}

function App() {
  const [reviews, setReviews] = useState(initial);
  const [review, select] = useState(() =>
    renderer && renderer !== 'compare' ? initial[0] : groupFor(initial, initial[0])[0],
  );
  const peers = groupFor(reviews, review);
  const grouped = peers.length > 1;
  const [view, setView] = useState(renderer || (grouped ? 'compare' : 'apppath'));
  const comparing = grouped && view === 'compare';
  const current = renderers.find((r) => r.id === view);
  const [expanded, setExpanded] = useState([]);
  const [side, setSide] = useState(window.innerWidth > 830);
  const [wide, setWide] = useState(false);
  const [focus, setFocus] = useState(() => (initialStep ? { id: initialStep } : startingStep(peers)));
  const [present, setPresent] = useState(null);
  const [record, setRecord] = useState(false);
  const [connections, setConnections] = useState(false);
  const { doc, device } = review;
  const hasSide = side && !wide;
  const platform = profiles[review.platform].label;
  const DeviceIcon = comparing ? Columns3 : review.platform === 'desktop-web' ? Monitor : Smartphone;
  useEffect(() => {
    const narrow = matchMedia('(max-width:830px)');
    const resize = () => setSide(!narrow.matches);
    narrow.addEventListener('change', resize);
    const escape = (e) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setWide(false);
    };
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('keydown', escape);
      narrow.removeEventListener('change', resize);
    };
  }, []);
  function toggle(id) {
    setExpanded(expanded.includes(id) ? expanded.filter((b) => b !== id) : [...expanded, id]);
  }
  function dismiss() {
    if (window.innerWidth <= 830) setSide(false);
  }
  function pick(item, all = reviews) {
    if (view === 'compare' && groupFor(all, item).length === 1) setView('apppath');
    select(item);
    setExpanded([]);
    setFocus(startingStep(groupFor(all, item)));
    setWide(false);
    dismiss();
  }
  function outline(node, branch) {
    return (
      <button
        key={node.id}
        className={'row ' + (focus?.id === node.id ? 'selected' : '')}
        onClick={() => {
          setFocus({ id: node.id, branch });
          dismiss();
        }}
      >
        <img src={src(review, node)} alt="" />
        <span>
          <strong>{node.title}</strong>
          <small>{node.state}</small>
        </span>
      </button>
    );
  }
  const total = Object.keys(doc.screens).length;
  return (
    <div className={'shell' + (wide ? ' wide' : '')}>
      {hasSide && (
        <>
          <div className="scrim" onClick={dismiss} />
          <aside>
            <div className="brand">
              <Logo />
              <IconButton icon={PanelLeft} label="Hide sidebar" onClick={() => setSide(false)} />
            </div>
            <div className="sidebar-scroll">
              <section className="journeys">
                <div className="section-title">
                  Journeys
                  {engines && <IconButton icon={Plus} label="New journey" onClick={() => setRecord(true)} />}
                </div>
                {reviews.map((item) => {
                  const group = groupFor(reviews, item);
                  if (group[0] !== item) return null;
                  const Icon =
                    item.project === 'pgmaps'
                      ? MapPinned
                      : item.project === 'tcger'
                        ? Layers3
                        : item.doc.id === 'daylight'
                          ? Sun
                          : item.doc.id === 'focus'
                            ? Timer
                            : Smartphone;
                  return (
                    <button
                      className={'project' + (group.includes(review) ? ' selected' : '')}
                      key={item.doc.id}
                      onClick={() => {
                        pick(item);
                        if (group.length > 1) setView('compare');
                      }}
                      title={item.doc.title + ' · ' + (item.runId || item.device)}
                    >
                      <span className={'app-icon ' + (item.project || item.doc.id)}>
                        <Icon size={17} />
                      </span>
                      <strong>{item.app}</strong>
                      <small>
                        {group.length > 1 ? group.length + ' views' : profiles[item.platform].label}
                      </small>
                    </button>
                  );
                })}
              </section>
              <section className="outline">
                <div className="section-title">
                  Flow outline<span>{total}</span>
                </div>
                {doc.graph.nodes.map((node) => outline(node))}
                {doc.branches.map((b) => (
                  <div className="outline-branch" key={b.id}>
                    <button aria-expanded={expanded.includes(b.id)} onClick={() => toggle(b.id)}>
                      <GitBranch size={16} />
                      <strong>{b.title}</strong>
                      <small>{b.nodes.length}</small>
                      {expanded.includes(b.id) ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                    </button>
                    {expanded.includes(b.id) && b.nodes.map((n) => outline(n, b.id))}
                  </div>
                ))}
              </section>
            </div>
            <footer>
              <div className="section-title">Renderer</div>
              <Menu
                className="renderer"
                label="Switch renderer"
                button={
                  <>
                    <current.icon size={17} />
                    <strong>{current.name}</strong>
                    <ChevronsUpDown size={15} />
                  </>
                }
              >
                {renderers.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => {
                      setView(r.id);
                      setExpanded([]);
                      if (r.id === 'compare') {
                        select(peers[0]);
                        setFocus(startingStep(peers));
                      } else setFocus(null);
                      dismiss();
                    }}
                  >
                    <r.icon size={16} />
                    {r.name}
                    {r === current && <Check size={15} />}
                  </button>
                ))}
              </Menu>
              <button className="source" onClick={() => setConnections(true)}>
                <Unplug size={15} /> Connections <ChevronRight size={14} />
              </button>
            </footer>
          </aside>
        </>
      )}
      <main>
        {!wide && (
          <header>
            <IconButton
              icon={PanelLeft}
              label="Show sidebar"
              className={hasSide ? 'mobile-only' : ''}
              onClick={() => setSide(true)}
            />
            <div className="heading">
              <h1>{doc.title}</h1>
              <div>
                <DeviceIcon size={14} />
                {comparing ? peers.length + ' viewports' : device}
                <i className="optional-meta" />
                <span className="optional-meta">
                  {comparing && new Set(peers.map((r) => r.runtime)).size > 1
                    ? 'Chromium + OpenPeach'
                    : review.platform.endsWith('-web') || comparing
                      ? review.runtime
                      : platform}
                </span>
                <i />
                {total} screen{total !== 1 && 's'}
                {doc.branches.length > 0 && (
                  <>
                    <i />
                    {doc.branches.length} branch{doc.branches.length > 1 && 'es'}
                  </>
                )}
              </div>
            </div>
            {grouped && (
              <Menu
                className="profile-select"
                label="Choose viewport"
                button={
                  <>
                    <DeviceIcon size={15} />
                    <span>{comparing ? 'All views' : platform}</span>
                    <ChevronDown size={14} />
                  </>
                }
              >
                <button
                  onClick={() => {
                    select(peers[0]);
                    setFocus(startingStep(peers));
                    setView('compare');
                  }}
                >
                  <Columns3 size={15} />
                  All views{comparing && <Check size={14} />}
                </button>
                {peers.map((item) => (
                  <button
                    key={item.doc.id}
                    onClick={() => {
                      select(item);
                      setFocus(null);
                      if (comparing) setView('apppath');
                    }}
                  >
                    {profiles[item.platform].label}
                    {item === review && !comparing && <Check size={14} />}
                  </button>
                ))}
              </Menu>
            )}
            <button
              className="present"
              aria-label="Present"
              onClick={() => setPresent(focus?.id || doc.graph.nodes[0].id)}
            >
              <Play size={15} />
              <span>Present</span>
            </button>
            <Menu
              className="export"
              label="Export"
              button={
                <>
                  <Download size={16} />
                  <span>Export</span>
                  <ChevronDown size={14} />
                </>
              }
            >
              <button onClick={() => exportReview(review, view, false, peers, focus?.id)}>
                <FileCode size={17} />
                Offline HTML
              </button>
              <button onClick={() => exportReview(review, view, true)}>
                <FileArchive size={17} />
                {grouped ? platform + ' JSON + images' : 'Journey JSON + images'}
              </button>
            </Menu>
          </header>
        )}
        <current.View
          key={doc.id}
          record={engines ? setRecord : undefined}
          inspect={(item, id) => setPresent({ item, id })}
          {...{
            review,
            peers,
            focus,
            setFocus,
            expanded,
            toggle,
            setExpanded,
            wide,
            setWide,
            open: setPresent,
          }}
        />
      </main>
      {present && (
        <Presentation
          review={present.item || review}
          start={present.id || present}
          close={() => setPresent(null)}
        />
      )}
      {connections && (
        <Connections
          engines={engines}
          links={links}
          close={() => setConnections(false)}
          record={(preset) => {
            setConnections(false);
            setRecord(preset);
          }}
          complete={(items) => {
            const all = [...items, ...reviews];
            setReviews(all);
            pick(groupFor(all, items[0])[0], all);
            setView(items.length > 1 ? 'compare' : 'apppath');
            setConnections(false);
          }}
        />
      )}
      {record && (
        <Recorder
          engines={engines}
          preset={record}
          close={() => setRecord(false)}
          saved={(item) => {
            setReviews([item, ...reviews]);
            pick(item);
            setRecord(false);
          }}
        />
      )}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
