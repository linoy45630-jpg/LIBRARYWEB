// Builds narration_script.json from the site's own text, so the recordings always
// match what is on screen. Run: node narration/build_script.mjs
// Then run run_narration_azure.bat (or: python generate_narration_azure.py <ids>) to record.
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { approved } from '../js/content.js';
import { secret3SupportCopy, sampleBook } from '../js/provisional-content.js';
import { assessmentQuestions } from '../js/assessment-content.js';

const lines = [];
const add = (id, screen) => { if (!lines.some(line => line.screen === screen)) lines.push({ id, speaker: 'owl', screen }); };

add('opening-01', approved.openingNarration);
add('secret1-01', approved.secret1Instruction);
approved.books.forEach((book, index) => add(`secret1-book-${index + 1}`, book.text));
add('secret1-closing', approved.secret1ClosingOwl);
['secret2Introduction', 'secret2Explanation', 'secret2Prompt', 'secret2Action', 'secret2Incorrect', 'secret2Correct', 'secret2Transition']
  .forEach((key, index) => add(`secret2-${String(index + 1).padStart(2, '0')}`, approved[key]));
['secret3Introduction', 'secret3Explanation', 'secret3LetterIntroduction', 'secret3SurnamePrompt', 'secret3SurnameCorrect', 'secret3FirstPrompt', 'secret3NarrowPrompt', 'secret3FindPrompt', 'secret3Correct', 'secret3Incorrect', 'secret3ClosingOwl']
  .forEach((key, index) => add(`secret3-${String(index + 1).padStart(2, '0')}`, approved[key]));
add('secret3-second-correct', secret3SupportCopy.secondCorrect);
add('secret3-third-prompt', secret3SupportCopy.thirdPrompt);
add('secret3-first-hint', secret3SupportCopy.firstHint);
add('secret3-second-hint', secret3SupportCopy.secondHint);
for (const [part, hint] of Object.entries(secret3SupportCopy.surnameHints)) add(`secret3-card-${part}`, hint);
// Hints built in secret-3.js when a learner picks a wrong book on the final step.
for (const [surname, letter] of [['ברגר', 'ג'], ['ברוך', 'ו'], ['ברמן', 'מ']])
  add(`secret3-compare-${surname}`, `כל השמות בקבוצה מתחילים בבר. בשם ${sampleBook.surname} האות השלישית היא ק׳, ובשם ${surname} האות השלישית היא ${letter}׳. נסו שוב.`);
add('quiz-intro', approved.assessmentIntroduction);
assessmentQuestions.forEach((question, index) => {
  add(`quiz-q${index + 1}`, question.prompt);
  add(`quiz-q${index + 1}-right`, question.feedback);
  add(`quiz-q${index + 1}-hint`, question.hint);
});
add('quiz-q1-partial', `חלק מהשלבים במקומם. ${approved.assessmentIncorrect}`);
add('quiz-unanswered', 'יש לענות על השאלה לפני הבדיקה.');
add('ending-01', approved.completionBody);
add('ending-02', approved.completionAction);

// Spoken form: same words, with vowel marks where a voice tends to misread them.
const H = 'א-ת֑-ׇ';
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function word(text, plain, spoken, prefixes) {
  const prefix = prefixes ? `([${prefixes}]?)` : '()';
  return text.replace(new RegExp(`(?<![${H}])${prefix}${escape(plain)}(?![${H}])`, 'g'), (_, p) => p + spoken);
}
const WORDS = [
  ['נגלה', 'נְגַלֶּה', 'ו'], ['השוו', 'הַשְׁווּ', 'ו'], ['עזרו', 'עִזְרוּ', 'ו'], ['בדקו', 'בִּדְקוּ', 'ו'], ['גלו', 'גַּלּוּ', 'ו'],
  ['חשבו', 'חִשְׁבוּ', 'ו'], ['חפשו', 'חַפְּשׂוּ', 'ו'], ['נסו', 'נַסּוּ', 'ו'], ['לחצו', 'לַחֲצוּ', 'ו'], ['פתחו', 'פִּתְחוּ', 'ו'],
  ['המחברים', 'הַמְּחַבְּרִים', ''], ['המחבר', 'הַמְּחַבֵּר', 'ו'], ['הסופרת', 'הַסּוֹפֶרֶת', 'ו'],
  ['ספרייה', 'סִפְרִיָּה', 'ובלהמש'], ['ספרים', 'סְפָרִים', 'ובלהמש'], ['ספרי', 'סִפְרֵי', 'ובלהמש'], ['בלשות', 'בַּלָּשׁוּת', 'ו'],
  ['ברק', 'בָּרָק', 'ובל'], ['ברמן', 'בַּרְמָן', 'ובל'], ['ברגר', 'בֶּרְגֶר', 'ובל'], ['ברוך', 'בָּרוּךְ', 'ובל'], ['אבני', 'אַבְנִי', 'ובל'], ['נועה', 'נוֹעָה', 'ו'],
  ['השלט', 'הַשֶּׁלֶט', 'ו'], ['בשלטים', 'בַּשְּׁלָטִים', 'ו'], ['שלטי', 'שִׁלְטֵי', 'וב'],
  ['מאתרים', 'מְאַתְּרִים', 'ו'], ['לאתר', 'לְאַתֵּר', 'ו'], ['ניגש', 'נִגַּשׁ', 'ו'], ['לגשת', 'לָגֶשֶׁת', 'ו']
];
const CUSTOM = {
  'secret3-third-prompt': 'בְּבֶרְגֶר האות השלישית היא גִּימֶל, בְּבָרוּךְ – וָו, בְּבַרְמָן – מֵם, וּבְבָרָק – קוּף. הֵיעָזְרוּ בָּאָלֶף־בֵּית, וְלַחֲצוּ כדי להמשיך בחיפוש.'
};
function speech(text) {
  let spoken = text.replace('הא׳–ב׳', 'הָאָלֶף־בֵּית')
    .replace('מתחילים באותיות בר.', 'מתחילים באותיות בֵּית ורֵישׁ.')
    .replaceAll('מתחילים בבר', 'מתחילים באותיות בֵּית ורֵישׁ').replaceAll('מתחילות בבר', 'מתחילות באותיות בֵּית ורֵישׁ');
  for (const [letter, name] of [['ב׳', 'בֵּית'], ['ק׳', 'קוּף'], ['ג׳', 'גִּימֶל'], ['ו׳', 'וָו'], ['מ׳', 'מֵם'], ['א׳', 'אָלֶף'], ['ד׳', 'דָּלֶת']])
    spoken = spoken.replaceAll(letter, name);
  for (const [plain, vowelled, prefixes] of WORDS) spoken = word(spoken, plain, vowelled, prefixes);
  return spoken;
}

const target = new URL('./narration_script.json', import.meta.url);
const previous = existsSync(target) ? JSON.parse(readFileSync(target, 'utf8')) : [];
const script = lines.map(line => ({ ...line, text: CUSTOM[line.id] || speech(line.screen) }));
writeFileSync(target, JSON.stringify(script, null, 1));
const before = new Map(previous.map(line => [line.id, line.text]));
const changed = script.filter(line => before.get(line.id) !== line.text).map(line => line.id);
console.log(`${script.length} lines. Changed since the last recording: ${changed.length ? changed.join(' ') : 'none'}`);
