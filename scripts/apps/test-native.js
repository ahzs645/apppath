// React Native's own controls on the iPhone page, in a small app made here.
// The sizes and colours were measured in the iOS 27.2 Simulator.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';

const base = new URL('lab/pgmaps-uikit/', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const out = process.env.NATIVE_OUT || 'dist/native';
mkdirSync(out, { recursive: true });
const app = `
import { useState } from 'react';
import { ActivityIndicator, Button, DynamicColorIOS, FlatList, Platform, PlatformColor, Switch, Text, TextInput, useAnimatedValue, View } from 'react-native';
export default function App() {
  const [on, turn] = useState(false);
  const [refreshing, refresh] = useState(false);
  const [asked, ask] = useState(0);
  const [pressed, press] = useState(0);
  const [words, write] = useState('Bold and plain');
  const moved = useAnimatedValue(3);
  Object.assign(window, { moved: moved.__getValue(), result: { on, asked, pressed, words }, stop: () => refresh(false), constants: Platform.constants });
  return <View style={{ flex: 1, paddingTop: 70, padding: 20, gap: 12, backgroundColor: DynamicColorIOS({ light: '#fffffe', dark: '#010101' }) }} testID="page">
    <Button title="Press me" onPress={() => press(pressed + 1)} />
    <Button title="Not now" disabled onPress={() => press(99)} />
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <Switch testID="switch" value={on} onValueChange={turn} trackColor={{ true: '#0000ff' }} accessibilityLabel="Own colour" />
      <Switch testID="stuck" value onValueChange={() => {}} /><Switch testID="off" value disabled />
      <ActivityIndicator testID="small" /><ActivityIndicator testID="large" size="large" color="#ff0000" />
      <ActivityIndicator testID="still" animating={false} />
    </View>
    <TextInput testID="input" placeholder="Name" style={{ borderWidth: 1 }} />
    <TextInput testID="inside" onChangeText={write}><Text style={{ fontWeight: '700' }}>Bold</Text> and plain</TextInput>
    <Text testID="empty" /><View testID="bright" style={{ filter: [{ brightness: 1.5 }, { contrast: 2 }] }} /><Text testID="colour" style={{ color: PlatformColor('notAColour', 'systemRedColor') }}>Red</Text>
    <Text testID="cut" numberOfLines={1} style={{ width: 120 }}>A line that does not fit in here</Text>
    <Text testID="fit" numberOfLines={1} adjustsFontSizeToFit style={{ width: 160 }}>A line that is made to fit in here</Text>
    <View style={{ height: 300 }}><FlatList testID="list" data={Array.from({ length: 30 }, (_, i) => i)} keyExtractor={String}
      refreshing={refreshing} onRefresh={() => { ask(asked + 1); refresh(true); }}
      renderItem={({ item }) => <Text testID={'row-' + item} style={{ height: 40, color: PlatformColor('label') }}>{'Row ' + item}</Text>} /></View>
  </View>;
}`;
const { outputFiles } = await build({
  stdin: { contents: app, loader: 'jsx', resolveDir: process.cwd() },
  bundle: true, write: false, format: 'iife', globalName: 'MobileApp', jsx: 'automatic',
  external: ['react', 'react/jsx-runtime', 'react-native'],
  banner: { js: '(()=>{const require=name=>globalThis.AppPathModules[name];' },
  footer: { js: 'globalThis.mountMobile?.(MobileApp.default);})();' },
});
const browser = await chromium.launch({ executablePath: chromePath() });
try {
  await Promise.all(['light', 'dark'].map(check));
} finally {
  await browser.close();
}

async function check(colorScheme) {
  const context = await browser.newContext({ viewport: { width: 402, height: 874 }, colorScheme, hasTouch: true });
  await context.route('**/lab/pgmaps-web/bundle.js*', (route) =>
    route.fulfill({ body: Buffer.from(outputFiles[0].contents), contentType: 'text/javascript' }));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base.href);
  const at = (id) => page.getByTestId(id);
  await at('row-0').waitFor();
  const dark = colorScheme === 'dark';
  const css = (id, name) => at(id).evaluate((el, name) => getComputedStyle(el)[name], name);
  const result = () => page.evaluate(() => window.result);

  // The fill is painted in a canvas, which carries the colour.
  assert.equal(await at('page').locator('> canvas').evaluate((el) => getComputedStyle(el).color), dark ? 'rgb(1, 1, 1)' : 'rgb(255, 255, 254)', 'DynamicColorIOS');
  assert.equal(await css('page', 'paddingTop'), '70px', 'paddingTop wins over padding');
  assert.equal(await css('colour', 'color'), dark ? 'rgb(255, 66, 69)' : 'rgb(255, 56, 60)', 'PlatformColor');
  assert.equal(await page.evaluate(() => window.constants.interfaceIdiom), 'phone');

  assert.equal(await page.evaluate(() => window.moved), 3);
  assert.equal(await css('bright', 'filter'), 'brightness(1.5)', 'iOS leaves out the contrast');

  // Coloured text and no capitals or box.
  const button = page.getByRole('button', { name: 'Press me' });
  const look = await button.evaluate((el) => {
    const text = [...el.querySelectorAll('[dir]')].at(-1), style = getComputedStyle(text);
    return [style.color, style.fontSize, style.textTransform, getComputedStyle(el).backgroundColor];
  });
  assert.deepEqual(look, ['rgb(0, 122, 255)', '18px', 'none', 'rgba(0, 0, 0, 0)']);
  await button.tap();
  assert(await page.getByRole('button', { name: 'Not now' }).isDisabled());
  await page.getByRole('button', { name: 'Not now' }).tap({ force: true });
  assert.equal((await result()).pressed, 1);

  // A switch follows its app: one that refuses goes back.
  const box = await at('switch').boundingBox();
  assert.deepEqual([box.width, box.height], [63, 28]);
  await at('switch').tap();
  await page.waitForFunction(() => window.result.on);
  assert.equal(await at('switch').getAttribute('aria-checked'), 'true');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-testid=switch]')).backgroundColor === 'rgb(0, 0, 255)');
  await at('stuck').tap();
  assert.equal(await at('stuck').getAttribute('aria-checked'), 'true');
  assert.equal(await css('stuck', 'backgroundColor'), dark ? 'rgb(48, 209, 88)' : 'rgb(52, 199, 89)');
  assert.equal(await css('off', 'opacity'), '0.5');

  const spinner = (id) => at(id).locator('svg').evaluate((el) => {
    const { width, height } = el.getBoundingClientRect();
    return [width, height, el.childElementCount, el.getAttribute('stroke'), getComputedStyle(el).visibility];
  });
  assert.deepEqual(await spinner('small'), [20, 20, 8, '#999999', 'visible']);
  assert.deepEqual(await spinner('large'), [35, 35, 8, '#ff0000', 'visible']);
  assert.equal((await spinner('still'))[4], 'hidden');

  await at('input').focus();
  assert.equal(await css('input', 'outlineStyle'), 'none');
  assert.equal(await css('input', 'color'), 'rgb(0, 0, 0)');
  assert.equal(await at('inside').inputValue(), 'Bold and plain');
  await at('inside').fill('Changed');
  assert.equal((await result()).words, 'Changed');
  assert((await at('empty').boundingBox()).height > 14, 'An empty text is one line high');

  // The browser cuts a line at its full size and makes the other one smaller.
  const line = (id) => at(id).evaluate((el) => {
    const words = el.querySelector('span');
    return { full: words.offsetWidth < el.clientWidth, size: parseFloat(getComputedStyle(words).fontSize) };
  });
  assert.deepEqual(await line('cut'), { full: false, size: 14 });
  const fit = await line('fit');
  assert(fit.full && fit.size < 14 && fit.size > 9, JSON.stringify(fit));
  await page.screenshot({ path: `${out}/controls-${colorScheme}.png` });

  // Pull the list down far enough and it asks once, and keeps room for the spinner.
  const list = await at('list').boundingBox();
  const row = async () => (await at('row-0').boundingBox()).y - list.y;
  const session = await context.newCDPSession(page);
  const touch = (type, y) => session.send('Input.dispatchTouchEvent', { type, touchPoints: y == null ? [] : [{ x: 200, y }] });
  const pull = async (far) => {
    await touch('touchStart', list.y + 20);
    for (let i = 1; i <= 10; i++) await touch('touchMove', list.y + 20 + (far * i) / 10);
    await touch('touchEnd');
    await page.waitForTimeout(400);
  };
  await pull(60);
  assert.equal((await result()).asked, 0, 'A short pull does not refresh');
  assert.equal(await row(), 0);
  await pull(280);
  assert.equal((await result()).asked, 1);
  assert.equal(await row(), 60);
  await page.screenshot({ path: `${out}/refresh-${colorScheme}.png` });
  await page.evaluate(() => window.stop());
  await page.waitForTimeout(400);
  assert.equal(await row(), 0);
  // The list still scrolls, and a pull from further down only scrolls it.
  await at('list').evaluate((el) => { el.scrollTop = 200; });
  await pull(60);
  assert.equal((await result()).asked, 1);
  assert.deepEqual(errors, []);
  await context.close();
  console.log('React Native controls', colorScheme, 'ok');
}
