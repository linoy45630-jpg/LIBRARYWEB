// Fictional examples confirmed for the final learning flow on November 21, 2026.
export const sampleBook = { title: 'סוד הדרקון הכחול', firstName: 'נועה', surname: 'ברק', genre: 'פנטזיה', year: '—' };
export const sampleAuthors = [
  { firstName: 'יעל', surname: 'אבני', title: 'האוצר שבעליית הגג' },
  { firstName: 'דנה', surname: 'ברגר', title: 'היער שמעבר לגשר' },
  { firstName: 'יואב', surname: 'ברוך', title: 'המסע אל האי' },
  { firstName: 'מיכל', surname: 'ברמן', title: 'מפתח הכוכבים' },
  { firstName: 'נועה', surname: 'ברק', title: 'סוד הדרקון הכחול' },
  { firstName: 'עידו', surname: 'גולן', title: 'ההר הסודי' }
];
export const introMedia = { video: null, captions: null, poster: null };
// PROVISIONAL optional Secret 1 check: disabled and never rendered for learners.
export const secret1OptionalCheck = { enabled: false, prompt: 'רוצים לדעת מי כתב את הספר. על איזה פרט בכרטיס צריך ללחוץ?', correctField: 'author' };
// Final connecting line for the accessible illustrated opening.
export const openingLink = 'בואו נגלה יחד שלושה סודות שיעזרו לנו למצוא את הספר.';
// Supporting microcopy completes the approved Secret 3 interaction.
export const secret3SupportCopy = {
  secondPrompt: 'האות השנייה בכרטיס מודגשת. בחרו את קבוצת שתי האותיות המתאימה.',
  secondLetterChoices: ['ג', 'ר', 'מ'],
  secondCorrect: 'כל שמות המשפחה בקבוצה מתחילים בבר. נבדוק עכשיו את האות השלישית.',
  thirdPrompt: 'בברגר האות השלישית היא ג, בברוך ו, בברמן מ ובברק ק. היעזרו באלף־בית ולחצו להמשך החיפוש.',
  continueSearch: 'ממשיכים לחפש',
  firstHint: 'השוו את האות הראשונה בכרטיס לתחילת שמות המשפחה בקבוצות.',
  secondHint: 'השוו את האות השנייה בכרטיס לאות השנייה בכל אפשרות.',
  // Hints when a different value on the card is chosen instead of the surname.
  surnameHints: {
    title: 'זה שם הספר. חפשו את שם המשפחה של הסופרת, בשורה שם המחבר.',
    'first-name': 'נועה הוא השם הפרטי של הסופרת. שם המשפחה מופיע מיד אחריו.',
    genre: 'זה הז׳אנר של הספר. חפשו את שם המשפחה של הסופרת, בשורה שם המחבר.'
  }
};
// Working assessment questions are maintained in assessment-content.js.
