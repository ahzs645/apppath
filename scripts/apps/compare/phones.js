// Hidden phones that draw a version of TCGer from its source, one for each
// side. A phone stays open and goes from one sample screen to the next, because
// reading all of the source again for each would take seconds.
import { galleryPrograms } from '../views/programs.js';
import { filesOf } from './words.js';
import { phoneAddress, phoneSize, usual } from '../views/settings.js';

export const settings = { ...usual, scheme: 'light', clock: 'test' };
export const size = phoneSize(settings);
const prepare = galleryPrograms();
const samples = new Set(['TCGer/AppPathPreviews.swift']);
const address = (view) =>
  phoneAddress(
    { url: 'lab/instant/?' + new URLSearchParams({ view }) },
    settings,
    'page',
    new URL('../../', location.href),
  );

// Puts a version into a frame and waits until its screen is there. Returns what
// went wrong, if anything did.
export async function openPhone(frame, { files, name, sha, url }, view, stopped = () => false) {
  // What instant/page/source.js looks for, instead of asking GitHub itself.
  frame.appPathSource = { given: true, name, ref: sha, url, files };
  frame.appPathFeedback = () => {};
  prepare(frame, 'Instant');
  frame.src = address(view);
  const until = Date.now() + 60000;
  while (Date.now() < until && !stopped()) {
    await new Promise((next) => setTimeout(next, 60));
    const doc = frame.contentDocument;
    if (!doc?.documentElement || doc.URL === 'about:blank') continue;
    if (doc.documentElement.dataset.instant === 'ready') return undefined;
    const wrong = doc.querySelector('#status[data-error]')?.textContent;
    if (wrong) return wrong;
  }
  return 'It took too long to open.';
}

export function createSide(stage, version) {
  let frame;
  const close = () => {
    frame?.remove();
    frame = undefined;
  };
  return {
    version,
    close,
    // One screen: { picture, tree, missing }, or { error }.
    async draw(view, stopped) {
      if (!frame) {
        frame = document.createElement('iframe');
        frame.className = 'hidden-phone';
        frame.tabIndex = -1;
        frame.setAttribute('aria-hidden', 'true');
        frame.title = 'Hidden phone';
        frame.width = size[0];
        frame.height = size[1];
        stage.append(frame);
        const error = await openPhone(frame, version, view, stopped);
        if (error) {
          close();
          return { error };
        }
      }
      const phone = frame.contentWindow.appPathInstant;
      try {
        const { picture, error } = phone.picture(view, 1);
        if (error) return { error };
        // The sample screens are AppPath's own, and name the view that they show.
        if (phone.missing(samples).some((text) => text.startsWith('Cannot find ')))
          return { error: 'This version has no such screen, or the preview cannot read its code.' };
        const tree = phone.tree();
        const files = filesOf(tree);
        return { picture, tree, files, missing: phone.missing(files) };
      } catch (error) {
        // The engine stops for good when it fails, so the next screen gets a new phone.
        console.warn(version.name + ' could not draw ' + view, error);
        close();
        return { error: 'The preview stopped while it drew this screen.' };
      }
    },
    // The screen that was just drawn, as a picture for the page.
    async show(drawn, scale) {
      const { picture } = scale === 1 ? drawn : frame.contentWindow.appPathInstant.picture('', scale);
      const canvas = document.createElement('canvas');
      Object.assign(canvas, { width: picture.width, height: picture.height });
      canvas.getContext('2d').putImageData(picture, 0, 0);
      const blob = await new Promise((next) => canvas.toBlob(next, 'image/webp', 0.93));
      if (!blob) throw Error('No picture');
      return URL.createObjectURL(blob);
    },
  };
}
