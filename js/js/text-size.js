// Larger text for the whole unit (lesson, activities and quiz). The choice is kept in
// this browser and applied before first paint by a short script in index.html.
export const TEXT_SIZE_KEY = 'libraryweb.text-size';

export function readTextSize(storage = globalThis.localStorage) {
  try { return storage?.getItem(TEXT_SIZE_KEY) === 'large' ? 'large' : 'normal'; } catch { return 'normal'; }
}

export function initTextSize({ root = document.documentElement, storage = globalThis.localStorage } = {}) {
  const toggle = document.getElementById('text-size-toggle');
  if (!toggle) return null;
  const label = size => size === 'large' ? 'החזרה לגודל רגיל' : 'הגדלת טקסט';
  function apply(size, save = true) {
    if (size === 'large') root.dataset.textSize = 'large'; else delete root.dataset.textSize;
    // The visible label states the action, so no pressed state is announced alongside it.
    toggle.lastChild.textContent = ' ' + label(size);
    toggle.querySelector('span').textContent = size === 'large' ? 'א−' : 'א+';
    if (save) { try { storage?.setItem(TEXT_SIZE_KEY, size); } catch { /* Private browsing can deny storage. */ } }
    // Speech bubbles measure their text to split it into pages; let them re-measure.
    window.dispatchEvent(new Event('resize'));
  }
  toggle.removeAttribute('aria-pressed');
  apply(readTextSize(storage), false);
  toggle.addEventListener('click', () => apply(root.dataset.textSize === 'large' ? 'normal' : 'large'));
  return { apply, get size() { return root.dataset.textSize === 'large' ? 'large' : 'normal'; } };
}
