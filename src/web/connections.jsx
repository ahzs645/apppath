import { useState } from 'react';
import { ArrowUpRight, GitBranch, Play, CircleDot, Camera } from 'lucide-react';
import sources from '../../sources.json';
import { profiles } from '../profiles.js';
import { Dialog } from './common.jsx';
import { request } from './recorder.jsx';

export function Connections({ engines, links, close, record, complete }) {
  const [running, setRunning] = useState('');
  const [error, setError] = useState('');
  const [partial, setPartial] = useState([]);
  const entries = Object.entries(sources);
  async function run(project, includeNative = false) {
    setError('');
    const run = 'web-' + Date.now();
    const items = [],
      failures = [];
    const targets = [...engines.find((r) => r.id === 'web').platforms];
    if (includeNative) targets.push('ios', 'android');
    for (const platform of targets) {
      setRunning(sources[project].name + ' · ' + profiles[platform].label);
      try {
        items.push(await request('/replay?' + new URLSearchParams({ project, platform, run })));
      } catch (e) {
        failures.push(profiles[platform].label + ' — ' + e.message);
      }
    }
    setRunning('');
    if (failures.length) {
      setError(failures.join('\n'));
      setPartial(items);
    } else complete(items);
  }
  function row([id, { name, repo, revision, web, demo }]) {
    const href = 'https://github.com/' + repo;
    const source = engines?.find((r) => r.id === id);
    const runtime = web ? 'web' : id;
    const platform = web ? 'iphone-web' : 'ios';
    return (
      <div className="repo" key={id}>
        <div>
          <a href={href} target="_blank" rel="noreferrer">
            {name} <ArrowUpRight size={14} />
          </a>
          <a
            className="revision"
            href={href + '/tree/' + revision}
            target="_blank"
            rel="noreferrer"
            title={repo + ' @ ' + revision}
          >
            <GitBranch size={12} />
            {links?.[id] || 'Pinned'} · {revision.slice(0, 8)}
          </a>
        </div>
        <div>
          {(web || demo) && (
            <a href={web || demo} target="_blank" rel="noreferrer">
              Demo <ArrowUpRight size={13} />
            </a>
          )}
          {engines && (web || source) && (
            <button
              disabled={!!running}
              className="secondary"
              onClick={() => record({ project: web ? id : undefined, runtime, platform })}
            >
              <Camera size={15} />
              Record
            </button>
          )}
          {engines && web && engines.find((e) => e.id === 'openpeach-app')?.installed && (
            <button disabled={!!running} className="secondary" onClick={() => run(id, true)}>
              Run all 5
            </button>
          )}
          {engines && web && (
            <button disabled={!!running} className="primary" onClick={() => run(id)}>
              <Play size={13} />
              Run 3 sizes
            </button>
          )}
        </div>
      </div>
    );
  }
  return (
    <Dialog
      title="Connections"
      className="connections"
      close={() => {
        if (!running) close();
      }}
    >
      <h2>Connections</h2>
      <p>
        {engines
          ? 'Run 3 sizes uses Chromium. Run all 5 adds iOS and Android React Native previews via OpenPeach. Public sites can differ from the pinned source.'
          : 'This offline review includes repository pins. Use the local AppPath server to record or rerun tests.'}
      </p>
      <div className="section-title">Apps</div>
      {entries.filter(([, s]) => s.web).map(row)}
      {running && (
        <p role="status">
          <CircleDot size={14} /> Recording {running}…
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {partial.length > 0 && (
        <button className="secondary" disabled={!!running} onClick={() => complete(partial)}>
          Open {partial.length} completed profiles
        </button>
      )}
      <div className="section-title">Runtimes and viewer</div>
      {entries.filter(([, s]) => !s.web && !s.reference).map(row)}
      <details>
        <summary>Related repositories · source only</summary>
        {entries.filter(([, s]) => s.reference).map(row)}
      </details>
    </Dialog>
  );
}
