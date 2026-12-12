export function gradeParentAnswers(questions, answers) {
  if (questions.some((question, index) => {
    const answer = answers[index];
    return !Number.isInteger(answer) || answer < 0 || answer >= question.options.length;
  })) return null;
  return questions.map((question, index) => question.correct === answers[index]);
}

export function createParentQuestions(questions, { final = false, results = [], onComplete = () => {} } = {}) {
  const form = document.createElement('form');
  form.className = 'parent-questions';
  const checks = questions.map((question, index) => {
    const field = document.createElement('fieldset');
    const legend = document.createElement('legend');
    if (final) {
      const number = document.createElement('span');
      number.className = 'parent-question-number';
      number.textContent = `שאלה ${index + 1}`;
      legend.append(number);
    }
    legend.append(document.createTextNode(question.prompt));
    field.append(legend);
    const name = `parent-${final ? 'quiz' : 'chapter'}-${question.id}`;
    const inputs = question.options.map((option, optionIndex) => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = name;
      input.value = String(optionIndex);
      label.append(input, document.createTextNode(`${'אבג'[optionIndex]}. ${option}`));
      field.append(label);
      return input;
    });
    const feedback = document.createElement('p');
    feedback.className = 'parent-feedback';
    feedback.setAttribute('role', 'status');
    field.append(feedback);
    form.append(field);
    return { field, inputs, feedback };
  });

  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.textContent = final ? 'בדיקת תשובות' : 'בדיקת תשובה';
  submit.disabled = true;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'ניסיון נוסף';
  retry.hidden = true;
  const result = document.createElement('p');
  result.className = 'parent-feedback';
  result.setAttribute('role', 'status');
  form.append(submit, retry, result);

  const answers = () => checks.map(({ inputs }) => inputs.findIndex(input => input.checked));

  form.addEventListener('change', () => {
    if (!final) {
      checks[0].feedback.textContent = '';
      delete checks[0].feedback.dataset.correct;
    }
    submit.disabled = answers().includes(-1);
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (submit.disabled) return;
    const values = answers();
    const grades = gradeParentAnswers(questions, values);
    if (!grades) return;
    checks.forEach(({ field, feedback }, index) => {
      const correct = grades[index];
      feedback.dataset.correct = String(correct);
      feedback.textContent = final
        ? (correct ? 'תשובה נכונה' : 'תשובה שגויה')
        : questions[index].feedback[correct ? 0 : 1];
      if (final) field.disabled = true;
    });
    if (final) {
      const perfect = grades.every(Boolean);
      result.dataset.correct = String(perfect);
      result.textContent = results[perfect ? 0 : 1];
      retry.hidden = false;
      retry.focus();
      submit.hidden = true;
      submit.disabled = true;
      onComplete(questions.map((question, index) => ({
        id: question.id,
        value: values[index],
        correct: question.correct
      })));
    }
  });

  retry.addEventListener('click', () => {
    form.reset();
    checks.forEach(({ field, feedback }) => {
      field.disabled = false;
      feedback.textContent = '';
      delete feedback.dataset.correct;
    });
    result.textContent = '';
    delete result.dataset.correct;
    submit.hidden = false;
    submit.disabled = true;
    checks[0].inputs[0].focus();
    retry.hidden = true;
  });

  return form;
}
