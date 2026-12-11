import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { glossaryTerms } from '../js/glossary.js';
import { readTextSize, TEXT_SIZE_KEY } from '../js/text-size.js';

test('The glossary holds exactly the five terms the library team asked for', () => {
  assert.deepEqual(glossaryTerms.map(item => item.term), ['ז׳אנר (סוג הספר)', 'סימון מדף', 'שם משפחת המחבר', 'סדר אלפביתי', 'כרטיס ספר']);
});

test('Every term has a short plain explanation and an example from the search', () => {
  for (const { meaning, example } of glossaryTerms) {
    assert.ok(meaning.length > 20 && meaning.length < 200, meaning);
    assert.ok(example.length > 20 && example.length < 220, example);
    // Examples use the book and author learners meet in the unit.
    assert.ok(/סוד הדרקון הכחול|נועה ברק|ברק|פנטזיה/.test(example), example);
  }
});

test('The glossary opens from the header at every stage and is a modal dialog', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const header = html.slice(html.indexOf('<header class="site-header">'), html.indexOf('</header>'));
  assert.ok(header.includes('id="glossary-entry"'));
  assert.ok(header.includes('aria-haspopup="dialog"'));
  assert.ok(html.includes('<dialog id="glossary"'));
  assert.ok(html.includes('aria-label="סגירת מילון המושגים"'));
});

test('Text size: saved large preference is read back, anything else is normal', () => {
  const store = value => ({ getItem: key => (key === TEXT_SIZE_KEY ? value : null) });
  assert.equal(readTextSize(store('large')), 'large');
  assert.equal(readTextSize(store('normal')), 'normal');
  assert.equal(readTextSize(store(null)), 'normal');
  assert.equal(readTextSize({ getItem() { throw new Error('denied'); } }), 'normal');
});

test('Text size applies to every project stylesheet, not only to the header', async () => {
  for (const name of ['styles.css', 'scene-dialogue.css', 'speech-bubble.css', 'secret-1-books.css']) {
    const css = await readFile(new URL(`../css/${name}`, import.meta.url), 'utf8');
    const fixed = [...css.matchAll(/font-size:\s*([^;}]+)/g)].map(m => m[1].trim())
      .filter(value => /\dpx/.test(value) && !value.includes('var(--text-scale'));
    assert.deepEqual(fixed, [], name);
  }
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  // The saved size is applied before the first paint.
  assert.ok(html.indexOf("localStorage.getItem('libraryweb.text-size')") < html.indexOf('<body>'));
});

test('Tuli is gone from the learner path', async () => {
  for (const file of ['../index.html', '../js/content.js', '../js/dialogue-controller.js', '../js/secret-1.js', '../js/secret-2.js', '../js/secret-3.js', '../js/assessment.js', '../js/assessment-content.js', '../js/provisional-content.js', '../js/parent-content.js']) {
    const source = await readFile(new URL(file, import.meta.url), 'utf8');
    const code = source.split('\n').filter(line => !line.trim().startsWith('//')).join('\n');
    assert.equal(/תולי|'tuli'|tuli-/.test(code), false, file);
  }
});
