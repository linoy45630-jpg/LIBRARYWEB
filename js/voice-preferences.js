const STORAGE_KEY = 'libraryweb.voice-preferences.v1';
export function hebrewVoices(synthesis) {
  return (synthesis?.getVoices?.() || []).filter(voice => /^(he|iw)(-|_|$)/i.test(voice.lang))
    .sort((a, b) => Number(/^he-IL$/i.test(b.lang)) - Number(/^he-IL$/i.test(a.lang)) || Number(b.default) - Number(a.default) || a.name.localeCompare(b.name));
}
function knownFemaleHebrewVoice(voice) {
  return /(?:hila|הילה)/i.test(`${voice?.name || ''} ${voice?.voiceURI || ''}`);
}
export function createVoicePreferences({ synthesis = globalThis.speechSynthesis, storage } = {}) {
  let values = {};
  try {
    storage ??= globalThis.localStorage;
    const parsed = JSON.parse(storage?.getItem(STORAGE_KEY) || '{}');
    values = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch { values = {}; }
  function get(speaker) { return values[speaker] || {}; }
  function set(speaker, preference) {
    if (speaker !== 'owl') return;
    values[speaker] = { voiceURI: preference.voiceURI || '', verifiedFemale: speaker === 'owl' && preference.verifiedFemale === true, pronunciationVerified: preference.pronunciationVerified === true };
    try { storage?.setItem(STORAGE_KEY, JSON.stringify(values)); } catch { /* Private browsing can deny storage. */ }
  }
  function resolve(speaker, override) {
    const available = hebrewVoices(synthesis), preference = override || get(speaker);
    const selected = available.find(voice => voice.voiceURI && voice.voiceURI === preference.voiceURI);
    // Web Speech exposes no standard gender property. The ינשופה therefore
    // prefers common Hebrew female voice names and keeps a generic Hebrew fallback.
    const female = speaker === 'owl' ? available.find(knownFemaleHebrewVoice) : null;
    const selectedFemale = selected && knownFemaleHebrewVoice(selected) ? selected : null;
    const voice = selectedFemale || female || available[0] || null;
    return { voice, verifiedFemale: !!voice && (knownFemaleHebrewVoice(voice) || (!!selectedFemale && preference.verifiedFemale === true)),
      pronunciationVerified: !!selectedFemale && preference.pronunciationVerified === true, fallback: !selectedFemale };
  }
  return { get, set, resolve, voices: () => hebrewVoices(synthesis) };
}
