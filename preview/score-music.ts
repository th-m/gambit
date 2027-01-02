// PLACEHOLDER. Everything here goes when Gambit has its own music (SoundSculpt issue 7469).
import type { Music } from "@soundsculpt/sdk/score/player";
import { starterMusic } from "@soundsculpt/sdk/score/starter/music";

const rate = 24_000;

/** A chord and some air that grow until the moment they lead into. Made from a formula, so nobody has rights in it. */
function swell(seconds: number, notes: number[], air: number) {
  const frames = Math.round(seconds * rate);
  const file = new DataView(new ArrayBuffer(44 + frames * 2));
  const words = (at: number, text: string) => [...text].forEach((c, i) => file.setUint8(at + i, c.charCodeAt(0)));
  words(0, "RIFF"); file.setUint32(4, 36 + frames * 2, true); words(8, "WAVEfmt ");
  file.setUint32(16, 16, true); file.setUint16(20, 1, true); file.setUint16(22, 1, true);
  file.setUint32(24, rate, true); file.setUint32(28, rate * 2, true); file.setUint16(32, 2, true); file.setUint16(34, 16, true);
  words(36, "data"); file.setUint32(40, frames * 2, true);
  let wind = 0;
  for (let i = 0; i < frames; i++) {
    const t = i / rate, left = seconds - t;
    wind += air * (Math.random() * 2 - 1 - wind);
    const chord = notes.reduce((sum, note) => sum + Math.sin(2 * Math.PI * 440 * 2 ** ((note - 69) / 12) * t), 0) / notes.length;
    // The last 20 ms fall away, so the end never clicks.
    file.setInt16(44 + i * 2, 32767 * 0.3 * (t / seconds) ** 3 * Math.min(1, left / 0.02) * (chord + wind), true);
  }
  return file.buffer;
}

export const placeholderMusic: Music = {
  ...starterMusic,
  recordings: {
    ...starterMusic.recordings,
    "swell-night": () => swell(2, [33, 40, 45], 0.03), // Low and dark.
    "swell-day": () => swell(2, [64, 71, 76], 0.5), // High and open.
    "swell-day-short": () => swell(1, [64, 71, 76], 0.5),
    "swell-vote": () => swell(2, [45, 52, 57], 0.15),
    "swell-vote-short": () => swell(1, [45, 52, 57], 0.15),
  },
};
