import { presentDialogue } from './dialogue-events.js';
import { approved } from './content.js';
import { sampleBook } from './provisional-content.js';

export function initSecret2({ onComplete = () => {} } = {}) {
  const section = document.querySelector('#secret-2');
  const shelves = section.querySelector('#genre-shelves');
  const announcement = section.querySelector('#genre-announcement');
  const transition = section.querySelector('#secret-2-transition');
  const next = section.querySelector('#secret-2-next');
  const genreField = section.querySelector('.book-field-genre');
  const feedback = document.createElement('p');
  feedback.className = 'activity-feedback'; feedback.hidden = true;
  feedback.setAttribute('role', 'status'); shelves.insertAdjacentElement('afterend', feedback);
  let completed = false;
  let lastSelection = null;
  let attempts = 0;
  let incorrectAttempts = 0;

  // Native buttons provide Enter/Space activation. The shelf artwork is unchanged.
  const buttons = approved.genres.map(genre => {
    const shelf = document.createElement('button');
    shelf.type = 'button'; shelf.className = 'genre-shelf';
    shelf.setAttribute('aria-label', `מדף ${genre}`);
    shelf.setAttribute('aria-pressed', 'false');
    const sign = document.createElement('span'); sign.className = 'shelf-sign'; sign.textContent = genre;
    const spines = document.createElement('span'); spines.className = 'decorative-spines'; spines.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 7; i++) spines.append(document.createElement('span'));
    const state = document.createElement('span'); state.className = 'genre-state';
    shelf.append(sign, spines, state); shelves.append(shelf);
    shelf.addEventListener('click', () => {
      // Keep success immutable, including for dispatched/programmatic clicks.
      if (completed) return;
      lastSelection = shelf;
      attempts += 1;
      buttons.forEach(button => {
        button.classList.toggle('is-incorrect', false);
        button.setAttribute('aria-pressed', 'false');
        button.querySelector('.genre-state').textContent = '';
      });
      const correct = genre === sampleBook.genre;
      shelf.setAttribute('aria-pressed', 'true');
      shelf.classList.toggle('is-incorrect', !correct);
      shelf.classList.toggle('is-correct', correct);
      state.textContent = correct ? 'המדף המתאים' : 'נסו שוב';
      const message = correct ? approved.secret2Correct : approved.secret2Incorrect;
      feedback.textContent = message; feedback.hidden = false; feedback.dataset.state = correct ? 'correct' : 'incorrect';
      // Feedback appears once, in the owl's bubble; the live region repeats it for screen readers.
      if (!correct) presentDialogue('secret-2', { character: 'owl', text: message, expression: 'thinking' }, { reveal: true });
      // Attempt number ensures repeated identical errors produce a changed live
      // region without changing or duplicating the visible approved dialogue.
      announcement.textContent = `ניסיון ${attempts}. ${message}`;
      if (!correct) {
        incorrectAttempts += 1;
        if (incorrectAttempts >= 2) genreField.classList.add('genre-hint');
        return;
      }
      completed = true;
      genreField.classList.toggle('genre-hint', false);
      genreField.classList.add('field-highlight');
      buttons.forEach(button => button.setAttribute('aria-disabled', 'true'));
      presentDialogue('secret-2', [{ character: 'owl', text: approved.secret2Correct, expression: 'encouraging' }, approved.secret2Transition], { reveal: true });
      next.disabled = false;
      onComplete();
    });
    return shelf;
  });

  next.addEventListener('click', () => {
    if (!completed) return;
    window.location.hash = 'secret-3';
    const heading = document.querySelector('#secret-3-title');
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  });
}
