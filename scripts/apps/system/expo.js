// Expo's modules for what a phone has and a page does not: the camera, photos,
// place, sharing, notifications and Face ID. They ask AppPath's system layer, which
// install.js makes. Without it, as in the PeachUI build, they refuse.
import * as React from 'react';

export const system = () => window.AppPathDevice?.system;
const settings = () => window.AppPathDevice?.settings;
export const noop = () => {};
const refusal = { granted: false, status: 'denied', canAskAgain: false, expires: 'never' };
const say = (kind) => system()?.status(kind) ?? refusal;
const ask = async (kind) => {
  await system()?.permissions.request(kind);
  return say(kind);
};
const failed = (text) => Promise.reject(Error(text));
const usePermission = (kind) => () => {
  const [state, set] = React.useState(() => say(kind));
  React.useEffect(() => system()?.onPermission((changed) => changed === kind && set(say(kind))), []);
  const request = React.useCallback(async () => {
    const next = await ask(kind);
    set(next);
    return next;
  }, []);
  return [state, request, React.useCallback(async () => say(kind), [])];
};

export function toBase64(bytes) {
  let text = '';
  for (let at = 0; at < bytes.length; at += 32768)
    text += String.fromCharCode(...bytes.subarray(at, at + 32768));
  return btoa(text);
}

/** `files` is the app's file store, so that a photo can be read as a file too. */
export function pictures(files) {
  // An Image shows this address of the browser, and a File reads it.
  async function keep(blob) {
    const uri = URL.createObjectURL(blob);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    files.set(uri, bytes);
    return { uri, bytes };
  }
  async function read(uri) {
    const own = files.get(uri);
    if (own !== undefined) return new Blob([own]);
    const response = await fetch(uri);
    if (!response.ok) throw Error('The file could not be read');
    return response.blob();
  }

  const exifOf = ({ taken, place, width, height }) => ({
    DateTimeOriginal: new Date(taken - new Date(taken).getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 19)
      .replaceAll('-', ':')
      .replace('T', ' '),
    PixelXDimension: width,
    PixelYDimension: height,
    ...(place && {
      GPSLatitude: Math.abs(place.latitude),
      GPSLatitudeRef: place.latitude < 0 ? 'S' : 'N',
      GPSLongitude: Math.abs(place.longitude),
      GPSLongitudeRef: place.longitude < 0 ? 'W' : 'E',
    }),
  });
  return { keep, read, exifOf };
}

/** Expo's modules. The camera as a part of a screen is in camera-part.jsx. */
export function createExpoSystem(files) {
  const { keep, read, exifOf } = pictures(files);
  async function asset(photo, { base64, exif } = {}) {
    const { uri, bytes } = await keep(photo.blob);
    return {
      uri,
      assetId: photo.id,
      width: photo.width,
      height: photo.height,
      type: 'image',
      fileName: photo.name,
      fileSize: photo.blob.size,
      mimeType: photo.blob.type,
      base64: base64 ? toBase64(bytes) : null,
      exif: exif ? exifOf(photo) : null,
      duration: null,
    };
  }
  const answer = async (photos, options) =>
    photos.length
      ? { canceled: false, assets: await Promise.all(photos.map((photo) => asset(photo, options))) }
      : { canceled: true, assets: null };

  // Editing a picture.
  async function change(uri, actions, { compress = 1, format = 'jpeg', base64 } = {}) {
    const picture = await createImageBitmap(await read(uri));
    let canvas = document.createElement('canvas');
    canvas.width = picture.width;
    canvas.height = picture.height;
    canvas.getContext('2d').drawImage(picture, 0, 0);
    picture.close();
    for (const action of actions) {
      const from = canvas;
      const { width: w, height: h } = from;
      canvas = document.createElement('canvas');
      const paint = (width, height, draw) => {
        canvas.width = Math.max(1, Math.round(width));
        canvas.height = Math.max(1, Math.round(height));
        const context = canvas.getContext('2d');
        context.imageSmoothingQuality = 'high';
        draw(context);
      };
      if (action.resize) {
        const { width = (action.resize.height * w) / h, height = (width * h) / w } = action.resize;
        paint(width, height, (context) => context.drawImage(from, 0, 0, canvas.width, canvas.height));
      } else if (action.crop) {
        const { originX = 0, originY = 0, width, height } = action.crop;
        paint(width, height, (context) => context.drawImage(from, -originX, -originY));
      } else if (action.rotate !== undefined) {
        const turn = (action.rotate * Math.PI) / 180;
        const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
        paint(w * cos + h * sin, w * sin + h * cos, (context) => {
          context.translate(canvas.width / 2, canvas.height / 2);
          context.rotate(turn);
          context.drawImage(from, -w / 2, -h / 2);
        });
      } else if (action.flip) {
        const across = action.flip === 'horizontal';
        paint(w, h, (context) => {
          context.setTransform(across ? -1 : 1, 0, 0, across ? 1 : -1, across ? w : 0, across ? 0 : h);
          context.drawImage(from, 0, 0);
        });
      } else throw Error('ImageManipulator does not know this action');
    }
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/' + format, compress));
    const { uri: made, bytes } = await keep(blob);
    return {
      uri: made,
      width: canvas.width,
      height: canvas.height,
      ...(base64 && { base64: toBase64(bytes) }),
    };
  }
  function manipulate(uri) {
    const actions = [];
    const context = {
      ...Object.fromEntries(
        ['resize', 'rotate', 'flip', 'crop'].map((name) => [
          name,
          (value) => (actions.push({ [name]: value }), context),
        ]),
      ),
      reset: () => ((actions.length = 0), context),
      renderAsync: async () => ({ saveAsync: (options) => change(uri, actions, options) }),
    };
    return context;
  }

  const cameraPermission = {
    getCameraPermissionsAsync: async () => say('camera'),
    requestCameraPermissionsAsync: () => ask('camera'),
  };

  // Notifications show over the app, or on the whole phone.
  let handler;
  const planned = new Map();
  const received = new Set();
  const answered = new Set();
  const listen = (set) => (listener) => {
    set.add(listener);
    return { remove: () => set.delete(listener) };
  };
  async function present(identifier, content) {
    if (!system()?.permissions.allowed('notifications')) return;
    const notification = { date: Date.now(), request: { identifier, content, trigger: null } };
    received.forEach((listener) => listener(notification));
    const how = await handler?.handleNotification?.(notification);
    if (how && !(how.shouldShowBanner ?? how.shouldShowAlert)) return;
    system().notify({
      title: content.title,
      body: content.body,
      pressed: () =>
        answered.forEach((listener) =>
          listener({ notification, actionIdentifier: 'expo.modules.notifications.actions.DEFAULT' }),
        ),
    });
  }
  function wait(trigger) {
    if (!trigger) return 0;
    if (trigger instanceof Date || typeof trigger === 'number') return new Date(trigger) - Date.now();
    if (trigger.seconds) return trigger.seconds * 1000;
    if (trigger.date) return new Date(trigger.date) - Date.now();
    return 0;
  }

  // The browser's own place is not asked for here outside the whole phone, because
  // an app wants it as soon as it opens.
  const known = () => settings()?.place() || (system()?.inPhone && settings()?.place() === undefined);
  const mayLocate = (asked) => async () => {
    if (!known()) return refusal;
    if (asked) await system().mayLocate(true);
    return system().status('location');
  };
  const canLocate = () => known() && system().mayLocate(false);
  const locate = async () =>
    (await canLocate())
      ? new Promise((done) => navigator.geolocation.getCurrentPosition(done, () => done(null)))
      : null;
  const noPlace = () => {
    throw Error('Location is unavailable. Choose a place for the phone, and allow the app to use it.');
  };
  async function watchPositionAsync(options, found) {
    if (!(await canLocate())) noPlace();
    const id = navigator.geolocation.watchPosition(found, noop);
    return { remove: () => navigator.geolocation.clearWatch(id) };
  }

  return {
    'expo-image-picker': {
      MediaType: { images: 'images', videos: 'videos', livePhotos: 'livePhotos' },
      MediaTypeOptions: { All: 'All', Images: 'Images', Videos: 'Videos' },
      CameraType: { front: 'front', back: 'back' },
      launchImageLibraryAsync: async (options = {}) =>
        answer(
          (await system()?.pickPhotos({
            many: options.allowsMultipleSelection,
            limit: options.selectionLimit,
          })) ?? [],
          options,
        ),
      launchCameraAsync: async (options = {}) =>
        answer(
          [
            await system()?.takePhoto({ facing: options.cameraType === 'front' ? 'user' : 'environment' }),
          ].filter(Boolean),
          options,
        ),
      ...cameraPermission,
      getMediaLibraryPermissionsAsync: async () => say('photos'),
      requestMediaLibraryPermissionsAsync: () => ask('photos'),
      useCameraPermissions: usePermission('camera'),
      useMediaLibraryPermissions: usePermission('photos'),
    },
    'expo-camera': {
      useCameraPermissions: usePermission('camera'),
      useMicrophonePermissions: usePermission('microphone'),
      Camera: cameraPermission,
    },
    'expo-image-manipulator': {
      SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
      FlipType: { Horizontal: 'horizontal', Vertical: 'vertical' },
      manipulateAsync: (uri, actions = [], options) => change(uri, actions, options),
      ImageManipulator: { manipulate },
      useImageManipulator: (uri) => React.useMemo(() => manipulate(uri), [uri]),
    },
    'expo-sharing': {
      isAvailableAsync: async () => !!system(),
      async shareAsync(uri, { mimeType = '', dialogTitle } = {}) {
        if (!system()) throw Error('Unavailable in AppPath. Use the native app.');
        const data = await read(uri);
        const name = uri.startsWith('blob:') ? 'Photo.jpg' : uri.split('/').at(-1);
        const file = new File([data], name, { type: mimeType || data.type });
        await system().share({ title: name, about: dialogTitle, files: [file] });
        return {};
      },
    },
    'expo-local-authentication': {
      AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2, IRIS: 3 },
      SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 },
      hasHardwareAsync: async () => !!system(),
      isEnrolledAsync: async () => !!system()?.face.ready(),
      supportedAuthenticationTypesAsync: async () => (system() ? [2] : []),
      getEnrolledLevelAsync: async () => (system()?.face.ready() ? 3 : 0),
      cancelAuthenticate: async () => {},
      async authenticateAsync() {
        if (!system()) return { success: false, error: 'not_available' };
        if (!system().face.ready()) return { success: false, error: 'not_enrolled' };
        return (await system().face.check())
          ? { success: true }
          : { success: false, error: 'authentication_failed' };
      },
    },
    'expo-notifications': {
      AndroidImportance: { HIGH: 4, DEFAULT: 3, LOW: 2, MAX: 5 },
      SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval', DATE: 'date', DAILY: 'daily' },
      DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
      setNotificationHandler: (next) => void (handler = next),
      setNotificationChannelAsync: async () => null,
      getPermissionsAsync: async () => say('notifications'),
      requestPermissionsAsync: () => ask('notifications'),
      // Apple's servers send these, and AppPath has none.
      getExpoPushTokenAsync: () => failed('Push tokens need a real iPhone'),
      getDevicePushTokenAsync: () => failed('Push tokens need a real iPhone'),
      addNotificationReceivedListener: listen(received),
      addNotificationResponseReceivedListener: listen(answered),
      getLastNotificationResponseAsync: async () => null,
      useLastNotificationResponse: () => null,
      getAllScheduledNotificationsAsync: async () =>
        [...planned].map(([identifier, { content, trigger }]) => ({ identifier, content, trigger })),
      async scheduleNotificationAsync({ identifier = crypto.randomUUID(), content, trigger }) {
        const time = Math.max(0, wait(trigger));
        const repeats = trigger?.repeats && time >= 60000;
        clearTimeout(planned.get(identifier)?.timer);
        const run = () => {
          if (!repeats) planned.delete(identifier);
          present(identifier, content);
        };
        // Longer waits than a browser can count never come. The app is closed by then.
        const timer = time > 2 ** 31 - 1 ? undefined : (repeats ? setInterval : setTimeout)(run, time);
        planned.set(identifier, { content, trigger, timer });
        return identifier;
      },
      async cancelScheduledNotificationAsync(identifier) {
        clearTimeout(planned.get(identifier)?.timer);
        planned.delete(identifier);
      },
      async cancelAllScheduledNotificationsAsync() {
        for (const { timer } of planned.values()) clearTimeout(timer);
        planned.clear();
      },
      setBadgeCountAsync: async () => false,
      getBadgeCountAsync: async () => 0,
    },
    'expo-location': {
      Accuracy: { Lowest: 1, Low: 2, Balanced: 3, High: 4, Highest: 5, BestForNavigation: 6 },
      PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
      getForegroundPermissionsAsync: mayLocate(false),
      requestForegroundPermissionsAsync: mayLocate(true),
      // A page stops when nobody sees it, so it never follows a place behind another app.
      getBackgroundPermissionsAsync: async () => refusal,
      requestBackgroundPermissionsAsync: async () => refusal,
      hasStartedLocationUpdatesAsync: async () => false,
      hasServicesEnabledAsync: async () => !!known(),
      getLastKnownPositionAsync: locate,
      getCurrentPositionAsync: async () => (await locate()) ?? noPlace(),
      watchPositionAsync,
      // Only a moving place has a direction. See the routes in views/devices.js.
      async watchHeadingAsync(found) {
        if (!(await canLocate())) return { remove: noop };
        return watchPositionAsync({}, ({ coords: { heading } }) => {
          if (heading !== null) found({ trueHeading: heading, magHeading: heading, accuracy: 3 });
        });
      },
    },
  };
}
