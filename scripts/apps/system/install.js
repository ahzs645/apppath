// The phone's system for one app: what it may use, and the camera, photos,
// sharing, notifications and Face ID that a browser lacks or keeps for itself.
// Apps made for the web find it behind the browser's own functions. Those made
// with Expo find it in expo.js.
import { createPermissions, expoStatus } from './permissions.js';
import { grab, installCamera } from './camera.js';
import { addPhoto, listPhotos, photoURL, toBlob } from './photos.js';
import { pickPhotos, share, takePhoto } from './pickers.js';
import { lookAtFace } from './face.js';
import { installFileFields } from './inputs.js';
import { createCameraView } from './camera-view.js';

export function installSystem(view, settings, { notify, name = 'This App' } = {}) {
  // The whole phone puts this on the frame of each app. See phone/windows.js.
  let host;
  try {
    host = view.frameElement?.appPathPhone;
  } catch {
    // A page of another site holds this one.
  }
  let title = host?.name || name;
  const listeners = new Set();
  const permissions = createPermissions({
    host,
    name: () => title,
    forced(kind) {
      const { camera, location, face, ask } = settings.get();
      if (kind === 'camera' && camera === 'off') return 'no';
      if (kind === 'location' && (location === 'off' || !host)) return settings.place() ? 'yes' : 'no';
      if (kind === 'face' && face === 'off') return 'no';
      return { allow: 'yes', refuse: 'no' }[ask];
    },
    changed: (kind) => listeners.forEach((listener) => listener(kind)),
  });
  // In the whole phone an app asks before it is told where the phone is.
  if (host) settings.guardPlace(() => permissions.request('location'));
  installCamera(view, {
    source: () => settings.get().camera,
    scene: () => settings.get().scene,
    permissions,
  });

  const { navigator } = view;
  const define = (target, key, value) =>
    Object.defineProperty(target, key, { configurable: true, writable: true, value });
  define(navigator, 'canShare', (data = {}) => !!(data.text || data.url || data.title || data.files?.length));
  define(navigator, 'share', async (data = {}) => {
    if (!navigator.canShare(data)) throw new TypeError('There is nothing to share');
    if (!(await share({ ...data, files: [...(data.files || [])] })))
      throw new DOMException('Sharing was cancelled', 'AbortError');
  });
  // A page asks here whether it may use something.
  const query = navigator.permissions?.query?.bind(navigator.permissions);
  const names = {
    camera: 'camera',
    microphone: 'microphone',
    geolocation: 'location',
    notifications: 'notifications',
  };
  if (navigator.permissions)
    define(navigator.permissions, 'query', async (wanted) => {
      const kind = names[wanted?.name];
      if (!kind || (kind === 'location' && !host && settings.place() === undefined)) return query(wanted);
      const status = new view.EventTarget();
      Object.defineProperties(status, {
        name: { value: wanted.name },
        state: {
          get: () => ({ yes: 'granted', once: 'granted', no: 'denied' })[permissions.get(kind)] || 'prompt',
        },
      });
      listeners.add((changed) => {
        if (changed !== kind) return;
        const event = new view.Event('change');
        status.dispatchEvent(event);
        status.onchange?.(event);
      });
      return status;
    });
  const say = (notice) => (host ? host.notify(notice) : notify(notice));
  class PhoneNotification extends view.EventTarget {
    static get permission() {
      return { yes: 'granted', once: 'granted', no: 'denied' }[permissions.get('notifications')] || 'default';
    }
    static async requestPermission(done) {
      await permissions.request('notifications');
      done?.(PhoneNotification.permission);
      return PhoneNotification.permission;
    }
    constructor(title, { body = '', data } = {}) {
      super();
      Object.assign(this, { title, body, data });
      const tell = (type) => {
        const event = new view.Event(type);
        this.dispatchEvent(event);
        this['on' + type]?.(event);
      };
      if (PhoneNotification.permission !== 'granted') return void view.setTimeout(() => tell('error'));
      say({ title, body, pressed: () => tell('click') });
      view.setTimeout(() => tell('show'));
    }
    close() {}
  }
  define(view, 'Notification', PhoneNotification);

  const system = {
    permissions,
    status: (kind) => expoStatus(permissions.get(kind)),
    get inPhone() {
      return !!host;
    },
    set name(next) {
      title = host?.name || next;
    },
    openSettings: host && ((part) => host.openSettings(part)),
    notify: say,
    // An app only writes a place into a photo when it may know it.
    placeForPhoto: () => (permissions.allowed('location') ? settings.place() || undefined : undefined),
    pickPhotos,
    takePhoto: async (options) =>
      (await permissions.request('camera')) ? takePhoto(system, options) : undefined,
    cameraView: (box, options) => createCameraView(box, { system, ...options }),
    addPhoto,
    listPhotos,
    photoURL,
    grab,
    toBlob,
    share,
    face: {
      ready: () => settings.get().face !== 'off',
      check: async () =>
        (await permissions.request('face')) ? lookAtFace(settings.get().face !== 'no') : false,
      // The phone itself needs nobody's leave.
      look: () => lookAtFace(settings.get().face !== 'no'),
    },
    onPermission(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    // For an app that is a web page. PGMaps and TCGer ask the phone itself.
    fileFields: () => installFileFields(view, system, { on: () => settings.get().pick === 'phone' }),
    // Outside the whole phone, choosing a place for it is the permission.
    async mayLocate(ask) {
      if (settings.place() === null) return false;
      if (!host) return true;
      return ask ? permissions.request('location') : permissions.allowed('location');
    },
  };
  return system;
}
