// How loud the phone is, and the notes of an alarm.
import { get, set } from './state.js';

export const loudest = 16;

/** The sound of videos and of pages with sound in the apps goes with the volume. */
function applyVolume() {
  for (const frame of document.querySelectorAll('.ph-frame iframe'))
    try {
      for (const media of frame.contentDocument.querySelectorAll('audio, video'))
        media.volume = get().volume / loudest;
    } catch {
      // Another site's page keeps its own.
    }
}
export function setVolume(volume) {
  set({ volume: Math.max(0, Math.min(loudest, volume)) });
  applyVolume();
}
let sound;
/** Two notes, as loud as the phone is. A browser plays them once you touched the page. */
export function ring() {
  const loud = get().volume / loudest;
  if (!loud || !navigator.userActivation?.hasBeenActive) return;
  sound ||= new AudioContext();
  const start = sound.currentTime + 0.05;
  for (let i = 0; i < 6; i++) {
    const [note, gain] = [sound.createOscillator(), sound.createGain()];
    const at = start + Math.floor(i / 2) * 0.7 + (i % 2) * 0.17;
    note.frequency.value = i % 2 ? 1175 : 880;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud * 0.25, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
    note.connect(gain).connect(sound.destination);
    note.start(at);
    note.stop(at + 0.55);
  }
}
