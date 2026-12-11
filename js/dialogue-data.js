// Visible copy stays verbatim. Vowelled candidates require listening verification
// for the selected voice before the speech controller uses them.
import { lookupNarration } from './narration-audio.js';

export function pronunciationCandidate(text) {
  return text.replaceAll('ספרייה', 'סִפרייה').replaceAll('ספרים', 'סְפָרִים')
    .replaceAll('שלושה', 'שְׁלוֹשָׁה').replaceAll('סודות', 'סוֹדוֹת');
}
export function normalizeDialogue(entry) {
  const source = typeof entry === 'string' ? { displayText: entry } : entry;
  const displayText = source.displayText ?? source.text ?? '';
  const speaker = source.speaker ?? source.character ?? 'owl';
  // Recorded narration is matched to the on-screen line, so content files stay unchanged.
  const recording = source.audioSrc || source.audio ? null : lookupNarration(displayText);
  const audioSrc = source.audioSrc ?? source.audio ?? recording?.src ?? null;
  return { ...source, displayText, speechText: source.speechText ?? pronunciationCandidate(displayText), speaker,
    audioSrc, recording: source.recording ?? recording, voicePreference: source.voicePreference ?? null,
    // Compatibility for existing learning modules; there is one canonical copy.
    text: displayText, character: speaker, audio: audioSrc };
}
