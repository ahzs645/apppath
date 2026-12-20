import { useState, useRef, useEffect } from 'react';
import { profiles, projects } from '../profiles.js';
import {
  CornerDownLeft,
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Camera,
  Plus,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import { Dialog, IconButton } from './common.jsx';

export async function request(path, body) {
  const result = await fetch(path, { method: 'POST', headers: { 'x-apppath': '1' }, body });
  const value = await result.json();
  if (!result.ok) throw Error(value.error || 'Request failed');
  return value;
}

function readShot(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        title: file.name.replace(/\.[^.]+$/, ''),
        via: '',
        image: reader.result,
        date: new Date(file.lastModified).toISOString(),
      });
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const instructions = {
  'openpeach-app': 'Set up OpenPeach with Bun and install the selected app dependencies. See README.',
  'web-sim': 'Run npm run setup:web-sim, then npm run web-sim in a second terminal.',
  zoes: 'Start Zoes Device. Set ZOES_URL and restart AppPath.',
  preview: 'Start a browser preview. Set PREVIEW_URL and PREVIEW_SELECTOR, then restart AppPath.',
};

export function Recorder({ engines, close, saved, preset }) {
  const [project, setProject] = useState(preset?.project || projects[0].id);
  const [platform, setPlatform] = useState(preset?.platform || 'ios');
  const [runtime, choose] = useState(preset?.runtime || 'files');
  const [file, setFile] = useState(null);
  const [app, setApp] = useState('');
  const [title, setTitle] = useState('');
  const [shots, setShots] = useState([]);
  const [frame, setFrame] = useState(null);
  const [branchStart, setBranchStart] = useState(0);
  const [origin, setOrigin] = useState(0);
  const [branchTitle, setBranchTitle] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const session = useRef();
  const gesture = useRef();
  const engine = engines.find((e) => e.id === runtime);
  const sample = platform === 'ios' ? 'Daylight' : 'Focus Dial';
  const files = !engine;
  const playable = runtime === 'web-sim';
  const web = runtime === 'web';
  const native = runtime === 'openpeach-app';
  const platforms = engine?.platforms || Object.keys(profiles);
  const defaultName =
    web || native
      ? projects.find((p) => p.id === project)?.name || 'Web preview'
      : playable
        ? file?.name.replace(/\.[^.]+$/, '') || sample
        : '';
  useEffect(
    () => () => {
      if (session.current) request('/close?id=' + session.current).catch(console.error);
    },
    [],
  );
  async function perform(fn) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  function start() {
    perform(async () => {
      const result = await request('/start?' + new URLSearchParams({ runtime, platform, project }), file);
      session.current = result.id;
      setFrame(result);
    });
  }
  function update(action) {
    perform(async () => {
      const result = await request('/frame?id=' + session.current, JSON.stringify(action));
      setFrame({
        ...result,
        via:
          action &&
          { tap: 'Tap', swipe: 'Swipe', text: 'Enter text', back: 'Go back', enter: 'Press Enter' }[
            action.type
          ],
      });
      setText('');
    });
  }
  function point(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const unit = (value) => Math.max(0, Math.min(value, 1));
    return { x: unit((e.clientX - r.left) / r.width), y: unit((e.clientY - r.top) / r.height) };
  }
  function edit(i, fields) {
    const list = shots.slice();
    list[i] = { ...list[i], ...fields };
    setShots(list);
  }
  function move(i, j) {
    const list = shots.slice();
    [list[i], list[j]] = [list[j], list[i]];
    setShots(list);
  }
  function save() {
    perform(async () => {
      const data = {
        app: app.trim() || defaultName || title.trim(),
        title: title.trim() || app.trim() || defaultName,
        platform,
        device: frame?.device || profiles[platform].label + ' screenshot',
        project: web || native ? project : undefined,
        sourceRevision: frame?.sourceRevision,
        branch: branchStart
          ? { start: branchStart, origin, title: branchTitle.trim() || shots[branchStart].title }
          : undefined,
        fixture:
          native ||
          (playable && !file) ||
          (web && project === 'tcger' && frame?.sourceRevision?.startsWith('public')),
        runtime: engine?.name || 'Screenshot import',
        steps: shots,
      };
      saved(await request('/save', JSON.stringify(data)));
    });
  }
  return (
    <Dialog
      title="New journey"
      className={'recorder' + (frame ? ' live ' + platform : '')}
      close={() => {
        if (!busy) close();
      }}
    >
      <h2>New journey</h2>
      <div className="editor">
        {frame && (
          <div className="device">
            <img
              alt="Interactive app"
              src={frame.image}
              draggable={false}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                gesture.current = point(e);
              }}
              onPointerCancel={() => {
                gesture.current = null;
              }}
              onPointerUp={(e) => {
                if (busy || !gesture.current) return;
                const { x, y } = gesture.current,
                  end = point(e);
                gesture.current = null;
                update(
                  Math.hypot(end.x - x, end.y - y) < 0.02
                    ? { type: 'tap', x, y }
                    : { type: 'swipe', x, y, toX: end.x, toY: end.y },
                );
              }}
            />
            {!native && (
              <div className="text-entry">
                <input
                  placeholder="Type in focused field"
                  aria-label="Text input"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
                <IconButton
                  label="Send text"
                  icon={Send}
                  disabled={busy || !text}
                  onClick={() => update({ type: 'text', text })}
                />
                {web && (
                  <>
                    <IconButton
                      label="Press Enter"
                      icon={CornerDownLeft}
                      disabled={busy}
                      onClick={() => update({ type: 'enter' })}
                    />
                    <IconButton
                      label="Browser back"
                      icon={ArrowLeft}
                      disabled={busy}
                      onClick={() => update({ type: 'back' })}
                    />
                  </>
                )}
                <IconButton
                  label="Refresh screen"
                  icon={RefreshCw}
                  disabled={busy}
                  onClick={() => update(null)}
                />
              </div>
            )}
          </div>
        )}
        <div className="form">
          <div className="fields">
            <label>
              App name
              <input
                placeholder={defaultName || 'My app'}
                value={app}
                onChange={(e) => setApp(e.target.value)}
              />
            </label>
            <label>
              Journey title
              <input placeholder="Onboarding" value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
          </div>
          <div className="fields">
            <label>
              Platform
              <select
                disabled={!!frame || busy}
                value={platform}
                onChange={(e) => {
                  setPlatform(e.target.value);
                  setFile(null);
                }}
              >
                {platforms.map((key) => (
                  <option key={key} value={key}>
                    {profiles[key].label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Capture source
              <select
                disabled={!!frame || busy || !!shots.length}
                value={runtime}
                onChange={(e) => {
                  const id = e.target.value;
                  const allowed = engines.find((engine) => engine.id === id)?.platforms;
                  if (allowed && !allowed.includes(platform)) setPlatform(allowed[0]);
                  if (id === 'openpeach-app' && project === 'custom') setProject(projects[0].id);
                  choose(id);
                  setFile(null);
                  setError('');
                }}
              >
                <option value="files">Screenshots</option>
                {engines.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {files ? (
            <label>
              Add screenshots
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                disabled={busy}
                onChange={(e) => {
                  const files = [...e.target.files];
                  e.target.value = '';
                  perform(async () => setShots([...shots, ...(await Promise.all(files.map(readShot)))]));
                }}
              />
            </label>
          ) : !frame ? (
            <>
              {!engine.installed && <p>{instructions[runtime]}</p>}
              {(web || native) && (
                <>
                  <label>
                    {web ? 'Web app' : 'React Native app'}
                    <select value={project} disabled={busy} onChange={(e) => setProject(e.target.value)}>
                      {projects.map(({ id, name }) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                      {engine.custom && <option value="custom">Configured site</option>}
                    </select>
                  </label>
                  <p>
                    {web
                      ? 'Each session uses a fresh Chromium profile at the selected viewport. Use test data only.'
                      : project === 'pgmaps'
                        ? 'PGMaps Field flight screen with adapted Expo controls. Press Flat map to change projection.'
                        : 'TCGer with temporary storage. Press Try demo to open the sample collection.'}
                  </p>
                </>
              )}
              {runtime === 'openpeach' && (
                <p>
                  Start your OpenPeach server with npm run openpeach. The default target is the React Native
                  demo.
                </p>
              )}
              {runtime === 'swiftboard' && (
                <p>Swiftboard opens a SwiftUI preview. By default this uses its public demo.</p>
              )}
              {playable && (
                <label>
                  Choose a trusted {platform === 'ios' ? 'unencrypted ARM64 IPA' : 'standalone APK'} or try{' '}
                  {sample}
                  <input
                    type="file"
                    key={platform}
                    accept={platform === 'ios' ? '.ipa' : '.apk'}
                    disabled={busy}
                    onChange={(e) => setFile(e.target.files[0])}
                  />
                </label>
              )}
              {runtime === 'zoes' && (
                <p>Open your app on the selected device first. Taps and typing will act on that device.</p>
              )}
              {runtime === 'preview' && (
                <p>
                  AppPath will capture your configured preview surface. Match the platform to your preview.
                </p>
              )}
              <button className="primary" disabled={busy || !engine.installed} onClick={start}>
                {busy ? 'Opening…' : 'Start session'}
              </button>
            </>
          ) : (
            <>
              <p>
                {native
                  ? 'Tap a visible button to advance the OpenPeach preview.'
                  : 'Tap or drag on the screen.'}{' '}
                Add each state you want to include.
              </p>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => setShots([...shots, { ...frame, title: 'Screen ' + (shots.length + 1) }])}
              >
                <Camera size={16} />
                {busy ? 'Updating…' : 'Add screen'}
              </button>
            </>
          )}
          {!!shots.length && (
            <div className="steps">
              {shots.map((step, i) => (
                <div key={i} className="step">
                  <img alt="" src={step.image} />
                  <div>
                    <input
                      aria-label={'Screen ' + (i + 1)}
                      value={step.title}
                      onChange={(e) => edit(i, { title: e.target.value })}
                    />
                    {i > 0 && (
                      <input
                        aria-label={'Action ' + (i + 1)}
                        value={step.via || ''}
                        placeholder="Action, e.g. Tap next"
                        onChange={(e) => edit(i, { via: e.target.value })}
                      />
                    )}
                  </div>
                  <IconButton icon={ArrowUp} label="Move up" disabled={!i} onClick={() => move(i, i - 1)} />
                  <IconButton
                    icon={ArrowDown}
                    label="Move down"
                    disabled={i === shots.length - 1}
                    onClick={() => move(i, i + 1)}
                  />
                  <IconButton
                    icon={Trash2}
                    label="Remove screen"
                    onClick={() => {
                      setBranchStart(0);
                      setOrigin(0);
                      setShots(shots.filter((_, j) => j !== i));
                    }}
                  />
                </div>
              ))}
            </div>
          )}
          {shots.length > 2 && (
            <div className="routing">
              <label>
                Alternate path
                <select
                  value={branchStart}
                  onChange={(e) => {
                    setBranchStart(Number(e.target.value));
                    setOrigin(0);
                  }}
                >
                  <option value={0}>None · keep one flow</option>
                  {shots.map(
                    (step, i) =>
                      i >= 2 && (
                        <option key={i} value={i}>
                          Start branch at {i + 1}. {step.title}
                        </option>
                      ),
                  )}
                </select>
              </label>
              {!!branchStart && (
                <div className="fields">
                  <label>
                    Branch from
                    <select value={origin} onChange={(e) => setOrigin(Number(e.target.value))}>
                      {shots.slice(0, branchStart).map((s, i) => (
                        <option key={i} value={i}>
                          {i + 1}. {s.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Branch name
                    <input
                      placeholder={shots[branchStart].title}
                      value={branchTitle}
                      onChange={(e) => setBranchTitle(e.target.value)}
                    />
                  </label>
                </div>
              )}
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          {(files || frame) && (
            <button
              className="primary"
              onClick={save}
              disabled={busy || !shots.length || !(title.trim() || app.trim() || defaultName)}
            >
              <Plus size={16} />
              Create journey
            </button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
