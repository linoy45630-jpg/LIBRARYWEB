// The owl is the single visual guide. Dialogue speaker metadata remains intact
// for narration and approved copy, but it no longer creates a second mascot.
const illustrations = { owl: 'assets/derived/components/owl-welcome.png' };
export function createCharacters(documentRef = document) {
  const group = documentRef.createElement('div'); group.className = 'guide-characters'; group.setAttribute('aria-hidden', 'true');
  const figures = {};
  for (const [id, source] of Object.entries(illustrations)) {
    const figure = documentRef.createElement('div'); figure.className = 'guide-character'; figure.dataset.character = id;
    const image = documentRef.createElement('img'); image.src = source; image.alt = ''; image.width = id === 'owl' ? 490 : 432; image.height = id === 'owl' ? 503 : 710;
    figure.append(image); group.append(figure); figures[id] = figure;
  }
  return { element: group,
    place(character, target) { if (target) target.append(figures[character] || figures.owl); },
    restore() { for (const figure of Object.values(figures)) group.append(figure); },
    set(character, state = 'idle', expression = 'idle') {
    for (const [id, figure] of Object.entries(figures)) {
      figure.dataset.state = state; figure.classList.add('is-active');
      figure.dataset.expression = expression;
      const source = illustrations[id];
      if ((figure.children[0].getAttribute?.('src') || figure.children[0].src) !== source) figure.children[0].src = source;
      figure.children[0].width = 490;
      figure.dataset.artwork = 'default';
    }
  } };
}
