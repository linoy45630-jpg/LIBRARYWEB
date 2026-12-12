import assert from 'node:assert/strict';
import { createTestDocument } from './dom-fixture.mjs';
import { assessmentFeedback, createAssessmentState, initAssessment } from '../js/assessment.js';
import { assessmentQuestions } from '../js/assessment-content.js';
import { compareHebrew } from '../js/hebrew-order.js';

export function runAssessmentTests() {
  const results = [];
  const previousDocument = globalThis.document;
  const check = (test, run) => { run(); results.push({ test, passed: true }); };

  function fixture(savedResult = null) {
    const document = createTestDocument();
    globalThis.document = document;
    const section = document.createElement('section');
    section.id = 'assessment';
    document.append(section);
    for (const id of ['assessment-question', 'assessment-progress']) {
      const node = document.createElement('div');
      node.id = id;
      section.append(node);
    }
    const submissions = [];
    let reviews = 0;
    const model = initAssessment({ savedResult, onComplete: result => submissions.push(result), onReview: () => reviews++ });
    return {
      document, section, model, submissions, get reviews() { return reviews; },
      next: () => section.querySelector('.assessment-next'),
      radios: () => section.querySelectorAll('input'),
      select(index) {
        const radios = this.radios();
        radios.forEach((radio, i) => { radio.checked = i === index; });
        radios[index].dispatch('change');
      },
      progress: () => section.querySelector('#assessment-progress').textContent
    };
  }

  try {
    check('All five original questions remain and Hebrew ordering is unchanged', () => {
      const model = createAssessmentState();
      assert.deepEqual(model.questions.map(question => question.id), ['q1', 'q2', 'q3', 'q4', 'q5']);
      assert.equal(model.question.steps.length, 3);
      assert.equal([...assessmentQuestions[3].options].sort(compareHebrew)[0], assessmentQuestions[3].options[assessmentQuestions[3].answer]);
    });

    check('Drag, keyboard buttons and position picker still reorder the illustrated cards', () => {
      const f = fixture();
      assert.equal(f.section.querySelectorAll('.sequence-visual').length, 3);
      assert.equal(f.section.querySelectorAll('select').length, 3);
      const rows = f.section.querySelectorAll('li');
      rows[0].dispatch('dragstart', { dataTransfer: { setData() {} } });
      rows[2].dispatch('drop');
      assert.deepEqual(f.model.answer.order, [0, 1, 2]);
      f.section.querySelectorAll('li')[0].querySelectorAll('button')[1].click();
      assert.deepEqual(f.model.answer.order, [1, 0, 2]);
      assert.equal(f.document.activeElement.tagName, 'select');
      const picker = f.section.querySelectorAll('select')[0];
      picker.value = '1';
      picker.dispatch('change');
      assert.deepEqual(f.model.answer.order, [0, 1, 2]);
    });

    check('Questions advance without revealing correctness and are scored only at final submission', () => {
      const f = fixture();
      assert.equal(f.model.submit(), null);
      f.next().click();
      assert.equal(f.section.querySelectorAll('.book-card').length, 1);
      assert.equal(f.next().disabled, true);
      f.next().click();
      assert.equal(f.model.index, 1);
      const choices = [0, 1, 2, 2];
      for (let i = 0; i < choices.length; i++) {
        assert.equal(f.section.querySelectorAll('h3').length, 1);
        assert.equal(f.progress(), `שאלה ${i + 2} מתוך 5`);
        assert.equal(f.section.querySelector('#assessment-feedback'), null);
        if (i === 1) assert.equal(f.section.querySelectorAll('.genre-shelf').length, 4);
        if (i === 2) assert.equal(f.section.querySelectorAll('.assessment-book-spine').length, 4);
        f.select(choices[i]);
        assert.equal(f.next().disabled, false);
        assert.equal(f.submissions.length, 0);
        f.next().click();
      }
      assert.equal(f.submissions.length, 1);
      assert.equal(f.submissions[0].score, 60);
      assert.deepEqual(f.submissions[0].submission.map(answer => answer.passed), [false, false, true, true, true]);
      assert.equal(f.model.select(0), false);
      assert.equal(f.model.submit(), null);
      assert.equal(f.radios().length, 0);
      f.next().click();
      assert.equal(f.reviews, 1);
      assert.equal(f.submissions.length, 1);
    });

    check('A saved result can be reviewed without submitting again', () => {
      const f = fixture({ score: 40 });
      assert.equal(f.progress(), 'הבוחן הוגש');
      f.next().click();
      assert.equal(f.reviews, 1);
      assert.equal(f.submissions.length, 0);
    });

    check('Score feedback switches at 60 and strictly above 80', () => {
      assert.equal(assessmentFeedback(0), assessmentFeedback(59));
      assert.notEqual(assessmentFeedback(59), assessmentFeedback(60));
      assert.equal(assessmentFeedback(60), assessmentFeedback(80));
      assert.notEqual(assessmentFeedback(80), assessmentFeedback(81));
    });
  } finally {
    globalThis.document = previousDocument;
  }
  return results;
}
