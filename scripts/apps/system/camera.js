// The camera of the phone. It shows a sample scene, a photo of the library or this
// computer's own camera, and gives apps a normal stream through getUserMedia.
import { paintFace, paintScene } from './scene.js';
import { listPhotos } from './photos.js';

export const cameraSources = ['sample', 'photo', 'browser', 'off'];
const refused = () => new DOMException('Permission denied', 'NotAllowedError');

/** A stream of 960 by 1280 points, as a phone held upright gives. */
async function draw(source, facing, scene) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 960, height: 1280 });
  const context = canvas.getContext('2d');
  let picture;
  if (source === 'photo' && facing !== 'user') {
    const [photo] = (await listPhotos()).filter(({ kind }) => kind === 'image');
    if (photo) picture = await createImageBitmap(photo.blob);
  }
  const began = performance.now();
  function paint() {
    const time = (performance.now() - began) / 1000;
    if (!picture)
      return (facing === 'user' ? paintFace : paintScene)(context, 960, 1280, {
        kind: scene(),
        seed: 4,
        time,
      });
    const scale = Math.max(960 / picture.width, 1280 / picture.height) * 1.02;
    const [w, h] = [picture.width * scale, picture.height * scale];
    const sway = Math.sin(time * 0.7) * 6;
    context.drawImage(picture, (960 - w) / 2 + sway, (1280 - h) / 2, w, h);
  }
  paint();
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const timer = setInterval(paint, calm ? 500 : 1000 / 24);
  const stream = canvas.captureStream(24);
  const [track] = stream.getVideoTracks();
  // Nobody hears of it when a page stops a track, so ask the track itself.
  const stop = track.stop.bind(track);
  track.stop = () => {
    clearInterval(timer);
    picture?.close();
    stop();
  };
  const facts = track.getSettings.bind(track);
  track.getSettings = () => ({ ...facts(), width: 960, height: 1280, facingMode: facing });
  return stream;
}
function silence(view) {
  const context = new view.AudioContext();
  const [track] = context.createMediaStreamDestination().stream.getAudioTracks();
  const stop = track.stop.bind(track);
  track.stop = () => (stop(), context.close());
  return track;
}
const wantedFacing = (video) => {
  const wanted = video?.facingMode;
  return [wanted?.exact, wanted?.ideal, wanted].flat().includes('user') ? 'user' : 'environment';
};

export function installCamera(view, { source, scene, permissions }) {
  const { navigator } = view;
  const media = navigator.mediaDevices || new view.EventTarget();
  const real = media.getUserMedia?.bind(media);
  const realDevices = media.enumerateDevices?.bind(media);
  const live = new Set();
  async function open(constraints = {}) {
    const { video, audio } = constraints;
    if (!video && !audio) throw new TypeError('Ask for the camera or the microphone');
    if (video && !(await permissions.request('camera'))) throw refused();
    if (audio && !(await permissions.request('microphone'))) throw refused();
    if (source() === 'browser') {
      if (!real) throw new DOMException('This browser has no camera here', 'NotFoundError');
      return real(constraints);
    }
    const stream = video ? await draw(source(), wantedFacing(video), scene) : new view.MediaStream();
    if (audio) stream.addTrack(silence(view));
    for (const old of live) if (!old.active) live.delete(old);
    live.add(stream);
    return stream;
  }
  const devices = async () => {
    if (source() === 'browser' && realDevices) return realDevices();
    if (source() === 'off') return [];
    const known = permissions.allowed('camera');
    return [
      ['back', 'Back Camera'],
      ['front', 'Front Camera'],
    ].map(([id, label]) => ({
      deviceId: known ? id : '',
      groupId: 'phone',
      kind: 'videoinput',
      label: known ? label : '',
      toJSON() {
        return { ...this };
      },
    }));
  };
  Object.defineProperties(media, {
    getUserMedia: { configurable: true, value: open },
    enumerateDevices: { configurable: true, value: devices },
  });
  if (!navigator.mediaDevices)
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: media });
  view.addEventListener('pagehide', () => {
    for (const stream of live) for (const track of stream.getTracks()) track.stop();
  });
  return { open };
}

/** What a video shows now, as a picture. `mirror` is for the front camera. */
export function grab(video, { mirror, zoom = 1 } = {}) {
  const [w, h] = [video.videoWidth, video.videoHeight];
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const context = canvas.getContext('2d');
  if (mirror) context.setTransform(-1, 0, 0, 1, w, 0);
  const [cw, ch] = [w / zoom, h / zoom];
  context.drawImage(video, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, w, h);
  return canvas;
}
