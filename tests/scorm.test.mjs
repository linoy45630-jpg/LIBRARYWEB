import assert from 'node:assert/strict';
import { buildAssessmentInteractions, createScormService, formatLearnerName } from '../js/scorm-service.js';

function wrapperFixture({ init = true, values = {}, set = true, save = true, quit = true } = {}) {
  const calls = { init: 0, get: [], set: [], save: 0, quit: 0 };
  const wrapper = {
    version: null,
    init() { calls.init += 1; return init; },
    get(field) { calls.get.push(field); return values[field] ?? ''; },
    set(field, value) { calls.set.push([field, value]); return typeof set === 'function' ? set(field, value) : set; },
    save() { calls.save += 1; return save; },
    quit() { calls.quit += 1; return quit; }
  };
  return { wrapper, calls };
}

function completedSubmission() {
  return [
    { id: 'q1', type: 'sequence', value: [0, 1, 2], passed: true },
    { id: 'q2', type: 'single', value: 2, passed: true },
    { id: 'q3', type: 'single', value: 1, passed: true },
    { id: 'q4', type: 'single', value: 2, passed: true },
    { id: 'q5', type: 'single', value: 2, passed: true }
  ];
}

export function runScormTests() {
  const results = [];
  const test = (name, action) => { action(); results.push({ test: name, passed: true }); };

  test('Learner name changes family-first Moodle format to natural Hebrew order', () => {
    assert.equal(formatLearnerName('כהן, דנה'), 'דנה כהן');
    assert.equal(formatLearnerName(''), 'לומדת או לומד יקרים');
  });

  test('Outside the LMS the unit stays usable and reports an honest offline state', () => {
    const notices = [];
    const service = createScormService({ wrapper: null, onStatus: notice => notices.push(notice) });
    assert.deepEqual(service.init(), { connected: false, reviewMode: false, learnerName: 'לומדת או לומד יקרים' });
    assert.equal(service.completeAssessment(buildAssessmentInteractions(completedSubmission())).offline, true);
    assert.match(notices.at(-1).message, /לא נשמרה/);
  });

  test('Milestone 1 uses only SCORM 1.2 learner and mode fields', () => {
    const fixture = wrapperFixture({ values: { 'cmi.core.student_name': 'לוי, רון', 'cmi.core.lesson_mode': 'normal' } });
    const service = createScormService({ wrapper: fixture.wrapper });
    service.init();
    assert.equal(fixture.wrapper.version, '1.2');
    assert.equal(service.learnerName, 'רון לוי');
    assert.deepEqual(fixture.calls.get, ['cmi.core.lesson_mode', 'cmi.core.student_name', 'cmi.core.lesson_status']);
    assert.equal(service.saveLocation('secret-2'), true);
    assert.deepEqual(fixture.calls.set.at(-1), ['cmi.core.lesson_location', 'secret-2']);
    assert.equal(fixture.calls.save, 1);
  });

  test('Review mode reads content without writing new LMS data', () => {
    const fixture = wrapperFixture({ values: { 'cmi.core.student_name': 'אבני, יעל', 'cmi.core.lesson_mode': 'review' } });
    const service = createScormService({ wrapper: fixture.wrapper });
    service.init();
    assert.equal(service.reviewMode, true);
    assert.equal(service.saveLocation('assessment'), false);
    assert.equal(service.completeAssessment(buildAssessmentInteractions(completedSubmission())).review, true);
    assert.equal(fixture.calls.set.length, 0);
    assert.equal(fixture.calls.save, 0);
  });

  test('Milestone 2 maps every assessment question to a readable interaction', () => {
    const interactions = buildAssessmentInteractions(completedSubmission());
    assert.deepEqual(interactions.map(item => item.id), ['Q1_find_book_sequence', 'Q2_identify_author_field', 'Q3_choose_genre_shelf', 'Q4_first_surname', 'Q5_next_surname']);
    assert.equal(interactions[0].type, 'sequencing');
    assert.equal(interactions[0].studentResponse, 'identify_genre,choose_shelf,find_by_surname');
    assert.deepEqual(interactions.slice(1).map(item => item.studentResponse), ['c', 'b', 'c', 'c']);
    assert.ok(interactions.every(item => item.result === 'correct'));
  });

  test('Milestones 2 and 3 append interactions then save score and passed status once', () => {
    const fixture = wrapperFixture({ values: { 'cmi.core.student_name': 'ברק, נועה', 'cmi.core.lesson_mode': 'normal', 'cmi.interactions._count': '2' } });
    const service = createScormService({ wrapper: fixture.wrapper });
    service.init();
    const result = service.completeAssessment(buildAssessmentInteractions(completedSubmission()));
    assert.equal(result.ok, true);
    assert.deepEqual(fixture.calls.set.find(([field]) => field === 'cmi.interactions.2.id'), ['cmi.interactions.2.id', 'Q1_find_book_sequence']);
    assert.deepEqual(fixture.calls.set.find(([field]) => field === 'cmi.interactions.6.id'), ['cmi.interactions.6.id', 'Q5_next_surname']);
    assert.deepEqual(fixture.calls.set.find(([field]) => field === 'cmi.core.score.raw'), ['cmi.core.score.raw', '100']);
    assert.deepEqual(fixture.calls.set.find(([field]) => field === 'cmi.core.lesson_status'), ['cmi.core.lesson_status', 'passed']);
    assert.equal(fixture.calls.save, 1);
    const writeCount = fixture.calls.set.length;
    assert.equal(service.completeAssessment(buildAssessmentInteractions(completedSubmission())).duplicate, true);
    assert.equal(fixture.calls.set.length, writeCount);
  });

  test('Failed LMS writes are not committed and remain retryable', () => {
    const fixture = wrapperFixture({ values: { 'cmi.core.lesson_mode': 'normal', 'cmi.interactions._count': '0' }, set: field => field !== 'cmi.interactions.0.result' });
    const service = createScormService({ wrapper: fixture.wrapper });
    service.init();
    assert.equal(service.completeAssessment(buildAssessmentInteractions(completedSubmission())).ok, false);
    assert.equal(fixture.calls.save, 0);
    assert.equal(service.submitted, false);
  });

  test('Wrong child answers report the earned grade and a failed status below 60', () => {
    const fixture = wrapperFixture();
    const service = createScormService({ wrapper: fixture.wrapper });
    service.init();
    const answers = completedSubmission().map((answer, i) => i < 2 ? answer : { ...answer, value: 0, passed: false });
    assert.equal(service.completeAssessment(buildAssessmentInteractions(answers)).ok, true);
    const writes = Object.fromEntries(fixture.calls.set);
    assert.equal(writes['cmi.core.score.raw'], '40');
    assert.equal(writes['cmi.core.lesson_status'], 'failed');
    assert.equal(writes['cmi.interactions.4.result'], 'wrong');
  });

  test('A recorded child grade is protected when the same LMS attempt reopens', () => {
    const fixture = wrapperFixture({ values: { 'cmi.core.lesson_status': 'failed', 'cmi.core.score.raw': '0' } });
    const service = createScormService({ wrapper: fixture.wrapper });
    service.init();
    assert.equal(service.savedChildScore, 0);
    assert.equal(service.completeAssessment(buildAssessmentInteractions(completedSubmission())).duplicate, true);
    assert.deepEqual(fixture.calls.set, []);
  });

  test('Parent quiz reports a separate objective and leaves the child grade and status intact', () => {
    const fixture = wrapperFixture({ values: {
      'cmi.core.lesson_status': 'passed', 'cmi.core.score.raw': '80',
      'cmi.objectives._count': '2', 'cmi.objectives.1.id': 'parent_assessment', 'cmi.interactions._count': '5'
    } });
    const service = createScormService({ wrapper: fixture.wrapper });
    service.init();
    assert.equal(service.completeParentAssessment([{id: 1, value: 1, correct: 1}, {id: 2, value: 1, correct: 0}]).ok, true);
    const writes = Object.fromEntries(fixture.calls.set);
    assert.equal(writes['cmi.objectives.1.id'], 'parent_assessment');
    assert.equal(writes['cmi.objectives.1.score.raw'], '50');
    assert.equal(writes['cmi.interactions.5.objectives.0.id'], 'parent_assessment');
    assert.equal(writes['cmi.interactions.6.id'], 'parent_q2');
    assert.equal(writes['cmi.interactions.6.result'], 'wrong');
    assert.ok(fixture.calls.set.every(([field]) => !field.startsWith('cmi.core.')));
    assert.equal(service.savedChildScore, 80);
  });

  test('SCORM session closes once and no writes occur after quit', () => {
    const fixture = wrapperFixture({ values: { 'cmi.core.lesson_mode': 'normal' } });
    const service = createScormService({ wrapper: fixture.wrapper });
    service.init();
    assert.equal(service.quit(), true);
    assert.equal(service.quit(), false);
    assert.equal(service.saveLocation('secret-3'), false);
    assert.equal(fixture.calls.quit, 1);
  });

  return results;
}
