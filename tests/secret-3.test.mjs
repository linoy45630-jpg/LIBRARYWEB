import assert from 'node:assert/strict';
import { subscribeDialogue } from '../js/dialogue-events.js';
import { readFile } from 'node:fs/promises';
import { createTestDocument } from './dom-fixture.mjs';
import { initSecret3 } from '../js/secret-3.js';
import { showFoundBook } from '../js/found-book.js';
import { compareHebrew, normalizeHebrew } from '../js/hebrew-order.js';
import { approved } from '../js/content.js';
import { sampleAuthors, secret3SupportCopy, sampleBook } from '../js/provisional-content.js';

export async function runSecret3Tests() {
  const document = createTestDocument(); globalThis.document = document; globalThis.window = { location: { hash: '' } };
  const section = document.createElement('section'); section.id = 'secret-3'; document.append(section);
  const ids = ['secret-3-card','secret-3-shelf','author-books','author-choices','author-instruction','author-announcement','author-search-path','author-alphabet','secret-3-completion','secret-3-next','assessment-title','found-book-title'];
  const html = await readFile(new URL('../index.html', import.meta.url),'utf8'); const nodes = {};
  ids.forEach(id => { assert.ok(html.includes('id="' + id + '"')); const el = document.createElement(id.endsWith('next') ? 'button' : 'div'); el.id = id; nodes[id] = el; (id === 'assessment-title' ? document : section).append(el); });
  nodes['secret-3-shelf'].hidden = true; nodes['secret-3-completion'].hidden = true; nodes['secret-3-next'].disabled = true;
  // Feedback is shown once, in the owl's bubble; the live region repeats it for screen readers.
  const presented = []; subscribeDialogue(event => { if (event.stage === 'secret-3') presented.push(event); });
  const said = value => presented.at(-1)?.lines[0]?.displayText === value && nodes['author-announcement'].textContent.endsWith(value);
  let completionCalls = 0; initSecret3({ onComplete: () => { completionCalls += 1; } });
  const books = nodes['author-books'], choices = nodes['author-choices']; const surname = section.querySelector('.author-surname');
  const text = node => node.textContent || node.children.map(text).join('');
  const names = () => books.querySelectorAll('strong').map(text); const state = () => section.dataset.searchState;
  const results = []; const check = (test, action) => { action(); results.push({ test, passed: true }); };
  check('Revised six-surname sequence is explicitly Hebrew-sorted', () => {
    const expected = ['אבני','ברגר','ברוך','ברמן','ברק','גולן']; assert.deepEqual(names(),expected); assert.deepEqual([...expected].reverse().sort(compareHebrew),expected); assert.equal(normalizeHebrew('ךםןףץ'),'כמנפצ');
  });
  const initialBooks = [...books.querySelectorAll('button')]; const target = initialBooks[4];
  check('Target exists initially and all existing books have title and author', () => {
    assert.equal(initialBooks.length,6); assert.ok(target.getAttribute('aria-label').includes('סוד הדרקון הכחול')); assert.equal(books.querySelectorAll('.shelf-book-title').length,6); sampleAuthors.forEach(a => assert.ok(a.title && a.firstName && a.surname));
  });
  check('Surname is required before either groups or books can advance', () => {
    assert.equal(state(),'surname'); assert.ok(nodes['secret-3-shelf'].hidden); target.dispatch('click'); assert.equal(state(),'surname'); assert.equal(choices.children.length,0);
  });
  check('The card does not give away the surname: four equal choices, and the others only give a hint', () => {
    const options = section.querySelectorAll('.card-choice'); assert.deepEqual(options.map(o => o.dataset.part), ['title','first-name','surname','genre']);
    assert.ok(options.every(o => o.tagName === 'button' && o.getAttribute('aria-pressed') === 'false' && !o.getAttribute('aria-label')));
    for (const part of ['title','first-name','genre']) { options.find(o => o.dataset.part === part).click(); assert.equal(state(),'surname'); assert.ok(nodes['secret-3-shelf'].hidden); assert.ok(said(secret3SupportCopy.surnameHints[part])); }
  });
  check('Surname click shows the original shelf and highlights first letter', () => { surname.click(); assert.equal(state(),'first-letter'); assert.equal(nodes['secret-3-shelf'].hidden,false); assert.equal(text(surname.querySelector('mark')),'ב'); assert.ok(said(approved.secret3SurnameCorrect)); });
  check('Repeated first-letter errors do not advance', () => { for (const i of [0,2,0]) choices.children[i].click(); assert.equal(state(),'first-letter'); assert.equal(names().length,6); });
  check('First-letter choice narrows to B without removing the target', () => { choices.children[1].click(); assert.equal(state(),'second-letter'); assert.deepEqual(names(),['ברגר','ברוך','ברמן','ברק']); assert.ok(books.querySelectorAll('button').includes(target)); assert.equal(text(surname.querySelector('mark')),'ר'); });
  check('Wrong second letters allow retries and do not complete', () => { choices.children[0].click(); choices.children[2].click(); assert.equal(state(),'second-letter'); assert.equal(completionCalls,0); });
  check('Third-letter comparison highlights one letter per name and keeps target unselected', () => { choices.children[1].click(); assert.equal(state(),'comparison'); assert.deepEqual(books.querySelectorAll('mark').map(text),['ג','ו','מ','ק']); assert.equal(books.querySelectorAll('.found-book').length,0); });
  check('Existing books become selectable only at the final search step', () => { choices.children[0].click(); assert.equal(state(),'find-book'); assert.equal(nodes['author-instruction'].textContent,approved.secret3FindPrompt); books.querySelectorAll('button').forEach(b => assert.equal(b.disabled,false)); });
  check('Wrong existing book compares the relevant third letter with unlimited retry', () => { const wrong = books.querySelectorAll('button')[0]; for(let i=0;i<4;i++)wrong.click(); assert.equal(state(),'find-book'); assert.ok(said('כל השמות בקבוצה מתחילים בבר. בשם ברק האות השלישית היא ק׳, ובשם ברגר האות השלישית היא ג׳. נסו שוב.')); assert.equal(completionCalls,0); });
  check('Correct existing book is highlighted, not inserted or replaced', () => { target.click(); assert.equal(state(),'completed'); assert.equal(books.querySelectorAll('button').length,4); assert.ok(books.querySelectorAll('button').includes(target)); assert.equal(books.querySelectorAll('.found-book')[0],target); assert.equal(nodes['found-book-title'].textContent,'סוד הדרקון הכחול'); assert.ok(said(approved.secret3Correct)); assert.equal(completionCalls,1); });
  check('Success: the owl alone says the closing once, and the found book is celebrated (no copy of the owl lines below the bubble)', () => { assert.deepEqual(presented.at(-1).lines.map(line => line.displayText),[approved.secret3Correct,approved.secret3ClosingOwl]); assert.ok(presented.at(-1).lines.every(line => line.character === 'owl')); const done=nodes['secret-3-completion'].children; assert.equal(done.length,1); assert.ok(done[0].className.includes('found-book-celebration')); assert.equal(done[0].querySelector('h2').textContent,'מצאתם את הספר!'); assert.equal(done[0].querySelector('.found-book-next').disabled,false); assert.ok(!done[0].textContent.includes(approved.secret3ClosingOwl)); const count=presented.length; target.dispatch('click'); assert.equal(presented.length,count); assert.equal(completionCalls,1); });
  check('Sorted shelf and enabled assessment navigation remain functional', () => { assert.deepEqual([...names()].sort(compareHebrew),names()); nodes['secret-3-next'].click(); assert.equal(window.location.hash,'assessment'); assert.equal(document.activeElement,nodes['assessment-title']); });
  check('With motion, the quiz opens only after the found-book animation ends', () => {
    let later = null; let opened = false; const host = document.createElement('div');
    let wentOn = false; showFoundBook({ container: host, book: sampleBook, windowRef: { matchMedia: () => ({ matches: false }) }, schedule: fn => { later = fn; }, onDone: () => { opened = true; }, onNext: () => { wentOn = true; } });
    const go = host.children[0].querySelector('.found-book-next'); assert.equal(opened, false); assert.equal(go.disabled, true); go.click(); assert.equal(wentOn, false); assert.ok(host.children[0].className.includes('is-playing'));
    later(); assert.equal(opened, true); assert.equal(go.disabled, false); go.click(); assert.equal(wentOn, true); assert.ok(host.children[0].className.includes('is-done'));
    const still = document.createElement('div'); let now = false; showFoundBook({ container: still, book: sampleBook, windowRef: { matchMedia: () => ({ matches: true }) }, onDone: () => { now = true; } }); assert.equal(now, true);
  });
  const source = await readFile(new URL('../js/secret-3.js',import.meta.url),'utf8');
  check('Old gap and insertion interaction is removed', () => { assert.equal(source.includes('insertionGaps'),false); assert.equal(source.includes('insertion-gap'),false); assert.equal(books.querySelectorAll('.insertion-gap').length,0); });
  const spec=await readFile(new URL('../docs/inspection/revised-spec-2026-11-09.txt',import.meta.url),'utf8')+await readFile(new URL('../docs/inspection/owl-only-revision-2026-12-11.txt',import.meta.url),'utf8');
  check('Approved revised Secret 3 strings match the new specification', () => { ['secret3SurnamePrompt','secret3SurnameCorrect','secret3FirstPrompt','secret3NarrowPrompt','secret3FindPrompt','secret3Correct','secret3Incorrect','secret3ClosingOwl','secret3Introduction'].forEach(key=>assert.ok(spec.includes(approved[key]),key)); });
  return results;
}
