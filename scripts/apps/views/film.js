// A video of the phone while it does something. The browser asks first, and
// then films this tab cut to the phone. Only Chrome and Edge can do that.
export const kinds = ['video/mp4;codecs=avc1.640033', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];

export const canFilm = () =>
  'CropTarget' in globalThis && 'MediaRecorder' in globalThis && !!navigator.mediaDevices?.getDisplayMedia;

// Returns an explanation if there is no video.
export async function film(element, { act, save, name }) {
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 60 },
      audio: false,
      preferCurrentTab: true,
    });
  } catch {
    return 'The browser did not allow a video of this tab.';
  }
  try {
    const [track] = stream.getVideoTracks();
    try {
      await track.cropTo(await CropTarget.fromElement(element));
    } catch {
      return 'Choose this tab when the browser asks what to film.';
    }
    const type = kinds.find((kind) => MediaRecorder.isTypeSupported(kind));
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8e6 });
    const parts = [];
    recorder.ondataavailable = ({ data }) => data.size && parts.push(data);
    const stopped = new Promise((done) => (recorder.onstop = done));
    recorder.start(1000);
    await act();
    // The last screen stays for a moment.
    await new Promise((next) => setTimeout(next, 900));
    if (recorder.state !== 'inactive') recorder.stop();
    await stopped;
    const url = URL.createObjectURL(new Blob(parts, { type: type.split(';')[0] }));
    save(url, name + (type.includes('mp4') ? '.mp4' : '.webm'));
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return undefined;
  } finally {
    for (const track of stream.getTracks()) track.stop();
  }
}
