const OFFLINE_LEARNER = 'לומדת או לומד יקרים';
const ALLOWED_TYPES = new Set(['choice', 'sequencing']);
const ALLOWED_RESULTS = new Set(['correct', 'wrong', 'neutral', 'unanticipated']);
const PARENT_OBJECTIVE = 'parent_assessment';

function scoreInteractions(interactions) {
  return Math.round(100 * interactions.filter(item => item.result === 'correct').length / interactions.length);
}

function succeeded(value) {
  return value === true || value === 'true';
}

function safeText(value, limit = 255) {
  return String(value ?? '').trim().slice(0, limit);
}

export function formatLearnerName(value) {
  const name = safeText(value);
  if (!name) return OFFLINE_LEARNER;
  const [surname, ...givenParts] = name.split(',').map(part => part.trim()).filter(Boolean);
  return givenParts.length ? `${givenParts.join(' ')} ${surname}` : name;
}

export const SCORM_INTERACTION_MAP = Object.freeze({
  q1: { id: 'Q1_find_book_sequence', type: 'sequencing', tokens: ['identify_genre', 'choose_shelf', 'find_by_surname'], correctResponse: 'identify_genre,choose_shelf,find_by_surname' },
  q2: { id: 'Q2_identify_author_field', type: 'choice', correctResponse: 'c' },
  q3: { id: 'Q3_choose_genre_shelf', type: 'choice', correctResponse: 'b' },
  q4: { id: 'Q4_first_surname', type: 'choice', correctResponse: 'c' },
  q5: { id: 'Q5_next_surname', type: 'choice', correctResponse: 'c' }
});

export function buildAssessmentInteractions(submission) {
  return submission.map(answer => {
    const mapping = SCORM_INTERACTION_MAP[answer.id];
    if (!mapping) throw new Error(`Missing SCORM mapping for ${answer.id}`);
    const response = mapping.type === 'sequencing'
      ? answer.value.map(index => mapping.tokens[index]).join(',')
      : String.fromCharCode(97 + answer.value);
    return {
      id: mapping.id,
      type: mapping.type,
      studentResponse: response,
      correctResponse: mapping.correctResponse,
      result: answer.passed ? 'correct' : 'wrong'
    };
  });
}

export function createScormService({ wrapper = globalThis.window?.pipwerks?.SCORM ?? null, onStatus = () => {} } = {}) {
  let connected = false;
  let reviewMode = false;
  let closed = false;
  let submitted = false;
  let savedChildScore = null;
  let childInteractionStart = null;
  let childInteractionEnd = 0;
  let learnerName = OFFLINE_LEARNER;

  function notify(message, state = 'info') {
    onStatus({ message, state, connected, reviewMode, learnerName });
  }

  function get(field) {
    if (!connected || closed) return '';
    try { return wrapper.get(field) ?? ''; }
    catch { return ''; }
  }

  function set(field, value) {
    if (!connected || closed || reviewMode) return false;
    try { return succeeded(wrapper.set(field, String(value))); }
    catch { return false; }
  }

  function save() {
    if (!connected || closed || reviewMode) return false;
    try { return succeeded(wrapper.save()); }
    catch { return false; }
  }

  function init() {
    if (!wrapper || typeof wrapper.init !== 'function') {
      notify('מצב תרגול: ההתקדמות לא נשמרת במערכת הלמידה.', 'offline');
      return { connected, reviewMode, learnerName };
    }
    try {
      wrapper.version = '1.2';
      connected = succeeded(wrapper.init());
    } catch {
      connected = false;
    }
    if (!connected) {
      notify('מצב תרגול: ההתקדמות לא נשמרת במערכת הלמידה.', 'offline');
      return { connected, reviewMode, learnerName };
    }
    reviewMode = get('cmi.core.lesson_mode') === 'review';
    learnerName = formatLearnerName(get('cmi.core.student_name'));
    const lessonStatus = get('cmi.core.lesson_status');
    if (lessonStatus === 'passed' || lessonStatus === 'failed') {
      const raw = safeText(get('cmi.core.score.raw'));
      const score = Number(raw);
      if (raw && Number.isFinite(score) && score >= 0 && score <= 100) {
        savedChildScore = score;
        submitted = true;
      }
    }
    notify(reviewMode ? 'מצב צפייה: אפשר לעיין ביחידה, אך לא יישמרו שינויים.' : 'היחידה מחוברת למערכת הלמידה.', reviewMode ? 'review' : 'connected');
    return { connected, reviewMode, learnerName };
  }

  function saveLocation(stage) {
    if (!connected || closed || reviewMode || submitted) return false;
    const ok = set('cmi.core.lesson_location', safeText(stage));
    if (!ok || !save()) {
      notify('ההתקדמות לא נשמרה במערכת. אפשר להמשיך ולנסות שוב בסיום.', 'error');
      return false;
    }
    return true;
  }

  function validateInteraction(interaction) {
    return /^[A-Za-z0-9_.-]{1,255}$/.test(interaction.id)
      && ALLOWED_TYPES.has(interaction.type)
      && ALLOWED_RESULTS.has(interaction.result)
      && safeText(interaction.studentResponse).length > 0;
  }

  function appendIndex(field) {
    const count = Number.parseInt(get(field + '._count'), 10);
    return Number.isSafeInteger(count) && count >= 0 ? count : 0;
  }

  function interactionWrites(interactions, start, objective) {
    return interactions.flatMap((interaction, offset) => {
      const base = `cmi.interactions.${start + offset}`;
      return [
        [base + '.id', interaction.id],
        ...(objective ? [[base + '.objectives.0.id', objective]] : []),
        [base + '.type', interaction.type],
        [base + '.student_response', safeText(interaction.studentResponse)],
        [base + '.correct_responses.0.pattern', safeText(interaction.correctResponse)],
        [base + '.result', interaction.result]
      ];
    });
  }

  function completeAssessment(interactions) {
    if (submitted) return { ok: true, duplicate: true };
    if (!connected) {
      notify('היחידה הושלמה במצב תרגול. התוצאה לא נשמרה במערכת הלמידה.', 'offline');
      return { ok: true, offline: true };
    }
    if (reviewMode) {
      notify('היחידה פתוחה במצב צפייה ולכן לא נשלחו נתונים חדשים.', 'review');
      return { ok: true, review: true };
    }
    if (!Array.isArray(interactions) || interactions.length === 0 || !interactions.every(validateInteraction)) {
      notify('לא ניתן היה להכין את נתוני הבוחן לשמירה.', 'error');
      return { ok: false };
    }
    childInteractionStart ??= appendIndex('cmi.interactions');
    childInteractionEnd = childInteractionStart + interactions.length;
    const score = scoreInteractions(interactions);
    const writes = interactionWrites(interactions, childInteractionStart);
    writes.push(
      ['cmi.core.score.min', '0'],
      ['cmi.core.score.max', '100'],
      ['cmi.core.score.raw', score],
      ['cmi.core.lesson_status', score >= 60 ? 'passed' : 'failed'],
      ['cmi.core.lesson_location', 'completion']
    );
    if (!writes.every(([field, value]) => set(field, value)) || !save()) {
      notify('שמירת תוצאות הבוחן נכשלה. אפשר לנסות לשמור שוב ממסך התוצאות.', 'error');
      return { ok: false };
    }
    submitted = true;
    savedChildScore = score;
    notify('היחידה הושלמה והתוצאה נשמרה במערכת הלמידה.', 'success');
    return { ok: true };
  }

  function completeParentAssessment(answers) {
    if (!connected || reviewMode || closed) return { ok: !closed, offline: !connected, review: reviewMode };
    if (!Array.isArray(answers) || !answers.length || !answers.every(answer =>
      Number.isInteger(answer.id) && answer.id > 0 &&
      [answer.value, answer.correct].every(value => Number.isInteger(value) && value >= 0 && value < 3)
    )) return { ok: false };

    const interactions = answers.map(answer => ({
      id: `parent_q${answer.id}`,
      type: 'choice',
      studentResponse: String.fromCharCode(97 + answer.value),
      correctResponse: String.fromCharCode(97 + answer.correct),
      result: answer.value === answer.correct ? 'correct' : 'wrong'
    }));
    const count = appendIndex('cmi.objectives');
    let index = 0;
    while (index < count && get(`cmi.objectives.${index}.id`) !== PARENT_OBJECTIVE) index++;
    const objective = `cmi.objectives.${index}`;
    // A failed child save reserves the same interaction rows for its retry.
    const start = Math.max(appendIndex('cmi.interactions'), childInteractionEnd);
    const writes = [
      [objective + '.id', PARENT_OBJECTIVE],
      [objective + '.score.min', 0],
      [objective + '.score.max', 100],
      [objective + '.score.raw', scoreInteractions(interactions)],
      [objective + '.status', 'completed'],
      ...interactionWrites(interactions, start, PARENT_OBJECTIVE)
    ];
    if (!writes.every(([field, value]) => set(field, value)) || !save()) {
      notify('שמירת תוצאות מסלול ההורים נכשלה.', 'error');
      return { ok: false };
    }
    return { ok: true };
  }

  function quit() {
    if (!connected || closed) return false;
    closed = true;
    try { return succeeded(wrapper.quit()); }
    catch { return false; }
  }

  return {
    init, saveLocation, completeAssessment, completeParentAssessment, quit,
    get connected() { return connected; },
    get reviewMode() { return reviewMode; },
    get learnerName() { return learnerName; },
    get savedChildScore() { return savedChildScore; },
    get submitted() { return submitted; }
  };
}

export function initScormIntegration() {
  const nameNode = document.getElementById('learner-name');
  const statusNode = document.getElementById('lms-status');
  const service = createScormService({
    onStatus({ message, state, learnerName }) {
      if (nameNode) nameNode.textContent = learnerName;
      if (statusNode) {
        statusNode.textContent = message;
        statusNode.dataset.state = state;
      }
    }
  });
  service.init();
  window.addEventListener('pagehide', () => service.quit());
  return service;
}
