// Exercise the same in-memory SwiftUI editor at full size and inside a scaled phone.
import assert from 'node:assert/strict';

export async function tapSwift(page, ios, name) {
  const label = (value) => ios.locator('[aria-label="' + value + '"]').first();
  await label(name).waitFor({ state: 'attached' });
  // The UIKitWeb accessibility overlay exposes the bounds of canvas buttons.
  // Use the device's input at their center, including any frame scaling.
  const rect = await label(name).boundingBox();
  assert.ok(rect?.width > 0 && rect?.height > 0, name + ' has no target');
  const x = rect.x + rect.width / 2,
    y = rect.y + rect.height / 2;
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await page.waitForTimeout(250);
}
export async function editBinder(page, ios) {
  const label = (name) => ios.locator('[aria-label="' + name + '"]').first();
  const wait = (name) => label(name).waitFor({ state: 'attached' });
  const tap = (name) => tapSwift(page, ios, name);
  await tap('Collections');
  await tap('New Binder');
  await wait('Binder Name');
  const palette = await ios
    .locator('#app button[aria-label]')
    .evaluateAll((nodes) =>
      nodes.map((n) => n.ariaLabel).filter((name) => !['Create', 'Cancel'].includes(name)),
    );
  assert.equal(palette.length, 18);
  assert.equal(new Set(palette).size, 18);
  assert(!palette.includes('Color'));
  await tap('Create');
  await wait('Binder Name');
  await label('Binder Name').fill('  FIRST    editions ');
  await wait('A binder already has this name.');
  await tap('Create');
  await wait('Binder Name');
  await label('Binder Name').fill('  My   trades ');
  await label('Description (optional)').fill('Summer collection');
  await label('Description (optional)').blur();
  await page.waitForTimeout(300);
  await tap('Teal');
  await tap('Create');
  await wait('My trades');
  await wait('Summer collection');
  await wait('No cards yet');
  await tap('Add card');
  await tap('Moon Twilight Magic Add');
  await wait('Twilight');
  await wait('$10.00');
  await tap('Home');
  await wait('Folder BINDERS 3');
  await wait('Square On Square TOTAL COPIES 13');
  await wait('Dollarsign Circle Fill EST. VALUE $139.00');
  await wait('My trades');
  console.log('OK 18 unique colors, name validation, binder creation and card totals');
}
