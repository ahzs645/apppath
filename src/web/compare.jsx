import { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Smartphone, Monitor, Maximize2, Play } from 'lucide-react';
import { IconButton, Phone } from './common.jsx';
import { profiles } from '../profiles.js';

export function groupFor(reviews, review) {
  if (!review.runId) return [review];
  const order = ['iphone-web', 'pixel-web', 'desktop-web', 'ios', 'android'];
  return reviews
    .filter((r) => r.project === review.project && r.runId === review.runId && r.app === review.app)
    .sort((a, b) => order.indexOf(a.platform) - order.indexOf(b.platform));
}

function screens(review) {
  return [review.doc.graph, ...review.doc.branches].flatMap((g) => g.nodes);
}

export function Compare({ review, peers, focus, setFocus, inspect, record }) {
  const nodes = screens(review);
  const paired = peers.length > 1;
  const [scope, setScope] = useState('all');
  const mixed =
    peers.some((r) => r.platform.endsWith('-web')) && peers.some((r) => !r.platform.endsWith('-web'));
  const [second, setSecond] = useState(nodes[1]?.id || nodes[0].id);
  const i = Math.max(
    0,
    nodes.findIndex((n) => n.id === focus?.id),
  );
  const node = nodes[i];
  const available = peers.filter((r) => r.doc.screens[node.id]);
  const native = available.some((r) => !r.platform.endsWith('-web'));
  const visibleScope = mixed ? (native ? scope : 'web') : 'all';
  const entries = paired
    ? available
        .filter((r) => visibleScope === 'all' || r.platform.endsWith('-web') === (visibleScope === 'web'))
        .map((item) => [item, screens(item).find((n) => n.id === node.id)])
    : [
        [review, node],
        [review, nodes.find((n) => n.id === second)],
      ];
  const move = (index) => {
    if (nodes[index])
      setFocus({
        id: nodes[index].id,
        branch: review.doc.branches.find((b) => b.nodes.includes(nodes[index]))?.id,
      });
  };
  useEffect(() => {
    const keydown = (e) => {
      if (document.querySelector('dialog[open]') || e.target.closest('input, select, textarea')) return;
      if (e.key === 'ArrowLeft') move(i - 1);
      if (e.key === 'ArrowRight') move(i + 1);
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [i, review]);
  return (
    <div className="compare">
      <div className="compare-nav">
        <div>
          <small>{mixed && !native ? 'Web only' : paired ? 'Compare viewports' : 'Compare screens'}</small>
          <h2>{node.title}</h2>
        </div>
        {mixed && (
          <div className="tools switch scope">
            {[
              ['all', 'All'],
              ['web', 'Web'],
              ['native', 'React Native'],
            ].map(([id, label]) => (
              <button
                key={id}
                className={visibleScope === id ? 'chosen' : ''}
                onClick={() => {
                  if (id !== 'web' && !native)
                    move(
                      nodes.findIndex((n) =>
                        peers.some((p) => !p.platform.endsWith('-web') && p.doc.screens[n.id]),
                      ),
                    );
                  setScope(id);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="tools">
          <IconButton icon={ChevronLeft} label="Previous step" disabled={!i} onClick={() => move(i - 1)} />
          <span>
            {i + 1} <em>/</em> {nodes.length}
          </span>
          <IconButton
            icon={ChevronRight}
            label="Next step"
            disabled={i === nodes.length - 1}
            onClick={() => move(i + 1)}
          />
        </div>
      </div>
      <div className="compare-stage">
        <div
          className={
            'compare-grid' +
            (entries.length >= 4 ? ' combined' : '') +
            (mixed && visibleScope === 'native' ? ' native-pair' : '')
          }
          style={{
            '--columns': entries.map(([r]) => (r.platform === 'desktop-web' ? '2.25fr' : '1fr')).join(' '),
          }}
        >
          {entries.map(([r, n], index) => {
            const desktop = r.platform === 'desktop-web';
            const rn = r.runtime.includes('OpenPeach') && r.project;
            const Icon = desktop ? Monitor : Smartphone;
            const { width, height } = n ? r.doc.screens[n.screen].variants.light : {};
            return (
              <section key={index} className={desktop ? 'landscape' : 'portrait'}>
                <div className="compare-label">
                  <Icon size={15} />
                  {paired ? (
                    <strong>{profiles[r.platform].label}</strong>
                  ) : (
                    <select
                      aria-label={index ? 'Second screen' : 'First screen'}
                      value={n.id}
                      onChange={(e) =>
                        index
                          ? setSecond(e.target.value)
                          : move(nodes.findIndex((it) => it.id === e.target.value))
                      }
                    >
                      {nodes.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.title}
                        </option>
                      ))}
                    </select>
                  )}
                  {n && <small>{rn ? 'OpenPeach' : width + ' × ' + height}</small>}
                </div>
                {n ? (
                  <button
                    className="capture-image"
                    aria-label={'Inspect ' + profiles[r.platform].label + ' · ' + n.title}
                    onClick={() => inspect(r, n.id)}
                  >
                    <Phone review={r} node={n} />
                    <span>
                      <Maximize2 size={14} />
                    </span>
                  </button>
                ) : (
                  <p>This step was not captured.</p>
                )}
                {record && paired && r.project && (
                  <button
                    className="launch-profile"
                    aria-label={'Record ' + r.app + ' on ' + profiles[r.platform].label}
                    onClick={() =>
                      record({
                        project: r.project,
                        runtime: rn ? 'openpeach-app' : 'web',
                        platform: r.platform,
                      })
                    }
                  >
                    <Play size={12} />
                    Start session
                  </button>
                )}
              </section>
            );
          })}
        </div>
      </div>
      {mixed && native && visibleScope !== 'web' && (
        <p className="comparison-note">
          {review.project === 'tcger'
            ? 'TCGer uses separate demo collections for web and React Native.'
            : 'OpenPeach runs PGMaps Field’s flight screen with adapted Expo controls.'}
        </p>
      )}
      {paired && (
        <div className="compare-steps">
          {nodes.map((n, j) => (
            <button key={n.id} aria-current={i === j ? 'step' : undefined} onClick={() => move(j)}>
              <span>{j + 1}</span>
              {n.title}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
