import { createBookCard } from './components.js';
import { sampleBook } from './provisional-content.js';
import { parentContent } from './parent-content.js';
import { createParentQuestions } from './parent-questions.js';

export function bindParentNavigation({ dialog, entry, back, title, stopChildAudio }) {
  let scroll = 0;
  dialog.addEventListener('scroll', () => { if (dialog.open) scroll = dialog.scrollTop; });
  entry.addEventListener('click', () => {
    if (dialog.open) return;
    dialog.showModal();
    stopChildAudio();
    (scroll ? back : title).focus({ preventScroll: true });
    dialog.scrollTop = scroll;
  });
  back.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => entry.focus({ preventScroll: true }));
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function appendCopy(container, copy, headingTag = 'h3') {
  for (const block of copy.split('\n\n')) {
    if (block.startsWith('**טיפ קטן:**')) {
      const tip = element('aside', '', 'parent-tip');
      tip.append(element('strong', 'טיפ קטן:'), document.createTextNode(block.slice('**טיפ קטן:**'.length)));
      container.append(tip);
    } else if (block.startsWith('**')) {
      container.append(element(headingTag, block.slice(2, -2)));
    } else if (/^(?:- |1\. )/.test(block)) {
      const list = element(block.startsWith('-') ? 'ul' : 'ol');
      for (const line of block.split('\n')) list.append(element('li', line.replace(/^(?:- |\d+\. )/, '')));
      container.append(list);
    } else {
      container.append(element('p', block));
    }
  }
}

function createIllustration(index) {
  const illustration = element('div', '', 'parent-illustration');
  const highlight = [null, 'genre', 'author'][index];
  const card = createBookCard(sampleBook, { highlight });
  card.querySelector('figcaption').textContent = 'כרטיס לדוגמה · פרטי ספר בדיוניים וזמניים';
  illustration.append(card);

  if (index === 1) {
    const shelves = element('div', '', 'genre-shelves parent-genre-shelves');
    shelves.setAttribute('role', 'group');
    shelves.setAttribute('aria-label', 'סימוני המדפים לפי ז׳אנר');
    for (const source of document.querySelectorAll('#genre-shelves .genre-shelf')) {
      const shelf = element('div', '', 'parent-genre-shelf');
      shelf.append(source.querySelector('.shelf-sign').cloneNode(true), source.querySelector('.decorative-spines').cloneNode(true));
      if (source.querySelector('.shelf-sign').textContent === sampleBook.genre) shelf.classList.add('parent-matching-shelf');
      shelves.append(shelf);
    }
    illustration.append(shelves);
  }

  if (index === 2) {
    const source = document.querySelector('#secret-3-shelf');
    const shelf = source.querySelector('.author-shelf').cloneNode(true);
    shelf.querySelector('ul').removeAttribute('id');
    for (const button of shelf.querySelectorAll('button')) {
      const spine = element('div', '', 'parent-author-spine');
      const surname = button.querySelector('strong');
      if (surname.textContent === sampleBook.surname) {
        const mark = element('mark', surname.textContent);
        surname.replaceChildren(mark);
      }
      spine.append(...button.childNodes);
      button.replaceWith(spine);
    }
    illustration.append(source.querySelector('.shelf-sign').cloneNode(true), shelf);
  }
  return illustration;
}

export function initParentPath(stopChildAudio, onQuizComplete) {
  const dialog = document.getElementById('parent-path');
  if (!dialog) return;
  const title = dialog.querySelector('h1');
  const article = dialog.querySelector('article');
  title.textContent = parentContent.opening[0];
  appendCopy(dialog.querySelector('.parent-intro-copy'), parentContent.opening[1], 'h2');

  const nav = dialog.querySelector('nav');
  function section(id, heading, className = '') {
    const node = element('section', '', `parent-section ${className}`);
    node.id = `parent-${id}`;
    const label = element('h2', heading);
    label.id = `${node.id}-title`;
    label.tabIndex = -1;
    node.setAttribute('aria-labelledby', label.id);
    node.append(label);
    article.append(node);
    return node;
  }

  function jumpButton(text, heading) {
    const button = element('button', text);
    button.type = 'button';
    button.addEventListener('click', () => {
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'start' });
    });
    return button;
  }

  const chapters = parentContent.chapters.map(({ title: heading, copy, question }, index) => {
    const node = section(`chapter-${index + 1}`, heading);
    const layout = element('div', '', 'parent-chapter-layout');
    const prose = element('div');
    appendCopy(prose, copy);
    layout.append(prose, createIllustration(index));
    node.append(layout, element('h3', 'שאלת הבנה'), createParentQuestions([{ ...question, id: index + 1 }]));
    nav.append(jumpButton(heading, node.firstElementChild));
    return node;
  });
  const summary = section('summary', parentContent.summary[0], 'parent-summary');
  appendCopy(summary, parentContent.summary[1]);
  nav.append(jumpButton('סיכום', summary.firstElementChild));

  const quiz = section('quiz', 'בוחן מסכם');
  quiz.append(createParentQuestions(parentContent.quiz.map((question, index) => ({ ...question, id: index + 1 })), {
    final: true, results: parentContent.results, onComplete: onQuizComplete
  }), jumpButton('חזרה לפרקים', chapters[0].firstElementChild));
  nav.append(jumpButton('בוחן מסכם', quiz.firstElementChild));

  bindParentNavigation({
    dialog, title, stopChildAudio,
    entry: document.getElementById('parent-path-entry'),
    back: dialog.querySelector('.parent-back')
  });
}
