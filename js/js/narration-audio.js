import { narrationManifest } from './narration-manifest.js';

// Recorded narration is matched to on-screen copy, so dialogue data stays unchanged.
export function narrationKey(text = '') {
  return String(text).replace(/[֑-ׇ]/g, '').replace(/\s+/g, ' ').trim();
}
export function lookupNarration(text, manifest = narrationManifest) {
  return manifest[narrationKey(text)] || null;
}

// Map a character position in the displayed text to a time in the recording.
// Words carry [startMs, endMs, chars]; the cut is placed in the nearest natural pause.
export function narrationTimeAt(fraction, recording) {
  if (fraction <= 0) return 0;
  if (fraction >= 1) return null;
  const words = recording?.words || [];
  if (!words.length) {
    if (!recording?.duration) return null;
    const estimate = fraction * recording.duration, pauses = recording.pauses || [];
    // Without word timings, snap the estimate to the closest silence in the recording.
    const pause = pauses.reduce((best, time) => best === null || Math.abs(time - estimate) < Math.abs(best - estimate) ? time : best, null);
    return (pause ?? estimate) / 1000;
  }
  const total = words.reduce((sum, word) => sum + word[2], 0) || 1;
  let seen = 0, best = null;
  for (let i = 0; i < words.length - 1; i++) {
    seen += words[i][2];
    const gap = words[i + 1][0] - words[i][1];
    const score = Math.abs(seen / total - fraction) - Math.min(gap, 600) / 4000;
    if (!best || score < best.score) best = { score, time: (words[i][1] + words[i + 1][0]) / 2 };
  }
  return best ? best.time / 1000 : null;
}
