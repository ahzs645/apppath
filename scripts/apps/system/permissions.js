// What an app may use. In the whole phone the phone keeps the answers, for each
// app, and shows them in Settings. An app that is open on its own asks once and
// forgets the answer when it closes.
import { presentAlert } from '../controls/alert.js';

// The words under each question. An iPhone shows the app's own reason here.
export const kinds = {
  camera: {
    name: 'Camera',
    ask: 'Would Like to Access the Camera',
    why: 'It gets the sample camera, or the one you choose in Settings.',
  },
  microphone: {
    name: 'Microphone',
    ask: 'Would Like to Access the Microphone',
    why: 'AppPath gives it silence.',
  },
  photos: {
    name: 'Photos',
    ask: 'Would Like to Access Your Photo Library',
    why: 'It sees the photos of this phone and none of your computer’s.',
  },
  location: {
    name: 'Location Services',
    ask: 'Would Like to Use Your Location',
    why: 'It gets the place that you choose for this phone.',
  },
  notifications: {
    name: 'Notifications',
    ask: 'Would Like to Send You Notifications',
    why: 'They show on this phone only.',
  },
  motion: {
    name: 'Motion & Fitness',
    ask: 'Would Like to Access Your Motion & Fitness Activity',
    why: 'It gets the tilt that you choose for this phone.',
  },
  face: { name: 'Face ID', ask: 'Would Like to Use Face ID', why: 'Settings decides whether it knows you.' },
};

// The question, as iOS puts it. Answers 'yes', 'once' or 'no'.
export function askPermission(app, kind) {
  const { ask, why } = kinds[kind];
  const answers =
    kind === 'location'
      ? [
          { text: 'Allow Once', value: 'once' },
          { text: 'Allow While Using App', value: 'yes', isPreferred: true },
          { text: 'Don’t Allow', value: 'no' },
        ]
      : [
          { text: 'Don’t Allow', value: 'no' },
          { text: 'Allow', value: 'yes', isPreferred: true },
        ];
  return new Promise((done) =>
    presentAlert(
      `“${app}” ${ask}`,
      why,
      answers.map(({ value, ...button }) => ({ ...button, onPress: () => done(value) })),
      { onDismiss: () => done('no') },
    ),
  );
}

/** `forced` says 'no' for what a setting of the phone turns off. */
export function createPermissions({ host, name, forced = () => undefined, changed = () => {} }) {
  const own = new Map();
  const waiting = new Map();
  const get = (kind) =>
    (own.get(kind) === 'yes' && forced(kind) !== 'no' && 'yes') ||
    (forced(kind) ?? host?.permission(kind) ?? own.get(kind) ?? 'ask');
  return {
    get,
    // The phone's own Camera app never has to ask.
    trust: (kind) => own.set(kind, 'yes'),
    allowed: (kind) => ['yes', 'once'].includes(get(kind)),
    // Two questions about the same thing are one question.
    async request(kind) {
      const now = get(kind);
      if (now !== 'ask') return now !== 'no';
      if (!waiting.has(kind))
        waiting.set(
          kind,
          (host ? host.ask(kind) : askPermission(name(), kind)).then((answer) => {
            waiting.delete(kind);
            if (!host) own.set(kind, answer);
            changed(kind);
            return answer !== 'no';
          }),
        );
      return waiting.get(kind);
    },
  };
}

/** The same as Expo's modules say it. */
export function expoStatus(permission) {
  const granted = permission === 'yes' || permission === 'once';
  return {
    granted,
    status: granted ? 'granted' : permission === 'ask' ? 'undetermined' : 'denied',
    canAskAgain: permission !== 'no',
    expires: 'never',
  };
}
