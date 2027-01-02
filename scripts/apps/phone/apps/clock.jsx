import React, { useEffect, useRef, useState } from 'react';
import { timeZones } from '../../views/devices.js';
import { Toggle } from '../../controls/form.jsx';
import { Group, Page, Row, Stack, useNow } from '../kit.jsx';
import { Symbol } from '../icons.jsx';
import { get, set, useStore } from '../state.js';
import { device, phone } from '../link.js';
import { ring } from '../sound.js';

const two = (n) => String(n).padStart(2, '0');
/** 3 minutes, 4 seconds and 5 hundredths as 03:04.05 */
export const lasted = (ms, exact) => {
  const all = Math.floor(ms / 10);
  const [hours, minutes, seconds] = [all / 360000, (all / 6000) % 60, (all / 100) % 60].map(Math.floor);
  return (hours ? hours + ':' : '') + two(minutes) + ':' + two(seconds) + (exact ? '.' + two(all % 100) : '');
};
const inZone = (now, zone, options) => now.toLocaleTimeString(undefined, { timeZone: zone, ...options });
// What a clock on the wall shows there, as if it were in UTC. Two of these tell the
// hours between two cities and whether it is another day.
const wallIn = (now, zone) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(now);
  const [year, month, day, hour, minute] = ['year', 'month', 'day', 'hour', 'minute'].map((type) =>
    Number(parts.find((part) => part.type === type).value),
  );
  return Date.UTC(year, month - 1, day, hour, minute);
};
/** As iOS says it: Tomorrow, +16HRS */
export function apartFrom(here, there) {
  const minutes = Math.round((there - here) / 60000);
  const days = Math.floor(there / 864e5) - Math.floor(here / 864e5);
  const [hours, rest] = [Math.floor(Math.abs(minutes) / 60), Math.abs(minutes) % 60];
  return `${days > 0 ? 'Tomorrow' : days < 0 ? 'Yesterday' : 'Today'}, ${minutes < 0 ? '−' : '+'}${hours}${rest ? ':' + two(rest) : ''}${hours === 1 && !rest ? 'HR' : 'HRS'}`;
}

function World() {
  const now = useNow();
  const { cities } = useStore();
  const [adding, setAdding] = useState(false);
  const here = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes());
  return (
    <Stack
      pages={adding ? ['add'] : []}
      back={() => setAdding(false)}
      render={(page) =>
        page ? (
          <Page title="Choose a City">
            <Group>
              {Object.entries(timeZones)
                .filter(([zone]) => !cities.includes(zone))
                .map(([zone, name]) => (
                  <Row
                    key={zone}
                    title={name}
                    value={inZone(now, zone, { hour: 'numeric', minute: '2-digit' })}
                    more={false}
                    onPress={() => {
                      set({ cities: [...cities, zone] });
                      setAdding(false);
                    }}
                  />
                ))}
            </Group>
          </Page>
        ) : (
          <Page
            title="World Clock"
            large
            end={
              <button
                type="button"
                className="ph-round"
                data-ios-material="regular"
                aria-label="Add a city"
                onClick={() => setAdding(true)}
              >
                <Symbol name="add" />
              </button>
            }
          >
            <ul className="ph-cities">
              {cities.map((zone) => (
                <li key={zone}>
                  <span>
                    <small>{apartFrom(here, wallIn(now, zone))}</small>
                    {timeZones[zone]?.split(',')[0] || zone}
                  </span>
                  <time>{inZone(now, zone, { hour: 'numeric', minute: '2-digit' })}</time>
                  <button
                    type="button"
                    aria-label={'Remove ' + (timeZones[zone] || zone)}
                    onClick={() => set({ cities: cities.filter((id) => id !== zone) })}
                  >
                    <Symbol name="close" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </Page>
        )
      }
    />
  );
}

function Alarms() {
  const { alarms } = useStore();
  const change = (id, next) =>
    set({ alarms: alarms.map((alarm) => (alarm.id === id ? { ...alarm, ...next } : alarm)) });
  return (
    <Page
      title="Alarms"
      large
      end={
        <button
          type="button"
          className="ph-round"
          data-ios-material="regular"
          aria-label="Add an alarm"
          onClick={() =>
            set({ alarms: [...alarms, { id: crypto.randomUUID(), time: '08:00', label: 'Alarm', on: true }] })
          }
        >
          <Symbol name="add" />
        </button>
      }
    >
      <ul className="ph-cities">
        {alarms.map(({ id, time, label, on }) => (
          <li key={id} data-off={!on}>
            <span>
              <input
                type="time"
                aria-label="Time of the alarm"
                value={time}
                onChange={({ target }) => target.value && change(id, { time: target.value })}
              />
              <small>{label}</small>
            </span>
            <Toggle
              accessibilityLabel={'Alarm at ' + time}
              value={on}
              onValueChange={(next) => change(id, { on: next })}
            />
            <button
              type="button"
              aria-label={'Delete the alarm at ' + time}
              onClick={() => set({ alarms: alarms.filter((alarm) => alarm.id !== id) })}
            >
              <Symbol name="close" size={16} />
            </button>
          </li>
        ))}
      </ul>
      <p className="ph-note">An alarm shows a notice while the phone is open in your browser.</p>
    </Page>
  );
}

// These go on while the app is closed, as they do on an iPhone.
const watch = { began: 0, before: 0, laps: [] };
const timer = { ends: 0, left: 0, whole: 300000 };
let ringing;
function waitForTimer() {
  clearTimeout(ringing);
  if (!timer.ends) return;
  ringing = setTimeout(() => {
    timer.ends = timer.left = 0;
    phone.notice('clock', { title: 'Timer', body: 'The time is up.' });
    ring();
  }, timer.ends - Date.now());
}
function useFrames(on) {
  const [, draw] = useState(0);
  useEffect(() => {
    if (!on) return;
    let frame;
    const next = () => {
      draw((n) => n + 1);
      frame = requestAnimationFrame(next);
    };
    next();
    return () => cancelAnimationFrame(frame);
  }, [on]);
  return () => draw((n) => n + 1);
}
const Round = ({ children, colour, ...props }) => (
  <button type="button" className="ph-dial" data-colour={colour} {...props}>
    {children}
  </button>
);
function Stopwatch({ front }) {
  const draw = useFrames(!!watch.began && front);
  const time = watch.before + (watch.began && Date.now() - watch.began);
  const past = watch.laps.reduce((sum, lap) => sum + lap, 0);
  return (
    <Page title="Stopwatch">
      <time className="ph-count">{lasted(time, true)}</time>
      <div className="ph-dials">
        <Round
          disabled={!time}
          onClick={() => {
            if (watch.began) watch.laps.unshift(time - past);
            else Object.assign(watch, { before: 0, laps: [] });
            draw();
          }}
        >
          {watch.began || !time ? 'Lap' : 'Reset'}
        </Round>
        <Round
          colour={watch.began ? 'red' : 'green'}
          onClick={() => {
            if (watch.began) Object.assign(watch, { before: time, began: 0 });
            else watch.began = Date.now();
            draw();
          }}
        >
          {watch.began ? 'Stop' : 'Start'}
        </Round>
      </div>
      <ol className="ph-laps">
        {time > 0 && watch.laps.length > 0 && (
          <li>
            Lap {watch.laps.length + 1} <time>{lasted(time - past, true)}</time>
          </li>
        )}
        {watch.laps.map((lap, i) => (
          <li key={watch.laps.length - i}>
            Lap {watch.laps.length - i} <time>{lasted(lap, true)}</time>
          </li>
        ))}
      </ol>
    </Page>
  );
}
function Timer({ front }) {
  const draw = useFrames(!!timer.ends && front);
  const left = timer.ends ? Math.max(0, timer.ends - Date.now()) : timer.left;
  const run = (ms) => {
    timer.ends = Date.now() + ms;
    waitForTimer();
    draw();
  };
  const pick =
    (part) =>
    ({ target }) => {
      const parts = [Math.floor(timer.whole / 60000), (timer.whole / 1000) % 60];
      parts[part] = Number(target.value);
      timer.whole = parts[0] * 60000 + parts[1] * 1000;
      draw();
    };
  return (
    <Page title="Timers">
      {left || timer.ends ? (
        <div className="ph-ring" style={{ '--left': left / timer.whole }}>
          <time className="ph-count">{lasted(left + 990)}</time>
        </div>
      ) : (
        <div className="ph-wheels">
          <select aria-label="Minutes" value={Math.floor(timer.whole / 60000)} onChange={pick(0)}>
            {Array.from({ length: 60 }, (_, i) => (
              <option key={i} value={i}>
                {i} min
              </option>
            ))}
          </select>
          <select aria-label="Seconds" value={(timer.whole / 1000) % 60} onChange={pick(1)}>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i} value={i * 5}>
                {i * 5} sec
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="ph-dials">
        <Round
          disabled={!left}
          onClick={() => {
            timer.ends = timer.left = 0;
            waitForTimer();
            draw();
          }}
        >
          Cancel
        </Round>
        <Round
          colour={timer.ends ? 'orange' : 'green'}
          disabled={!left && !timer.whole}
          onClick={() => {
            if (!timer.ends) return run(timer.left || timer.whole);
            timer.left = left;
            timer.ends = 0;
            waitForTimer();
            draw();
          }}
        >
          {timer.ends ? 'Pause' : timer.left ? 'Resume' : 'Start'}
        </Round>
      </div>
    </Page>
  );
}

/** Rings the alarms. The phone starts this once. */
export function startAlarms() {
  let last;
  setInterval(() => {
    const now = new Date();
    const time = two(now.getHours()) + ':' + two(now.getMinutes());
    if (time === last) return;
    last = time;
    for (const alarm of get().alarms)
      if (alarm.on && alarm.time === time) {
        phone.notice('clock', { title: 'Alarm', body: time });
        ring();
        // One that does not repeat is off after it rang.
        set({ alarms: get().alarms.map((item) => (item.id === alarm.id ? { ...item, on: false } : item)) });
      }
  }, 1000);
}

const parts = [
  ['world', 'World Clock', World],
  ['alarms', 'Alarms', Alarms],
  ['stopwatch', 'Stopwatch', Stopwatch],
  ['timer', 'Timers', Timer],
];
const tabShapes = {
  world:
    '<circle cx="13" cy="13" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path fill="none" stroke="currentColor" stroke-width="2" d="M13 3c-6 6-6 14 0 20 6-6 6-14 0-20ZM3 13h20"/>',
  alarms:
    '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M13 5.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17ZM13 9.500V14l3 2M3 7l4-3.500M23 7l-4-3.500"/>',
  stopwatch:
    '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M13 6a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17ZM13 10v4.500M10.500 2.500h5"/>',
  timer:
    '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M7 3h12M7 23h12M8.500 3c0 6 9 6 9 10s-9 4-9 10M17.500 3c0 6-9 6-9 10s9 4 9 10"/>',
};
export function Clock({ asked, front }) {
  const [tab, setTab] = useState('world');
  const box = useRef(null);
  const bar = useRef(null);
  useEffect(() => {
    if (asked?.tab) setTab(asked.tab);
  }, [asked]);
  useEffect(() => {
    bar.current = device().tabBar(
      parts.map(([id, title]) => ({ id, title, shape: tabShapes[id] })),
      setTab,
      'Clock',
    );
    box.current.append(bar.current.root);
    return () => bar.current.root.remove();
  }, []);
  useEffect(() => bar.current.update(tab), [tab]);
  const View = parts.find(([id]) => id === tab)[2];
  return (
    <div ref={box} className="ph-tabbed">
      <View key={tab} front={front} />
    </div>
  );
}
