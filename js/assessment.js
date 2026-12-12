import { presentDialogue } from './dialogue-events.js';
import { sampleBook } from './provisional-content.js';
import { createBookCard } from './components.js';
import { assessmentQuestions } from './assessment-content.js';

export function assessmentFeedback(score) {
  if (score > 80) return 'כל הכבוד! אתם יודעים להשתמש בכרטיס הספר, למצוא את המדף המתאים ולאתר ספר לפי שם המשפחה.';
  if (score >= 60) return 'עבודה טובה! הבנתם חלק גדול מהדרך למציאת ספר. כדאי לחזור על שלושת הצעדים כדי להרגיש בטוחים יותר.';
  return 'כדאי ללמוד שוב את שלושת השלבים: מזהים את הז׳אנר בכרטיס הספר, מחפשים את השלט המתאים ובודקים את שם המשפחה על המדף.';
}

// Decorative illustrations reuse approved assets and the existing shelf language.
function shelfIllustration() {
  const spines = document.createElement('span'); spines.className = 'decorative-spines'; spines.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 7; i++) spines.append(document.createElement('span'));
  return spines;
}
function sequenceIllustration(index) {
  const visual = document.createElement('span'); visual.className = 'sequence-visual'; visual.setAttribute('aria-hidden', 'true');
  if (index === 1) { visual.classList.add('sequence-shelf'); visual.append(shelfIllustration()); }
  else if (index === 0) { const image = document.createElement('img'); image.alt = ''; image.src = 'assets/כרטיס פרטי ספר מעוטר בעברית.png'; image.width = 60; image.height = 90; image.loading = 'lazy'; visual.append(image); }
  else { visual.classList.add('sequence-letters'); visual.textContent = 'א ב ג'; }
  return visual;
}

export function createAssessmentState(savedResult = null) {
  const questions = assessmentQuestions;
  const answers = questions.map(question => ({ order: question.type === 'sequence' ? [2, 0, 1] : null, selected: null }));
  let index = 0;
  let result = savedResult;
  const answered = (answer, question) => question.type === 'sequence' || answer.selected !== null;
  return {
    questions, answers, get index() { return index; }, get result() { return result; },
    get question() { return questions[index]; }, get answer() { return answers[index]; },
    get canContinue() { return answered(answers[index], questions[index]); },
    move(from, to) {
      const answer = answers[index];
      if (result || questions[index].type !== 'sequence' || !Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= answer.order.length || to >= answer.order.length) return false;
      const [step] = answer.order.splice(from, 1);
      answer.order.splice(to, 0, step);
      return true;
    },
    select(value) {
      const question = questions[index];
      if (result || question.type !== 'single' || !Number.isInteger(value) || value < 0 || value >= question.options.length) return false;
      answers[index].selected = value;
      return true;
    },
    next() {
      if (result || !this.canContinue || index + 1 >= questions.length) return false;
      index++;
      return true;
    },
    submit() {
      if (result || index !== questions.length - 1 || !answers.every(answeredAt)) return null;
      const submission = questions.map((question, i) => {
        const { order, selected } = answers[i];
        return {
          id: question.id,
          type: question.type,
          value: order ? [...order] : selected,
          passed: order ? order.every((value, position) => value === position) : selected === question.answer
        };
      });
      const correct = submission.filter(answer => answer.passed).length;
      result = { submission, correct, total: questions.length, score: Math.round(100 * correct / questions.length) };
      return result;
    }
  };

  function answeredAt(answer, index) { return answered(answer, questions[index]); }
}

export function initAssessment({ savedResult = null, onComplete = () => {}, onReview = () => {} } = {}) {
  const section = document.querySelector('#assessment');
  const host = section.querySelector('#assessment-question');
  const progress = section.querySelector('#assessment-progress');
  const model = createAssessmentState(savedResult);
  let dragged = null;
  function render(focus = false) {
    host.replaceChildren();
    const question = model.question, answer = model.answer;
    progress.textContent = model.result ? 'הבוחן הוגש' : `שאלה ${model.index + 1} מתוך ${model.questions.length}`;
    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'asset-button assessment-next';
    if (model.result) {
      next.textContent = 'לתוצאות הבוחן';
      next.addEventListener('click', onReview);
      host.append(next);
      return;
    }
    const heading = document.createElement('h3'); heading.id = 'current-question-title'; heading.className = 'assessment-question-title'; heading.textContent = question.prompt; heading.setAttribute('tabindex', '-1');
    host.append(heading);
    const body = document.createElement('div'); body.className = 'assessment-question-body';
    const controls = document.createElement(question.type === 'single' ? 'fieldset' : 'div'); controls.className = 'question-controls';
    if (question.presentation === 'card') { body.classList.add('with-card'); const card = createBookCard(sampleBook); card.classList.add('assessment-context-card'); body.append(card); }
    if (question.presentation === 'shelves') controls.classList.add('shelf-options');
    if (question.presentation === 'spines') controls.classList.add('spine-options');
    const last = model.index === model.questions.length - 1;
    next.textContent = last ? 'הגשת הבוחן' : 'לשאלה הבאה';
    next.disabled = !model.canContinue;
    function drawSequence(focusAt = null) {
      controls.replaceChildren();
      const hint = document.createElement('p'); hint.className = 'stage-note'; hint.textContent = 'אפשר לגרור את הכרטיסים, להשתמש בחצים או לבחור מיקום לכל שלב.';
      const list = document.createElement('ol'); list.id = 'assessment-cards'; list.className = 'assessment-cards';
      answer.order.forEach((value, position) => {
        const row = document.createElement('li'); row.draggable = !model.result;
        const text = document.createElement('span'); text.className = 'sequence-text'; text.textContent = question.steps[value]; row.append(text);
        row.append(sequenceIllustration(value));
        const actions = document.createElement('div'); actions.className = 'sequence-actions';
        const move = (to) => { if (model.move(position, to)) { drawSequence(to); } };
        [['למעלה', position - 1], ['למטה', position + 1]].forEach(([label, destination]) => {
          const button = document.createElement('button'); button.type = 'button'; button.textContent = label; button.disabled = !!model.result || destination < 0 || destination > 2;
          button.setAttribute('aria-label', `${label}: ${question.steps[value]}`); button.addEventListener('click', () => move(destination)); actions.append(button);
        });
        const select = document.createElement('select'); select.className = 'sequence-position'; select.disabled = !!model.result;
        select.setAttribute('aria-label', `מיקום השלב: ${question.steps[value]}`);
        for (let i = 0; i < 3; i++) { const option = document.createElement('option'); option.value = String(i); option.textContent = `מיקום ${i + 1}`; select.append(option); }
        select.value = String(position); select.addEventListener('change', () => move(Number(select.value))); actions.append(select); row.append(actions);
        row.addEventListener('dragstart', event => { if (model.result) { event.preventDefault(); return; } dragged = position; event.dataTransfer?.setData('text/plain', String(position)); });
        row.addEventListener('dragover', event => { if (!model.result) event.preventDefault(); });
        row.addEventListener('drop', event => { event.preventDefault(); if (dragged !== null && model.move(dragged, position)) drawSequence(position); dragged = null; });
        row.addEventListener('dragend', () => { dragged = null; }); list.append(row);
      });
      controls.append(hint, list);
      if (focusAt !== null) list.querySelectorAll('select')[focusAt]?.focus({ preventScroll: true });
    }
    if (question.type === 'sequence') drawSequence(); else {
      const legend = document.createElement('legend'); legend.className = 'visually-hidden'; legend.textContent = question.prompt; controls.append(legend);
      question.options.forEach((option, index) => {
        const label = document.createElement('label'); label.className = 'single-option';
        const radio = document.createElement('input'); radio.type = 'radio'; radio.name = question.id; radio.value = String(index); radio.checked = answer.selected === index; radio.disabled = !!model.result;
        radio.addEventListener('change', () => {
          if (!radio.checked || !model.select(index)) return;
          controls.querySelectorAll('label').forEach(item => item.classList.toggle('is-selected', item === label));
          next.disabled = false;
        });
        const text = document.createElement('span'); text.textContent = option;
        label.classList.toggle('is-selected', radio.checked);
        if (question.presentation === 'shelves') { label.classList.add('genre-shelf'); text.className = 'shelf-sign'; label.append(radio, text, shelfIllustration()); }
        else { if (question.presentation === 'spines') label.classList.add('assessment-book-spine'); label.append(radio, text); }
        controls.append(label);
      });
    }
    next.addEventListener('click', () => {
      if (!last) { if (model.next()) render(true); return; }
      const result = model.submit();
      if (!result) return;
      render();
      onComplete(result);
    });
    body.append(controls); host.append(body, next);
    if (focus) { heading.focus({ preventScroll: true }); presentDialogue('assessment', question.prompt); }
  }
  render(); return model;
}
