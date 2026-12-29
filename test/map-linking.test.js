import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import { build } from 'esbuild';
import { createOpenURL } from '../scripts/apps/controls/linking.js';

function fixture() {
  const opens = [];
  const browser = {
    document: { hidden: false },
    navigator: { userActivation: { isActive: true } },
    open(...args) {
      opens.push(args);
      return null; // The expected result with noopener.
    },
  };
  return { browser, opens, openURL: createOpenURL(browser) };
}

test('web links open once inside the gesture and expose no opener or referrer', async () => {
  const { browser, opens, openURL } = fixture();
  const target = 'https://mapterhorn.com/attribution';
  const result = openURL(target);
  browser.navigator.userActivation.isActive = false;
  assert.deepEqual(opens, [[target, '_blank', 'noopener,noreferrer']]);
  assert.equal(await result.catch(assert.fail), undefined);
  // Older browsers without userActivation still enforce their own popup policy.
  delete browser.navigator.userActivation;
  await openURL('http://example.test/field?q=map#source');
  assert.equal(opens[1][0], 'http://example.test/field?q=map#source');
});

test('hidden and expired gestures never open a browsing context', async () => {
  const { browser, opens, openURL } = fixture();
  const target = 'https://example.test/';
  browser.document.hidden = true;
  await assert.rejects(openURL(target), /active page/);
  browser.document.hidden = false;
  browser.navigator.userActivation.isActive = false;
  await assert.rejects(openURL(target), /active page/);
  assert.deepEqual(opens, []);
});

test('invalid or credentialed destinations reject without echoing their contents', async () => {
  const { opens, openURL } = fixture();
  for (const target of [
    '',
    undefined,
    {},
    '/map',
    '//example.test/',
    'https://',
    'https://[invalid',
    'mailto:person@example.test',
    'javascript:alert(1)',
    'file:///tmp/map',
    'data:text/plain,map',
    'https://user:secret@example.test/',
    'https://user@example.test/',
    'memory:cache/preview.png',
  ]) {
    await assert.rejects(openURL(target), { message: 'Unable to open this link.' });
  }
  assert.deepEqual(opens, []);
});

test('browser exceptions are safe promise rejections', async () => {
  const { browser, openURL } = fixture();
  browser.open = (url) => {
    throw Error('Provider diagnostic ' + url);
  };
  const failure = await openURL('https://example.test/?location=private').catch((error) => error);
  assert.equal(failure.message, 'Unable to open this link.');
  assert.doesNotMatch(failure.stack, /private|diagnostic/);
});

const entry = resolve(
  process.env.MOBILE_SOURCES || '.sources/mobile',
  'pgmaps/apps/mobile/src/components/native/directions.ts',
);
test(
  'the pinned iOS directions actions handle cancel, provider choice and open failure',
  {
    skip: !existsSync(entry) && 'Install the pinned PGMaps source with scripts/apps/setup.sh',
  },
  async () => {
    const { outputFiles } = await build({
      entryPoints: [entry],
      platform: 'node',
      format: 'cjs',
      bundle: true,
      write: false,
      tsconfigRaw: { compilerOptions: {} },
      external: ['react-native'],
    });
    const { browser, openURL, opens } = fixture();
    const alerts = [];
    const module = { exports: {} };
    compileFunction(outputFiles[0].text, ['module', 'exports', 'require'])(module, module.exports, (id) => {
      assert.equal(id, 'react-native');
      return {
        Alert: { alert: (title, message, actions) => alerts.push({ title, message, actions }) },
        Linking: { openURL },
      };
    });
    const select = (text) => {
      module.exports.directions({ name: 'Public park', lat: 49.25, lng: -123.1 });
      const prompt = alerts.pop();
      assert.equal(prompt.title, 'Directions');
      const button = prompt.actions.find((action) => action.text === text);
      assert(button);
      button.onPress?.();
    };
    select('Cancel');
    assert.equal(opens.length, 0);
    select('Apple Maps');
    select('Google Maps');
    assert.deepEqual(
      opens.map(([url]) => url),
      [
        'https://maps.apple.com/?daddr=49.25,-123.1',
        'https://www.google.com/maps/dir/?api=1&destination=49.25,-123.1',
      ],
    );
    browser.open = () => {
      throw Error('blocked');
    };
    select('Apple Maps');
    await Promise.resolve();
    assert.deepEqual(
      alerts.map(({ title }) => title),
      ['Unable to open directions'],
    );
  },
);
