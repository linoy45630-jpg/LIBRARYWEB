import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTestDocument } from './dom-fixture.mjs';
import { parentContent } from '../js/parent-content.js';
import { bindParentNavigation, initParentPath } from '../js/parent-path.js';
import { createParentQuestions, gradeParentAnswers } from '../js/parent-questions.js';
import { createProgressState } from '../js/learning-flow.js';
import { createScormService } from '../js/scorm-service.js';

const chapterQuestions = parentContent.chapters.map(({ question }, index) => ({ ...question, id: index + 1 }));
const quizQuestions = parentContent.quiz.map((question, index) => ({ ...question, id: index + 1 }));

function withDocument(check) {
  const previous = globalThis.document;
  const document = createTestDocument();
  globalThis.document = document;
  try { check(document); }
  finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
}

function setupQuestions(questions, final = false) {
  const form = createParentQuestions(questions, { final, results: parentContent.results });
  const inputs = form.querySelectorAll('input');
  const [submit, retry] = form.querySelectorAll('button');
  form.reset = () => inputs.forEach(input => { input.checked = false; });
  return {
    form, submit, retry, inputs,
    fieldsets: form.querySelectorAll('fieldset'),
    feedback: form.querySelectorAll('.parent-feedback'),
    choose(index, option) {
      for (const input of inputs.slice(index * 3, index * 3 + 3)) input.checked = input.value === String(option);
      form.dispatch('change');
    },
    check() { form.dispatch('submit'); }
  };
}

test('Parent answer keys match the specification and incomplete submissions cannot be graded', () => {
  assert.deepEqual(chapterQuestions.map(question => question.correct), [1, 1, 0]);
  assert.deepEqual(gradeParentAnswers(quizQuestions, [1, 0, 1, 2]), [true, true, true, true]);
  assert.deepEqual(gradeParentAnswers(quizQuestions, [0, 0, 1, 0]), [false, true, true, false]);
  assert.equal(gradeParentAnswers(quizQuestions, [1, 0]), null);
  assert.equal(gradeParentAnswers(quizQuestions, [1, 0, 1, 3]), null);
});

for (const question of chapterQuestions) {
  test(`Chapter ${question.id} supports guided feedback and unlimited retries`, () => withDocument(() => {
    const view = setupQuestions([question]);
    const [message] = view.feedback;
    assert.equal(view.submit.disabled, true);
    assert.equal(message.textContent, '');
    assert.equal(message.getAttribute('role'), 'status');
    view.check();
    assert.equal(message.textContent, '');
    for (let attempt = 0; attempt < 3; attempt++) {
      view.choose(0, (question.correct + 1) % 3);
      assert.equal(view.submit.disabled, false);
      view.check();
      assert.equal(message.dataset.correct, 'false');
      assert.equal(message.textContent, question.feedback[1]);
    }
    view.choose(0, question.correct);
    assert.equal(message.textContent, '');
    view.check();
    assert.equal(message.dataset.correct, 'true');
    assert.equal(message.textContent, question.feedback[0]);
  }));
}

test('Final quiz requires a complete set, accepts edits, reports each result and retries independently', () => withDocument(document => {
  const quiz = setupQuestions(quizQuestions, true);
  const chapter = setupQuestions([chapterQuestions[0]]);
  chapter.choose(0, 1);
  chapter.check();
  [1, 1, 1].forEach((option, index) => quiz.choose(index, option));
  assert.equal(quiz.submit.disabled, true);
  quiz.check();
  assert.ok(quiz.feedback.every(message => message.textContent === ''));
  quiz.choose(3, 1);
  quiz.choose(1, 0);
  assert.equal(quiz.submit.disabled, false);
  quiz.check();
  assert.deepEqual(quiz.feedback.slice(0, 4).map(message => message.textContent), ['תשובה נכונה', 'תשובה נכונה', 'תשובה נכונה', 'תשובה שגויה']);
  assert.equal(quiz.feedback[4].textContent, parentContent.results[1]);
  assert.ok(quiz.fieldsets.every(field => field.disabled));
  quiz.retry.click();
  assert.ok(quiz.inputs.every(input => !input.checked));
  assert.ok(quiz.fieldsets.every(field => !field.disabled));
  assert.ok(quiz.feedback.every(message => message.textContent === ''));
  assert.equal(document.activeElement, quiz.inputs[0]);
  assert.equal(quiz.submit.disabled, true);
  assert.equal(chapter.feedback[0].textContent, chapterQuestions[0].feedback[0]);
  [1, 0, 1, 2].forEach((option, index) => quiz.choose(index, option));
  quiz.check();
  assert.equal(quiz.feedback[4].textContent, parentContent.results[0]);
  assert.equal(new Set(quiz.inputs.map(input => input.name)).size, 4);
  assert.notEqual(quiz.inputs[0].name, chapter.inputs[0].name);
}));

test('Returning from the guide restores focus and preserves both paths without child LMS writes', () => withDocument(document => {
  const entry = document.createElement('button');
  const back = document.createElement('button');
  const dialog = document.createElement('dialog');
  const title = document.createElement('h1');
  let audioStops = 0;
  const progress = createProgressState();
  const lmsWrites = [];
  const service = createScormService({ wrapper: {
    init: () => true, get: () => '',
    set: (...args) => { lmsWrites.push(args); return true; }, save: () => true
  } });
  service.init();
  progress.complete('opening');
  progress.visit('secret-1');
  service.saveLocation(progress.active);
  const before = lmsWrites.slice();

  bindParentNavigation({ dialog, entry, back, title, stopChildAudio: () => { audioStops++; } });
  const quiz = setupQuestions(quizQuestions, true);
  assert.equal(dialog.open, false);
  entry.click();
  assert.equal(dialog.open, true);
  assert.equal(document.activeElement, title);
  entry.click();
  assert.equal(audioStops, 1);
  [1, 0, 1, 2].forEach((option, index) => quiz.choose(index, option));
  quiz.check();
  dialog.scrollTop = 200;
  dialog.dispatch('scroll');
  back.click();
  assert.equal(dialog.open, false);
  assert.equal(document.activeElement, entry);
  entry.click();
  assert.equal(audioStops, 2);
  assert.equal(dialog.scrollTop, 200);
  assert.equal(quiz.feedback[4].textContent, parentContent.results[0]);
  assert.equal(progress.active, 'secret-1');
  assert.equal(progress.isComplete('opening'), true);
  assert.deepEqual(lmsWrites, before);
}));

test('The guide builds six regions and reuses child shelf content without interactive copies', () => withDocument(document => {
  const create = document.createElement;
  const prototype = Object.getPrototypeOf(create('div'));
  Object.defineProperties(prototype, {
    firstElementChild: { get() { return this.children.find(node => node.tagName !== 'text'); } },
    childNodes: { get() { return this.children; } }
  });
  prototype.removeAttribute = function (key) { delete this.attributes[key]; };
  prototype.cloneNode = function (deep) {
    const copy = create(this.tagName);
    copy.className = this.className;
    copy.textContent = this.textContent;
    if (deep) copy.append(...this.children.map(child => child.cloneNode(true)));
    return copy;
  };
  const selectAll = prototype.querySelectorAll;
  prototype.querySelectorAll = function (selector) {
    if (selector === '#genre-shelves .genre-shelf') return this.querySelector('#genre-shelves').querySelectorAll('.genre-shelf');
    return selectAll.call(this, selector);
  };
  document.getElementById = id => document.querySelector('#' + id);
  function add(parent, tag, { id, className = '', text = '' } = {}) {
    const node = create(tag);
    node.id = id;
    node.className = className;
    node.classList.contains = name => node.className.split(' ').includes(name);
    node.textContent = text;
    parent.append(node);
    return node;
  }
  const entry = add(document, 'button', { id: 'parent-path-entry' });
  const dialog = add(document, 'dialog', { id: 'parent-path' });
  add(dialog, 'h1');
  const back = add(dialog, 'button', { className: 'parent-back' });
  const article = add(dialog, 'article');
  const intro = add(article, 'section');
  add(intro, 'div', { className: 'parent-intro-copy' });
  const navigation = add(intro, 'nav');

  const genreShelves = add(document, 'div', { id: 'genre-shelves' });
  const genreButton = add(genreShelves, 'button', { className: 'genre-shelf' });
  add(genreButton, 'span', { className: 'shelf-sign', text: 'פנטזיה' });
  add(genreButton, 'span', { className: 'decorative-spines' });

  const search = add(document, 'div', { id: 'secret-3-shelf' });
  add(search, 'div', { className: 'shelf-sign', text: 'פנטזיה' });
  const shelf = add(search, 'div', { className: 'author-shelf' });
  const books = add(shelf, 'ul', { id: 'author-books' });
  const authorButton = add(add(books, 'li'), 'button');
  add(authorButton, 'strong', { text: 'ברק' });
  prototype.replaceWith = function (replacement) {
    const parent = this.parentNode;
    parent.children[parent.children.indexOf(this)] = replacement;
    replacement.parentNode = parent;
    this.parentNode = null;
  };

  initParentPath(() => {});
  assert.equal(article.querySelectorAll('section').length, 6);
  assert.equal(navigation.querySelectorAll('button').length, 5);
  assert.equal(article.querySelectorAll('.book-card').length, 3);
  assert.equal(article.querySelector('.parent-matching-shelf').querySelector('.shelf-sign').textContent, 'פנטזיה');
  assert.equal(article.querySelector('.author-shelf').querySelectorAll('button').length, 0);
  assert.equal(article.querySelector('.author-shelf').querySelector('mark').textContent, 'ברק');
  assert.equal(genreShelves.querySelector('button'), genreButton);
  assert.equal(books.querySelector('button'), authorButton);
  entry.click();
  back.click();
  assert.equal(dialog.open, false);
}));

