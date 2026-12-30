// Writes a recording as an automated test: a Maestro flow for the real iPhone
// app, or a Playwright test for this site.
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
// Counts, prices and dates change between runs. Match any number.
const steady = (name, number = '\\d[\\d.,]*') =>
  name
    .split(/(\d[\d.,]*)/)
    .map((part, i) => (i % 2 ? number : escape(part)))
    .join('');
const quote = (text) => JSON.stringify(text);
const roles = {
  field: ['textbox', 'searchbox'],
  choice: ['combobox'],
};
const comment = (text) => text.replace(/\s+/g, ' ');

export function playwrightTest({ row, steps, settings = '', site }) {
  const lines = [];
  const control = ({ kind, name, nth = 0 }) =>
    (roles[kind] || [kind])
      .map(
        (role) =>
          `app.getByRole(${quote(role)}, { name: /^\\s*${steady(name).replaceAll(' ', '\\s+')}\\s*$/ })`,
      )
      .reduce((a, b) => `${a}.or(${b})`) + `.nth(${nth})`;
  const spot = (at) => `...(await on(${at.slice(0, 2).join(', ')}))`;
  for (const step of steps) {
    const { do: kind } = step;
    if (kind === 'tap' && step.name) {
      // UIKitWeb draws on a canvas under its controls, so the canvas takes the tap.
      lines.push(`await ${control(step)}.click({ force: true });`);
    } else if (kind === 'tap') lines.push(`await page.mouse.click(${spot(step.at)});`);
    else if (kind === 'hold') {
      if (step.name)
        lines.push(`await ${control(step)}.click({ force: true, delay: ${Math.round(step.ms)} });`);
      else lines.push(`await page.mouse.click(${spot(step.at)}, { delay: ${Math.round(step.ms)} });`);
    } else if (kind === 'drag') {
      lines.push(`await page.mouse.move(${spot(step.at)});`, 'await page.mouse.down();');
      for (const stop of step.path) lines.push(`await page.mouse.move(${spot(stop)}, { steps: 4 });`);
      lines.push('await page.mouse.up();');
    } else if (kind === 'scroll') {
      lines.push(`await page.mouse.move(${spot(step.at)});`);
      if (step.zoom) lines.push("await page.keyboard.down('Control');");
      lines.push(`await page.mouse.wheel(${step.by.join(', ')});`);
      if (step.zoom) lines.push("await page.keyboard.up('Control');");
    } else if (kind === 'see') {
      const text = `/${escape(step.text).replaceAll(' ', '\\s+')}/i`;
      lines.push(`await expect(app.getByText(${text}).or(app.getByLabel(${text})).first()).toBeVisible();`);
      continue;
    } else if (kind === 'type') {
      const text = step.secret ? "process.env.TEST_PASSWORD ?? ''" : quote(step.text);
      lines.push(
        step.name
          ? `await ${control({ kind: 'field', ...step })}.fill(${text});`
          : `await page.keyboard.insertText(${text});`,
      );
    } else if (kind === 'key') lines.push(`await page.keyboard.press(${quote(step.key)});`);
    lines.push('await settle();');
  }
  return `// Recorded in AppPath on “${comment(row.title)}”.
// Run it with: npx playwright test
import { expect, test } from '@playwright/test';

const site = process.env.APPPATH_URL ?? ${quote(site)};
test.use({ viewport: { width: 1280, height: 1100 } });

test(${quote(row.app + ': ' + row.title)}, async ({ page }) => {
  test.setTimeout(120_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(new URL(${quote('AppPath-Views.html' + (settings && '?' + settings) + '#' + row.id)}, site).href);
  await expect(page.locator('#state')).toHaveAttribute('data-phase', 'ready', { timeout: 90_000 });
  const phone = page.locator('#phone iframe');
  const app = phone.contentFrame();
  const settle = () => page.waitForTimeout(700);
  // A place on the phone, in hundredths of its width and height.
  const on = async (x, y) => {
    const box = await phone.boundingBox();
    return [box.x + (box.width * x) / 100, box.y + (box.height * y) / 100];
  };

  ${lines.join('\n  ')}

  expect(errors).toEqual([]);
});
`;
}

const bundles = {
  PGMaps: 'com.ahmadjalil.pgmaps',
  TCGer: 'firstform.TCGer',
  Android: 'com.ahmadjalil.tcger',
};
export function maestroFlow({ row, steps }) {
  const percent = ([x, y]) => `"${Math.round(x)}%,${Math.round(y)}%"`;
  // UIKitWeb joins the texts of one control with spaces. An iPhone uses commas.
  const matcher = ({ name, nth }) =>
    `\n    text: ${quote(steady(name, '[0-9][0-9.,]*').replaceAll(' ', ',? '))}` +
    (nth ? `\n    index: ${nth}` : '');
  const out = [];
  for (const step of steps) {
    const press = step.do === 'hold' ? 'longPressOn' : 'tapOn';
    if (step.do === 'tap' || step.do === 'hold')
      out.push(`- ${press}:` + (step.name ? matcher(step) : `\n    point: ${percent(step.at)}`));
    else if (step.do === 'drag')
      out.push(
        `- swipe:\n    start: ${percent(step.at)}\n    end: ${percent(step.path.at(-1))}\n    duration: ${Math.max(100, Math.round(step.path.at(-1)[2]))}`,
      );
    else if (step.do === 'scroll' && step.zoom)
      out.push('# Maestro cannot pinch. Zoom with the buttons of the map instead.');
    else if (step.do === 'scroll') {
      // A finger moves against the content. One swipe covers most of a screen.
      const part = (n) => Math.max(-60, Math.min(60, n));
      const [x, y] = [part((-100 * step.by[0]) / 402), part((-100 * step.by[1]) / 874)];
      const from = [50 - x / 2, 50 - y / 2];
      const times = Math.max(1, Math.round(Math.max(Math.abs(step.by[0]) / 241, Math.abs(step.by[1]) / 524)));
      for (let i = 0; i < Math.min(times, 12); i++)
        out.push(`- swipe:\n    start: ${percent(from)}\n    end: ${percent([from[0] + x, from[1] + y])}`);
    } else if (step.do === 'type') {
      if (step.name) out.push('- tapOn:' + matcher(step));
      out.push('- eraseText', '- inputText: ' + (step.secret ? '${PASSWORD}' : quote(step.text)));
    } else if (step.do === 'see') {
      out.push(`- assertVisible:\n    text: ${quote(`.*${escape(step.text).replaceAll(' ', ',? ')}.*`)}`);
      continue;
    } else if (step.do === 'key' && step.key === 'Enter') out.push('- pressKey: Enter');
    out.push('- waitForAnimationToEnd');
  }
  return `# Recorded in AppPath on “${comment(row.title)}” in ${row.app}.
# Start the app on that screen, or add the taps that lead to it first.
appId: ${bundles[row.app]}
---
- launchApp
${out.join('\n')}
`;
}
