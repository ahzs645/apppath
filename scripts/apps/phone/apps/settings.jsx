import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Range, Segments } from '../../controls/form.jsx';
import { ChoiceMenu } from '../../controls/picker.jsx';
import { presentAlert } from '../../controls/alert.js';
import { kinds } from '../../system/permissions.js';
import { sceneNames } from '../../system/scene.js';
import { colourFilters, deviceOf, locales, places, timeZones } from '../../views/devices.js';
import { textSizes } from '../../views/settings.js';
import { options, sayOption } from '../../views/options.js';
import { phoneGroups, phoneOptions, usualPhone } from '../options.js';
import { photoURL } from '../../system/photos.js';
import { Choice, Group, Page, Row, Stack, Switch } from '../kit.jsx';
import { AppIcon } from '../icons.jsx';
import { allow, permissionOf, reset, set, usualLook, usualWidgets, useStore } from '../state.js';
import { change, device, phone } from '../link.js';
import { apps, nameOf } from '../apps.jsx';
import { usePhotos } from './photos.jsx';
import { sceneURL } from '../wallpaper.jsx';

let last;
/** The phone's settings. The answer is the same object until one of them changes. */
export const useSettings = () =>
  useSyncExternalStore(device().settings.subscribe, () => {
    const now = device().settings.get();
    if (JSON.stringify(now) !== JSON.stringify(last)) last = now;
    return last;
  });
const capital = (word) => word[0].toUpperCase() + word.slice(1);
const icons = {
  camera: ['camera', '#8e8e93'],
  microphone: ['bell', '#ff3b30'],
  photos: ['picture', '#34aadc'],
  location: ['place', '#0a84ff'],
  notifications: ['bell', '#ff3b30'],
  face: ['face', '#34c759'],
};
// What each app may do with each kind of thing, in iOS's words.
const answers = (kind) =>
  kind === 'location'
    ? [
        ['no', 'Never'],
        ['ask', 'Ask Next Time'],
        ['yes', 'While Using the App'],
      ]
    : [
        ['no', 'Not allowed'],
        ['ask', 'Ask next time'],
        ['yes', 'Allowed'],
      ];
const answerOf = (id, kind) => ({ once: 'ask', yes: 'yes', no: 'no' })[permissionOf(id, kind)] || 'ask';
const wordOf = (id, kind) => answers(kind).find(([answer]) => answer === answerOf(id, kind))[1];
const using = (kind) => Object.values(apps).filter(({ uses }) => uses?.includes(kind));

/** One option: a switch, a slider, or a menu of its values. */
function Option({ option, value, put }) {
  const { title, range, values, labels, usual } = option;
  if (typeof usual === 'boolean') return <Switch title={title} value={value} set={put} />;
  if (range)
    return (
      <div className="ph-row ph-slide">
        <span>{title}</span>
        <output>{sayOption(option, value)}</output>
        <Range label={title} min={range[0]} max={range[1]} step={1} value={value} onValueChange={put} />
      </div>
    );
  return (
    <Row
      title={title}
      end={
        <ChoiceMenu
          label={title}
          caption={labels[value]}
          selected={value}
          pick={put}
          choices={values.map((id) => ({ value: id, label: labels[id] }))}
        />
      }
    />
  );
}
/** The options of one heading of views/options.js, or only some of them. */
function Options({ group, only, title, note }) {
  const settings = useSettings();
  return (
    <Group title={title} note={note}>
      {Object.entries(options)
        .filter(([key, option]) => (only ? only.includes(key) : option.group === group))
        .map(([key, option]) => (
          <Option key={key} option={option} value={settings[key]} put={(next) => change({ [key]: next })} />
        ))}
    </Group>
  );
}
function PhoneOptions() {
  const store = useStore();
  return (
    <>
      {phoneGroups.map((group) => {
        const rows = Object.entries(phoneOptions).filter(([, option]) => option.group === group);
        return (
          <Group
            key={group}
            title={group}
            note={
              rows
                .map(([, { note }]) => note)
                .filter(Boolean)
                .join(' ') || undefined
            }
          >
            {rows.map(([key, option]) => (
              <Option key={key} option={option} value={store[key]} put={(next) => set({ [key]: next })} />
            ))}
          </Group>
        );
      })}
      <Group>
        <Row
          title={<span className="ph-link">Put these back to usual</span>}
          label="Put these back to usual"
          more={false}
          onPress={() => set(usualPhone)}
        />
        <Row
          title={<span className="ph-link">Put the icons and widgets back to usual</span>}
          label="Put the icons and widgets back to usual"
          more={false}
          onPress={() => set({ ...usualWidgets(), look: usualLook, dim: false, large: false })}
        />
      </Group>
    </>
  );
}

// Every page by its name, with the words that search finds it by.
export const pages = {
  notifications: {
    title: 'Notifications',
    words: 'alerts banners do not disturb',
    icon: 'bell',
    colour: '#ff3b30',
    Body() {
      const { quiet } = useStore();
      return (
        <>
          <Group note="Notices still go to the list that you pull down from the top left.">
            <Switch title="Do Not Disturb" value={quiet} set={(on) => set({ quiet: on })} />
          </Group>
          <Options only={['banner']} />
          <Group title="Apps">
            {using('notifications').map(({ id }) => (
              <Switch
                key={id}
                icon={<AppIcon id={id} />}
                title={nameOf(id)}
                value={answerOf(id, 'notifications') === 'yes'}
                set={(on) => allow(id, 'notifications', on ? 'yes' : 'no')}
              />
            ))}
          </Group>
        </>
      );
    },
  },
  display: {
    title: 'Display & Brightness',
    words: 'dark mode light appearance text size liquid glass tinted clear',
    icon: 'sun',
    colour: '#0a84ff',
    Body() {
      const { scheme, text, glass } = useSettings();
      const at = textSizes.findIndex(([id]) => id === text);
      return (
        <>
          <Group title="Appearance">
            <div className="ph-row">
              <Segments
                label="Appearance"
                ink="var(--ap-foreground)"
                selected={scheme}
                pick={(next) => change({ scheme: next })}
                choices={['light', 'dark', 'auto'].map((value) => ({ value, label: capital(value) }))}
              />
            </div>
          </Group>
          <Group title="Text Size" note={textSizes[at][1]}>
            <div className="ph-row">
              <Range
                label="Text size"
                min={0}
                max={textSizes.length - 1}
                step={1}
                value={at}
                onValueChange={(next) => change({ text: textSizes[next][0] })}
              />
            </div>
          </Group>
          <Group title="Liquid Glass">
            <Choice
              value={glass}
              set={(next) => change({ glass: next })}
              choices={[
                ['clear', 'Clear'],
                ['tinted', 'Tinted'],
              ]}
            />
          </Group>
        </>
      );
    },
  },
  home: {
    title: 'Home Screen & Apps',
    words: 'widgets labels badges gestures swipe cards search lock screen speed animation',
    icon: 'apps',
    colour: '#5856d6',
    Body: PhoneOptions,
  },
  feel: {
    title: 'Look & Feel',
    words: 'dynamic island home bar keyboard height tab bar grow selected edge back button notification',
    icon: 'hand',
    colour: '#ff9500',
    Body: () => <Options group="Look and feel" />,
  },
  wallpaper: {
    title: 'Wallpaper',
    words: 'background picture',
    icon: 'picture',
    colour: '#30b0c7',
    Body() {
      const { wallpaper } = useStore();
      const photos = usePhotos().filter(({ kind, sample }) => kind === 'image' && !sample);
      const face = (id, url, name) => (
        <button
          type="button"
          key={id}
          aria-label={name}
          aria-pressed={wallpaper === id}
          onClick={() => set({ wallpaper: id })}
        >
          <img src={url} alt="" />
        </button>
      );
      return (
        <div className="ph-papers">
          {sceneNames.map((name) => face(name, sceneURL(name), capital(name)))}
          {photos.map((photo) => face('photo:' + photo.id, photoURL(photo), photo.name))}
        </div>
      );
    },
  },
  accessibility: {
    title: 'Accessibility',
    words: 'reduce motion contrast transparency colour filters',
    icon: 'person',
    colour: '#0a84ff',
    Body() {
      const { motion, contrast, transparency, filter, slowmo } = useSettings();
      return (
        <>
          <Group title="Motion">
            <Switch
              title="Reduce Motion"
              value={motion === 'reduce'}
              set={(on) => change({ motion: on ? 'reduce' : 'auto' })}
            />
            <Switch title="Slow Animations" value={slowmo} set={(on) => change({ slowmo: on })} />
          </Group>
          <Group title="Display">
            <Switch
              title="Increase Contrast"
              value={contrast === 'more'}
              set={(on) => change({ contrast: on ? 'more' : 'auto' })}
            />
            <Switch
              title="Reduce Transparency"
              value={transparency === 'reduce'}
              set={(on) => change({ transparency: on ? 'reduce' : 'auto' })}
            />
          </Group>
          <Group title="Colour Filters">
            <Choice
              value={filter}
              set={(next) => change({ filter: next })}
              choices={[['none', 'None'], ...Object.entries(colourFilters).map(([id, [name]]) => [id, name])]}
            />
          </Group>
        </>
      );
    },
  },
  camera: {
    title: 'Camera',
    words: 'webcam sample photo source',
    icon: 'camera',
    colour: '#8e8e93',
    Body: () => (
      <>
        <Options
          only={['camera', 'scene', 'pick']}
          note="Your computer’s camera stays off unless you choose it here and your browser allows it. To point the camera at a photo, add one in Photos."
        />
        <Allowed kind="camera" />
      </>
    ),
  },
  location: {
    title: 'Location',
    words: 'gps place position maps walk drive',
    icon: 'place',
    colour: '#0a84ff',
    Body() {
      const { location } = useSettings();
      const known = ['browser', 'off', ...Object.keys(places)].includes(location);
      return (
        <>
          <Group
            title="Where the phone is"
            note="The two that move follow a rough line that was drawn by hand."
          >
            <Choice
              value={location}
              set={(next) => change({ location: next })}
              choices={[
                ...(known ? [] : [[location, location]]),
                ...Object.entries(places).map(([id, [name]]) => [id, name]),
                ['browser', 'Where this computer is', 'Your browser asks you first'],
                ['off', 'Location Services off'],
              ]}
            />
          </Group>
          <Options only={['accuracy', 'pace']} />
          <Allowed kind="location" />
        </>
      );
    },
  },
  face: {
    title: 'Face ID',
    words: 'passcode unlock',
    icon: 'face',
    colour: '#34c759',
    Body: () => (
      <>
        <Options only={['face']} note="No camera is used. This says what an app is told." />
        <Allowed kind="face" />
      </>
    ),
  },
  privacy: {
    title: 'Privacy & Security',
    words: 'permissions allow',
    icon: 'hand',
    colour: '#0a84ff',
    Body: ({ go }) => (
      <>
        <Options only={['ask']} />
        <Group note="An app asks the first time that it needs one of these.">
          {['location', 'camera', 'photos', 'notifications', 'face'].map((kind) => (
            <Row
              key={kind}
              icon={icons[kind][0]}
              colour={icons[kind][1]}
              title={kinds[kind].name}
              value={using(kind).filter(({ id }) => answerOf(id, kind) === 'yes').length || 'None'}
              onPress={() => go('kind:' + kind)}
            />
          ))}
        </Group>
      </>
    ),
  },
  language: {
    title: 'Language & Region',
    words: 'locale arabic french right to left translate',
    icon: 'globe',
    colour: '#8e8e93',
    Body: () => (
      <Group note="The phone starts again. An app that is not translated keeps its words.">
        <Choice
          value={useSettings().locale}
          set={(next) => change({ locale: next })}
          choices={[['auto', 'As in the browser'], ...Object.entries(locales)]}
        />
      </Group>
    ),
  },
  date: {
    title: 'Date & Time',
    words: 'clock time zone',
    icon: 'clock',
    colour: '#8e8e93',
    Body() {
      const { zone, clock } = useSettings();
      return (
        <>
          <Group note="For pictures that have to look the same each time.">
            <Switch
              title="Always start at 9:41"
              value={clock === 'test'}
              set={(on) => change({ clock: on ? 'test' : 'real' })}
            />
          </Group>
          <Group title="Time Zone">
            <Choice
              value={zone}
              set={(next) => change({ zone: next })}
              choices={[['auto', 'As in the browser'], ...Object.entries(timeZones)]}
            />
          </Group>
        </>
      );
    },
  },
  about: {
    title: 'About',
    words: 'model screen size version',
    icon: 'info',
    colour: '#8e8e93',
    Body() {
      const model = deviceOf(useSettings().device);
      return (
        <Group note="This is a page in your browser and not iOS. AppPath drew its parts to look and move like an iPhone’s.">
          <Row title="Model" value={model.name} />
          <Row title="Screen" value={`${innerWidth} × ${innerHeight} pt`} />
          <Row title="Drawn after" value="iOS 27" />
        </Group>
      );
    },
  },
  reset: {
    title: 'Reset',
    words: 'erase start again',
    icon: 'close',
    colour: '#8e8e93',
    Body: () => (
      <Group note="Your photos stay in Photos until you delete them there.">
        <Row
          danger
          title="Erase Notes, Alarms and Permissions"
          more={false}
          onPress={() =>
            presentAlert(
              'Erase this phone?',
              'Your notes, alarms, permissions and wallpaper go back to how they were.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Erase', style: 'destructive', onPress: () => (reset(), location.reload()) },
              ],
            )
          }
        />
      </Group>
    ),
  },
};
// Search finds a page by the names of its options too.
const named = (list, only) =>
  Object.entries(list)
    .filter(([key, { group }]) => only.includes(key) || only.includes(group))
    .map(([, { title }]) => title);
for (const [id, titles] of Object.entries({
  home: named(phoneOptions, phoneGroups),
  feel: named(options, ['Look and feel']),
  camera: named(options, ['camera', 'scene', 'pick']),
  location: named(options, ['accuracy', 'pace']),
  privacy: named(options, ['ask']),
}))
  pages[id].words += ' ' + titles.join(' ');
const groups = [
  ['notifications'],
  ['display', 'home', 'feel', 'wallpaper', 'accessibility'],
  ['camera', 'location', 'face', 'privacy'],
  ['language', 'date', 'about', 'reset'],
];

function Allowed({ kind }) {
  useStore();
  return (
    <Group title="Apps">
      {using(kind).map(({ id }) => (
        <Row
          key={id}
          icon={<AppIcon id={id} />}
          title={nameOf(id)}
          value={wordOf(id, kind)}
          onPress={() => phone.settings(`app:${id}:${kind}`)}
        />
      ))}
    </Group>
  );
}
function One({ id, kind }) {
  useStore();
  return (
    <Group title={`Let ${nameOf(id)} use this`} note={kinds[kind].why}>
      <Choice value={answerOf(id, kind)} set={(next) => allow(id, kind, next)} choices={answers(kind)} />
    </Group>
  );
}
function OfApp({ id }) {
  useStore();
  return (
    <Group note="An app that is open is told when it asks the next time.">
      {apps[id].uses.map((kind) => (
        <Row
          key={kind}
          icon={icons[kind][0]}
          colour={icons[kind][1]}
          title={kinds[kind].name}
          value={wordOf(id, kind)}
          onPress={() => phone.settings(`app:${id}:${kind}`)}
        />
      ))}
    </Group>
  );
}

export function Settings({ asked }) {
  const [way, setWay] = useState([]);
  const { offline, slow, location } = useSettings();
  const go = (page) => setWay((before) => [...before, page]);
  phone.settings = go;
  useEffect(() => {
    if (!asked) return;
    const { page } = asked;
    setWay(
      !page
        ? []
        : page.startsWith('app:') && page.split(':')[2]
          ? [page.split(':').slice(0, 2).join(':'), page]
          : [page],
    );
  }, [asked]);
  function draw(page) {
    if (!page)
      return (
        <Page title="Settings" large>
          <Group>
            <Switch
              icon="plane"
              colour="#ff9500"
              title="No Connection"
              value={offline}
              set={(on) => change({ offline: on })}
            />
            <Switch
              icon="cloud"
              colour="#0a84ff"
              title="Slow Connection"
              value={slow}
              set={(on) => change({ slow: on })}
            />
          </Group>
          {groups.map((names) => (
            <Group key={names[0]}>
              {names.map((name) => (
                <Row
                  key={name}
                  icon={pages[name].icon}
                  colour={pages[name].colour}
                  title={pages[name].title}
                  value={
                    name === 'location' ? (location === 'off' ? 'Off' : places[location]?.[0]) : undefined
                  }
                  onPress={() => go(name)}
                />
              ))}
            </Group>
          ))}
          <Group title="Apps">
            {Object.values(apps)
              .filter(({ uses }) => uses)
              .map(({ id }) => (
                <Row key={id} icon={<AppIcon id={id} />} title={nameOf(id)} onPress={() => go('app:' + id)} />
              ))}
          </Group>
        </Page>
      );
    const [first, second, third] = page.split(':');
    if (first === 'kind')
      return (
        <Page title={kinds[second].name}>
          <Allowed kind={second} />
        </Page>
      );
    if (first === 'app')
      return third ? (
        <Page title={kinds[third].name}>
          <One id={second} kind={third} />
        </Page>
      ) : (
        <Page title={nameOf(second)}>
          <OfApp id={second} />
        </Page>
      );
    const { title, Body } = pages[page];
    return (
      <Page title={title}>
        <Body go={go} />
      </Page>
    );
  }
  return <Stack pages={way} back={() => setWay((before) => before.slice(0, -1))} render={draw} />;
}
