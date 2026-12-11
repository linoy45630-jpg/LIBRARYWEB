// Celebration when the learner finds the book at the end of Secret 3: a full-screen
// pop-up in which the book leaves the shelf, turns to show its illustrated cover, and
// sparkles appear. Its button to the quiz opens only when the animation has finished
// (immediately with reduced motion). Without dialog support it is shown in place.
const COVER = 'assets/derived/components/blue-dragon-cover.svg';
export const CELEBRATION_MS = 2800;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function reducedMotion(windowRef) {
  try { return !windowRef?.matchMedia || windowRef.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch { return true; }
}

export function showFoundBook({ container, book, onDone = () => {}, onNext = null, nextLabel = 'לבוחן המסכם',
  windowRef = globalThis.window, schedule = globalThis.setTimeout }) {
  const celebration = element('div', 'found-book-celebration');
  const heading = element('h2', 'found-book-heading', 'מצאתם את הספר!');
  heading.id = 'found-book-heading'; heading.tabIndex = -1;

  const stage = element('div', 'found-book-stage');
  stage.setAttribute('aria-hidden', 'true');
  const volume = element('div', 'found-book-volume');
  const cover = element('div', 'found-book-cover');
  const art = element('img'); art.src = COVER; art.alt = ''; art.width = 300; art.height = 420;
  cover.append(art, element('span', 'found-book-cover-title', book.title), element('span', 'found-book-cover-author', `${book.firstName} ${book.surname}`));
  volume.append(element('div', 'found-book-pages'), cover, element('div', 'found-book-spine'));
  const sparkles = element('div', 'found-book-sparkles');
  for (let i = 0; i < 12; i++) { const s = element('span'); s.setAttribute('style', `--i: ${i}`); sparkles.append(s); }
  stage.append(element('div', 'found-book-glow'), volume, sparkles);

  // Text alternative for the illustration, read once by screen readers.
  const caption = element('p', 'found-book-caption', `${book.title} מאת ${book.firstName} ${book.surname}, על מדף ה${book.genre}.`);
  celebration.append(heading, stage, caption);

  const next = onNext ? element('button', 'asset-button found-book-next', nextLabel) : null;
  if (next) { next.type = 'button'; next.disabled = true; next.addEventListener('click', () => { if (!next.disabled) onNext(); }); celebration.append(next); }

  // Full-screen pop-up where supported; otherwise the celebration sits in the page.
  let dialog = null;
  if (document.body && typeof document.createElement('dialog').showModal === 'function') {
    dialog = element('dialog', 'found-book-dialog');
    dialog.setAttribute('aria-labelledby', heading.id);
    const close = element('button', 'found-book-close', '×'); close.type = 'button'; close.setAttribute('aria-label', 'סגירה וחזרה לעמוד');
    close.addEventListener('click', () => dialog.close());
    dialog.append(close, celebration);
    dialog.addEventListener('close', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  } else {
    celebration.setAttribute('role', 'group'); celebration.setAttribute('aria-labelledby', heading.id);
    container.replaceChildren(celebration); container.hidden = false;
  }

  const still = reducedMotion(windowRef);
  const base = 'found-book-celebration';
  celebration.className = `${base} ${still ? 'is-still' : 'is-playing'}`;
  heading.focus?.({ preventScroll: true });
  if (!dialog) celebration.scrollIntoView?.({ block: 'center', behavior: still ? 'auto' : 'smooth' });

  let finished = false;
  const finish = () => {
    if (finished) return; finished = true;
    celebration.className = `${base} is-done`;
    if (next) { next.disabled = false; next.focus?.({ preventScroll: true }); }
    onDone();
  };
  if (still) finish(); else schedule(finish, CELEBRATION_MS);
  return { element: celebration, dialog, next, finish, close: () => dialog?.close() };
}
