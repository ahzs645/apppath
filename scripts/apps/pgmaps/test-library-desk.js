import assert from 'node:assert/strict';

// The map names the desk and the card names the office. Check the controls
// and the dismissed search in both the public guide and private viewer.
export async function checkLibraryDesk(phone, selected) {
  const control = (name) => phone.getByLabel(name, { exact: true }).last();
  const state = selected ? 'visible' : 'hidden';
  await control('Clear place').waitFor({ state });
  await control('Start here').waitFor({ state });
  await phone.getByTestId('indoor-search').waitFor({ state: 'hidden' });
  for (const name of ['Floor, Floor 1', 'Find a place', 'Directions']) {
    assert(await control(name).isVisible(), name + ' must be visible');
    assert(await control(name).isEnabled(), name + ' must be enabled');
  }
  const body = await phone.locator('body').innerText();
  for (const name of ['Library desk · 05-136', 'Library and archives · 05-136 · Floor 1']) {
    assert.equal(body.includes(name), selected, name);
    assert.equal(await phone.getByText(name, { exact: true }).last().isVisible(), selected, name);
  }
  if (selected) assert(await control('Start here').isEnabled());
}

export async function clearLibraryDesk(phone) {
  await phone.getByLabel('Clear place', { exact: true }).click();
  await checkLibraryDesk(phone, false);
}
