import { Compare } from './compare.jsx';
import { Fragment, useRef, useState, useLayoutEffect, useEffect } from 'react';
import {
  Columns3,
  Workflow,
  Minus,
  Plus,
  Hand,
  MousePointer2,
  Scan,
  GitBranch,
  ChevronDown,
  ChevronRight,
  Layers,
  Pointer,
  Network,
  LayoutGrid,
  Maximize,
  Minimize,
  ArrowRight,
} from 'lucide-react';
import 'ui-journey-review/viewer';
import { IconButton, Phone } from './common.jsx';

function Offloop({ review, focus }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const doc = structuredClone(review.doc);
    for (const screen of Object.values(doc.screens)) {
      for (const variant of Object.values(screen.variants)) variant.src = review.images[variant.src];
    }
    ref.current.data = doc;
  }, [review]);
  useEffect(() => {
    if (focus) {
      if (focus.branch) ref.current.expandBranch(focus.branch);
      ref.current.focusNode(focus.id);
    }
  }, [focus]);
  return <ui-journey-review ref={ref} theme="light" />;
}

const W = 236,
  GAP = 142,
  PITCH = W + GAP,
  HEADER = 40;
const clamp = (n) => Math.max(0.06, Math.min(n, 2.6));
const number = (i) => String(i + 1).padStart(2, '0');

function geometry(doc, expanded) {
  let width = 0,
    height = 0;
  const cards = [],
    triggers = [],
    links = [];
  function row(nodes, left, top, prefix = '') {
    nodes.forEach((node, i) => {
      const v = doc.screens[node.screen].variants.light;
      const h = HEADER + ((W - 12) * v.height) / v.width + 12;
      const x = left + i * PITCH;
      cards.push({ node, x, y: top, h, index: prefix + number(i) });
      if (i) links.push({ x: x - GAP, y: top + (h + HEADER) / 2, label: node.state });
      width = Math.max(width, x + W);
      height = Math.max(height, top + h);
    });
  }
  row(doc.graph.nodes, 0, 0);
  const bottom = height;
  const offsets = new Map();
  for (const branch of doc.branches || []) {
    const { x, h } = cards.find((c) => c.node.id === branch.from);
    const y = offsets.get(x) ?? bottom;
    triggers.push({ x, y, h, branch });
    offsets.set(x, y + 52);
    height = Math.max(y + 72, height);
  }
  for (const { branch, x } of triggers) {
    if (expanded.includes(branch.id)) row(branch.nodes, x, height + 40, 'B');
  }
  return { cards, triggers, links, width, height };
}

function Canvas({ review, open, focus, expanded, toggle }) {
  const stage = useRef(),
    drag = useRef();
  const [view, setView] = useState({ x: 0, y: 0, z: 1 });
  const [pan, setPan] = useState(false);
  const [dragging, setDragging] = useState(false);
  const { cards, triggers, links, width, height } = geometry(review.doc, expanded);
  function fit() {
    const { clientWidth: w, clientHeight: h } = stage.current;
    const z = clamp(Math.min(1.23, (w - Math.min(110, w * 0.1)) / width, (h - 40) / height));
    setView({ x: (w - width * z) / 2, y: (h - height * z) / 2, z });
  }
  useLayoutEffect(() => {
    const observer = new ResizeObserver(fit);
    observer.observe(stage.current);
    fit();
    return () => observer.disconnect();
  }, [width, height]);
  useLayoutEffect(() => {
    if (!focus) return;
    const card = cards.find((c) => c.node.id === focus.id);
    if (!card) return;
    const { clientWidth: w, clientHeight: h } = stage.current;
    const z = clamp(Math.min(1.32, (w - 40) / W, (h - 36) / card.h));
    setView({ x: w / 2 - (card.x + W / 2) * z, y: h / 2 - (card.y + card.h / 2) * z, z });
  }, [focus]);

  function zoom(factor, cx = stage.current.clientWidth / 2, cy = stage.current.clientHeight / 2) {
    setView((v) => {
      const z = clamp(v.z * factor);
      return { x: cx + ((v.x - cx) * z) / v.z, y: cy + ((v.y - cy) * z) / v.z, z };
    });
  }
  useEffect(() => {
    const el = stage.current.parentElement;
    const wheel = (e) => {
      e.preventDefault();
      const r = stage.current.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY * 0.002), e.clientX - r.x, e.clientY - r.y);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  function start(e) {
    if (e.button > 1 || (e.target.closest('button') && !pan && e.pointerType !== 'touch')) return;
    drag.current = { x: e.clientX, y: e.clientY, view };
  }
  function move(e) {
    if (!drag.current || !e.buttons) return;
    const { x, y, view: old } = drag.current;
    if (Math.hypot(e.clientX - x, e.clientY - y) < 4) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    setView({ ...old, x: old.x + e.clientX - x, y: old.y + e.clientY - y });
  }
  function end() {
    drag.current = null;
    setDragging(false);
  }

  return (
    <>
      <div
        className={'stage' + (pan ? ' hand' : '') + (dragging ? ' moving' : '')}
        ref={stage}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <div
          className="world"
          style={{ transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.z + ')' }}
        >
          {links.map(({ x, y, label }, i) => (
            <div className="link" key={i} style={{ left: x, top: y, width: GAP }}>
              <ArrowRight size={17} />
              <span title={label}>
                <Pointer size={14} />
                {label}
              </span>
            </div>
          ))}
          {triggers.map(({ x, y, h, branch: b }) => (
            <div className="trigger" key={b.id} style={{ left: x, top: y + 28, width: W }}>
              <i style={{ height: y + 28 - h }} />
              <button onClick={() => toggle(b.id)} aria-expanded={expanded.includes(b.id)}>
                <GitBranch size={15} />
                <span>{b.title}</span>
                {expanded.includes(b.id) ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
              </button>
              {expanded.includes(b.id) && <i className="down" />}
            </div>
          ))}
          {cards.map(({ node, x, y, index }) => (
            <button
              className="card"
              style={{ left: x, top: y, width: W }}
              key={node.id}
              onClick={() => open(node.id)}
              title={'Inspect ' + node.title}
            >
              <div className="card-title">
                <b>{index}</b>
                <span>{node.title}</span>
              </div>
              <Phone review={review} node={node} />
            </button>
          ))}
        </div>
      </div>
      <div className="zoom tools">
        <IconButton icon={MousePointer2} active={!pan} label="Select" onClick={() => setPan(false)} />
        <IconButton icon={Hand} active={pan} label="Pan" onClick={() => setPan(true)} />
        <i />
        <IconButton icon={Minus} label="Zoom out" onClick={() => zoom(0.8)} />
        <button className="percent" title="Reset to 100%" onClick={() => zoom(1 / view.z)}>
          {Math.round(view.z * 100)}%
        </button>
        <IconButton icon={Plus} label="Zoom in" onClick={() => zoom(1.25)} />
        <i />
        <IconButton icon={Scan} label="Fit to view" onClick={fit} />
      </div>
    </>
  );
}

function VerticalFlow({ review, open, focus, expanded, toggle }) {
  const list = useRef();
  useEffect(() => {
    if (focus) list.current.querySelector('[data-id="' + focus.id + '"]')?.scrollIntoView({ block: 'start' });
  }, [focus]);
  function screen(node, i, prefix = '') {
    return (
      <Fragment key={node.id}>
        {(i > 0 || prefix) && (
          <div className="transition">
            <Pointer size={14} />
            {node.state}
          </div>
        )}
        <button className="card" data-id={node.id} onClick={() => open(node.id)}>
          <div className="card-title">
            <b>
              {prefix}
              {number(i)}
            </b>
            <span>{node.title}</span>
          </div>
          <Phone review={review} node={node} />
        </button>
      </Fragment>
    );
  }
  return (
    <div className="vertical" ref={list}>
      {review.doc.graph.nodes.map((node, i) => (
        <Fragment key={node.id}>
          {screen(node, i)}
          {review.doc.branches
            .filter((b) => b.from === node.id)
            .map((b) => (
              <div key={b.id} className="vertical-branch">
                <button
                  className="branch-choice"
                  onClick={() => toggle(b.id)}
                  aria-expanded={expanded.includes(b.id)}
                >
                  <GitBranch size={16} />
                  {b.title}
                  {expanded.includes(b.id) ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                </button>
                {expanded.includes(b.id) && b.nodes.map((n, j) => screen(n, j, 'B'))}
              </div>
            ))}
        </Fragment>
      ))}
    </div>
  );
}

function Gallery({ review, open }) {
  return (
    <div className="gallery">
      {[review.doc.graph, ...review.doc.branches].map((group, g) => (
        <section key={g}>
          <h3>{group.title || 'Main flow'}</h3>
          <div>
            {group.nodes.map((node) => (
              <button key={node.id} onClick={() => open(node.id)}>
                <Phone review={review} node={node} />
                {node.title}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function AppPath(props) {
  const [vertical, setVertical] = useState(window.innerWidth <= 620);
  useEffect(() => {
    const media = matchMedia('(max-width: 620px)');
    const change = () => setVertical(media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  const [grid, setGrid] = useState(false);
  const { wide, setWide, expanded, setExpanded, review } = props;
  useEffect(() => {
    if (props.focus) setGrid(false);
  }, [props.focus]);
  return (
    <div className="board">
      <div className="board-top">
        <div className="switch tools">
          {[
            [false, Workflow, 'Flow'],
            [true, LayoutGrid, 'Gallery'],
          ].map(([mode, Icon, name]) => (
            <button key={name} className={mode === grid ? 'chosen' : ''} onClick={() => setGrid(mode)}>
              <Icon size={15} />
              {name}
            </button>
          ))}
        </div>
        <div className="board-actions">
          {!grid && review.doc.branches.length > 0 && (
            <button
              className="quiet"
              onClick={() => setExpanded(expanded.length ? [] : review.doc.branches.map((b) => b.id))}
            >
              <GitBranch size={15} />
              {expanded.length ? 'Collapse' : 'Expand'} branches
            </button>
          )}
          <IconButton
            label={wide ? 'Exit focus mode' : 'Focus mode'}
            icon={wide ? Minimize : Maximize}
            onClick={() => setWide(!wide)}
          />
        </div>
      </div>
      {grid ? <Gallery {...props} /> : vertical ? <VerticalFlow {...props} /> : <Canvas {...props} />}
    </div>
  );
}

// All renderers consume the same validated Journey v2 and local image map.
export const renderers = [
  { id: 'apppath', name: 'AppPath', icon: Layers, View: AppPath },
  { id: 'compare', name: 'Compare', icon: Columns3, View: Compare },
  { id: 'offloop', name: 'UI Journey Review', icon: Network, View: Offloop },
];
