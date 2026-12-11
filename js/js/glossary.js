// Glossary requested by the library team: five terms, plain language, a short example
// from the search in this unit. Opens from the header at every stage without leaving it.
export const glossaryTerms = [
  {
    id: 'genre',
    term: 'ז׳אנר (סוג הספר)',
    meaning: 'הז׳אנר הוא סוג הספר: פנטזיה, הרפתקאות, בלשות או ספר מידע. ספרים מאותו ז׳אנר עומדים יחד באותו אזור בספרייה. בכרטיס הספר הוא מופיע בשורה ״ז׳אנר״.',
    example: 'בכרטיס של הספר ״סוד הדרקון הכחול״ כתוב שהז׳אנר הוא פנטזיה. לכן מחפשים אותו באזור של ספרי הפנטזיה.'
  },
  {
    id: 'shelf-sign',
    term: 'סימון מדף',
    meaning: 'שלט שנמצא מעל המדף או עליו. השלט אומר איזה ז׳אנר של ספרים יש במדף.',
    example: 'כשבכרטיס כתוב ״פנטזיה״, מחפשים את המדף שעל השלט שלו כתוב ״פנטזיה״.'
  },
  {
    id: 'author-surname',
    term: 'שם משפחת המחבר',
    meaning: 'המחבר הוא מי שכתב את הספר. שם המשפחה הוא החלק השני בשם שלו. לפיו מסדרים את הספרים על המדף.',
    example: 'את ״סוד הדרקון הכחול״ כתבה נועה ברק. שם המשפחה שלה הוא ברק.'
  },
  {
    id: 'alphabetical-order',
    term: 'סדר אלפביתי',
    meaning: 'סידור לפי סדר האותיות: א, ב, ג וכן הלאה. כששני שמות מתחילים באותה אות, משווים את האות השנייה, ואחר כך את השלישית.',
    example: 'ברמן וברק מתחילים שניהם ב״בר״. האות השלישית בברמן היא מ׳ ובברק היא ק׳. מ׳ באה לפני ק׳, ולכן ברמן עומד על המדף לפני ברק.'
  },
  {
    id: 'book-card',
    term: 'כרטיס ספר',
    meaning: 'כרטיס קטן עם הפרטים החשובים של הספר: שם הספר, שם המחבר והז׳אנר. הפרטים האלה הם הרמזים שעוזרים למצוא את הספר.',
    example: 'בכרטיס של ״סוד הדרקון הכחול״ רואים שהז׳אנר הוא פנטזיה ושכתבה אותו נועה ברק. כך יודעים לאיזה מדף ללכת ואיפה לחפש עליו.'
  }
];

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function initGlossary({ onOpen = () => {} } = {}) {
  const dialog = document.getElementById('glossary');
  const entry = document.getElementById('glossary-entry');
  if (!dialog || !entry) return null;
  const title = dialog.querySelector('#glossary-title');
  const index = dialog.querySelector('.glossary-index');
  const list = dialog.querySelector('.glossary-terms');
  const headings = new Map();

  const indexList = element('ul');
  for (const { id, term, meaning, example } of glossaryTerms) {
    const article = element('article', '', 'glossary-term');
    article.id = `glossary-${id}`;
    const heading = element('h3', term);
    heading.id = `glossary-${id}-title`;
    heading.tabIndex = -1;
    article.setAttribute('aria-labelledby', heading.id);
    const sample = element('p', '', 'glossary-example');
    sample.append(element('strong', 'דוגמה מהחיפוש: '), document.createTextNode(example));
    article.append(heading, element('p', meaning), sample);
    list.append(article);
    headings.set(id, heading);

    // Buttons, not links: the unit's own navigation uses the page hash.
    const jump = element('button', term, 'glossary-jump');
    jump.type = 'button';
    jump.addEventListener('click', () => {
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'start' });
    });
    const item = element('li'); item.append(jump); indexList.append(item);
  }
  index.append(indexList);

  let opener = null;
  function open(termId) {
    if (dialog.open) return;
    opener = document.activeElement;
    onOpen();
    dialog.showModal();
    const target = (termId && headings.get(termId)) || title;
    target.focus({ preventScroll: true });
    if (target === title) dialog.querySelector('.glossary-surface').scrollTop = 0;
    else target.scrollIntoView({ block: 'start' });
  }
  function close() { if (dialog.open) dialog.close(); }

  entry.addEventListener('click', () => open());
  dialog.querySelectorAll('.glossary-close, .glossary-done').forEach(button => button.addEventListener('click', close));
  // A click on the dimmed backdrop (outside the surface) closes the glossary too.
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
  dialog.addEventListener('close', () => (opener?.isConnected ? opener : entry).focus({ preventScroll: true }));
  return { open, close, dialog };
}
