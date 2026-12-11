import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createTestDocument } from './dom-fixture.mjs';
import { approved } from '../js/content.js';
import { sampleBook } from '../js/provisional-content.js';
import { createBookCard } from '../js/components.js';
import { initSecret2 } from '../js/secret-2.js';
import { subscribeDialogue } from '../js/dialogue-events.js';

// Exercises production event handlers. Native keyboard/pointer input and CSS
// layout must be verified separately in a real desktop/mobile browser.
export async function runSecret2Tests() {
  const document = createTestDocument();
  globalThis.document = document;
  globalThis.window = { location: { hash: '' } };
  const section = document.createElement('section'); section.id = 'secret-2'; document.append(section);
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const nodes = {};
  for (const id of ['genre-shelves', 'genre-announcement', 'secret-2-transition', 'secret-2-next', 'secret-3-title']) {
    assert.ok(html.includes(`id="${id}"`), `Missing markup: ${id}`);
    const node = document.createElement(id.includes('next') ? 'button' : 'div'); node.id = id; nodes[id] = node;
    (id === 'secret-3-title' ? document : section).append(node);
  }
  // Feedback is shown once, in the owl's bubble: no separate feedback box below it.
  assert.equal(html.includes('id="genre-feedback"'), false);
  nodes['secret-2-transition'].hidden = true; nodes['secret-2-next'].disabled = true;
  section.append(createBookCard(sampleBook));
  const presented = []; const unsubscribe = subscribeDialogue(event => { if (event.stage === 'secret-2') presented.push(event); });
  const lastBubble = () => presented.at(-1)?.lines.map(line => line.displayText);
  let completionCalls = 0;
  initSecret2({ onComplete: () => { completionCalls += 1; } });
  const buttons = nodes['genre-shelves'].children;
  const field = section.querySelector('.book-field-genre');
  const hasClass = (element, name) => element.className.split(' ').includes(name);
  const results = [];
  const check = (test, action) => { action(); results.push({ test, passed: true }); };
  check('Book card displays fantasy and no invented publication year', () => {
    assert.equal(field.textContent, 'פנטזיה'); assert.equal(section.querySelector('.book-field-year').textContent, '—');
  });
  check('Four native shelf buttons with real Hebrew signs', () => {
    assert.equal(buttons.length, 4);
    assert.deepEqual(buttons.map(b => b.querySelector('.shelf-sign').textContent), ['בלשות', 'הרפתקאות', 'פנטזיה', 'ספרי מידע']);
    buttons.forEach(b => { assert.equal(b.tagName, 'button'); assert.equal(b.type, 'button'); assert.equal(b.disabled, false); });
  });
  check('Transition is initially locked, including dispatched clicks', () => {
    nodes['secret-2-next'].dispatch('click'); assert.equal(window.location.hash, ''); assert.ok(nodes['secret-2-transition'].hidden);
  });
  check('Wrong selection: the owl says the approved feedback, without completing', () => {
    buttons[0].click(); assert.deepEqual(lastBubble(), [approved.secret2Incorrect]); assert.equal(presented.at(-1).reveal, true);
    assert.ok(nodes['secret-2-next'].disabled);
    assert.equal(hasClass(field, 'field-highlight'), false); assert.equal(hasClass(field, 'genre-hint'), false); assert.equal(completionCalls, 0); assert.ok(nodes['secret-2-transition'].hidden);
    assert.ok(hasClass(buttons[0], 'is-incorrect')); assert.equal(buttons[0].querySelector('.genre-state').textContent, 'נסו שוב');
  });
  check('Repeated wrong attempts remain available and are announced again', () => {
    let previous = nodes['genre-announcement'].textContent;
    for (const index of [0, 0, 1, 3, 1]) {
      buttons[index].click(); assert.deepEqual(lastBubble(), [approved.secret2Incorrect]);
      assert.notEqual(nodes['genre-announcement'].textContent, previous); previous = nodes['genre-announcement'].textContent;
      assert.ok(nodes['secret-2-next'].disabled); assert.ok(nodes['secret-2-transition'].hidden);
      buttons.forEach(b => assert.notEqual(b.getAttribute('aria-disabled'), 'true'));
      assert.equal(hasClass(buttons[2], 'is-correct'), false); assert.ok(hasClass(field, 'genre-hint')); assert.equal(completionCalls, 0);
    }
  });
  check('Correct selection highlights shelf and genre, and the owl continues to the next secret', () => {
    buttons[2].click();
    assert.deepEqual(lastBubble(), [approved.secret2Correct, approved.secret2Transition]);
    assert.ok(presented.at(-1).lines.every(line => line.character === 'owl'));
    assert.ok(hasClass(buttons[2], 'is-correct')); assert.ok(hasClass(field, 'field-highlight'));
    assert.equal(buttons[2].getAttribute('aria-pressed'), 'true'); assert.equal(buttons[2].querySelector('.genre-state').textContent, 'המדף המתאים');
    assert.equal(buttons.filter(b => hasClass(b, 'is-incorrect')).length, 0);
    assert.equal(nodes['secret-2-next'].disabled, false);
    // No copy of the dialogue is added under the bubble.
    assert.ok(nodes['secret-2-transition'].hidden); assert.equal(nodes['secret-2-transition'].children.length, 0);
  });
  check('Subsequent selections cannot contradict success or repeat dialogue', () => {
    const announcement = nodes['genre-announcement'].textContent, count = presented.length;
    for (const button of buttons) { assert.equal(button.getAttribute('aria-disabled'), 'true'); button.dispatch('click'); }
    assert.equal(nodes['genre-announcement'].textContent, announcement); assert.equal(presented.length, count); assert.equal(completionCalls, 1);
  });
  check('Enabled next button targets the existing Secret 3 heading', () => {
    nodes['secret-2-next'].click(); assert.equal(window.location.hash, 'secret-3'); assert.equal(document.activeElement, nodes['secret-3-title']);
  });
  unsubscribe();
  const specification = await readFile(new URL('../docs/inspection/revised-spec-2026-11-09.txt', import.meta.url), 'utf8') + await readFile(new URL('../docs/inspection/owl-only-revision-2026-12-11.txt', import.meta.url), 'utf8');
  for (const key of ['secret2Introduction', 'secret2Explanation', 'secret2Prompt', 'secret2Incorrect', 'secret2Correct', 'secret2Transition']) assert.ok(specification.includes(approved[key]), key);
  results.push({ test: 'All Secret 2 dialogue is present verbatim in the authoritative extraction', passed: true });
  return results;
}
