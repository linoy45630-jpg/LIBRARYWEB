const STORAGE_KEY = 'libraryweb.voice-preferences.v1';
export function hebrewVoices(synthesis) {
  return (synthesis?.getVoices?.() || []).filter(voice => /^(he|iw)(-|_|$)/i.test(voice.lang))
    .sort((a, b) => Number(/^he-IL$/i.test(b.lang)) - Number(/^he-IL$/i.test(a.lang)) || Number(b.default) - Number(a.default) || a.name.localeCompare(b.name));
}
function knownMaleHebrewVoice(voice) {
  return /(?:asaf|אסף|avri|עברי)/i.test(`${voice?.name || ''} ${voice?.voiceURI || ''}`);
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
    if (!['owl', 'tuli'].includes(speaker)) return;
    values[speaker] = { voiceURI: preference.voiceURI || '', verifiedMale: speaker === 'owl' && preference.verifiedMale === true, pronunciationVerified: preference.pronunciationVerified === true };
    try { storage?.setItem(STORAGE_KEY, JSON.stringify(values)); } catch { /* Private browsing can deny storage. */ }
  }
  function resolve(speaker, override) {
    const available = hebrewVoices(synthesis), preference = override || get(speaker);
    const selected = available.find(voice => voice.voiceURI && voice.voiceURI === preference.voiceURI);
    // Web Speech exposes no standard gender property. The ינשופון therefore
    // prefers common Hebrew male voice names and keeps a generic Hebrew fallback.
    const male = speaker === 'owl' ? available.find(knownMaleHebrewVoice) : null;
    const selectedMale = selected && knownMaleHebrewVoice(selected) ? selected : null;
    const voice = selectedMale || male || available[0] || null;
    return { voice, verifiedMale: !!voice && (knownMaleHebrewVoice(voice) || (!!selectedMale && preference.verifiedMale === true)),
      pronunciationVerified: !!selectedMale && preference.pronunciationVerified === true, fallback: !selectedMale };
  }
  return { get, set, resolve, voices: () => hebrewVoices(synthesis) };
}
