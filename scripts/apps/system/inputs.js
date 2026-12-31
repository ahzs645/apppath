// A web app asks for a photo with a file field. Expo's image picker does so in a browser.
// In the phone the field opens the phone's photos, or its camera, as the app on iOS would.
import { pickPhotos } from './pickers.js';

export const wantsPicture = ({ accept = '' }) => /image\/|\.(?:jpe?g|png|heic|webp)/i.test(accept);

export function installFileFields(view, system, { on }) {
  view.addEventListener(
    'click',
    async (event) => {
      const field = event.target;
      if (field?.type !== 'file' || field.dataset.own || field.disabled || !on() || !wantsPicture(field))
        return;
      event.preventDefault();
      // Expo sends a click that nobody can prevent. A field that is off opens nothing.
      if (!event.defaultPrevented) {
        field.disabled = true;
        view.setTimeout(() => (field.disabled = false));
      }
      const photos = field.hasAttribute('capture')
        ? [
            await system.takePhoto({ facing: field.getAttribute('capture') === 'user' ? 'front' : 'back' }),
          ].filter(Boolean)
        : await pickPhotos({ many: field.multiple });
      if (!photos.length) return field.dispatchEvent(new view.Event('cancel', { bubbles: true }));
      const files = new view.DataTransfer();
      for (const { blob, name } of photos)
        files.items.add(new view.File([blob], name || 'photo.jpg', { type: blob.type }));
      field.files = files.files;
      for (const type of ['input', 'change']) field.dispatchEvent(new view.Event(type, { bubbles: true }));
    },
    true,
  );
}
