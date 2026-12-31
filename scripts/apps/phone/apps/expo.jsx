import React, { useEffect, useRef, useState } from 'react';
import { Group, Page, Row } from '../kit.jsx';
import { set, useStore } from '../state.js';
import { phone } from '../link.js';

const usual = 'http://localhost:8081';
/** The address as somebody writes it, or nothing. */
export function serverAddress(text) {
  try {
    const url = new URL(
      text
        .trim()
        .replace(/^exps?:/, 'http:')
        .replace(/^(?![a-z]+:\/\/)/i, 'http://'),
    );
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

// `npm run expo` puts this page and the server of the app at one address. The app then
// has the phone's camera, place and settings. See EXPO.md.
const joined = () => window.appPathExpo;

function Project({ url, frame }) {
  const box = useRef(null);
  useEffect(() => {
    const view = document.createElement('iframe');
    view.title = 'Expo app';
    view.allow = 'camera; geolocation; clipboard-write';
    phone.join(view, 'expo');
    view.src = url;
    box.current.append(view);
    frame.current = view;
    return () => view.remove();
  }, [url]);
  return <div ref={box} className="ph-project" />;
}

export function Expo() {
  const { expo } = useStore();
  const [url, open] = useState(() => (joined() ? '/' : null));
  const [text, setText] = useState(expo || usual);
  const [problem, setProblem] = useState('');
  const frame = useRef(null);
  const connect = () => {
    const address = serverAddress(text);
    if (!address) return setProblem('Write an address such as ' + usual);
    if (location.protocol === 'https:' && !/^(https:|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(address))
      return setProblem('A secure page can only open https or this computer.');
    setProblem('');
    set({ expo: address });
    open(address);
  };
  return url ? (
    <Project url={url} frame={frame} />
  ) : (
    <Page title="Expo" large>
      <Group
        title="Development server"
        note={problem || 'Start your project with “npx expo start --web”. Its web version opens here.'}
      >
        <div className="ph-row">
          <input
            type="url"
            inputMode="url"
            autoCapitalize="none"
            aria-label="Address of the server"
            value={text}
            onChange={({ target }) => setText(target.value)}
            onKeyDown={({ key }) => key === 'Enter' && connect()}
          />
        </div>
        <Row title={<span className="ph-link">Open</span>} label="Open" more={false} onPress={connect} />
      </Group>
      <Group
        title="With the camera and the location"
        note="An app at another address runs without the phone’s camera, photos, location and settings. This command brings both together on your own computer."
      >
        <Row title={<code>npm run expo -- {usual}</code>} />
      </Group>
    </Page>
  );
}
