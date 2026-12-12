// Values remain real HTML; the approved image supplies the printed labels.
// interactiveSurname: every value on the card becomes an equal choice, so the card
// does not reveal which one is the surname.
export function createBookCard(book, { highlight = null, interactiveSurname = false } = {}) {
  const figure = document.createElement('figure');
  figure.className = 'book-card-wrapper';
  const card = document.createElement('div');
  card.className = 'book-card';
  const image = document.createElement('img');
  image.src = 'assets/כרטיס פרטי ספר מעוטר בעברית.png';
  image.alt = ''; image.width = 1024; image.height = 1536; image.loading = 'lazy';
  card.append(image);
  const fields = [['title', 'שם הספר', book.title], ['author', 'שם המחבר', `${book.firstName} ${book.surname}`], ['genre', 'ז׳אנר', book.genre], ['year', 'שנת הוצאה', book.year]];
  const list = document.createElement('dl');
  fields.forEach(([key, label, value]) => {
    const row = document.createElement('div'); row.className = `book-field-row book-field-row-${key}`;
    const term = document.createElement('dt'); term.className = 'book-label'; term.textContent = label;
    const entry = document.createElement('dd'); entry.className = `book-field book-field-${key}`; entry.dataset.field = key;
    if (highlight === key) entry.classList.add('field-highlight');
    const choice = (text, part, className = '') => {
      const node = document.createElement('button'); node.type = 'button'; node.className = `card-choice ${className}`.trim();
      node.dataset.part = part; node.textContent = text; return node;
    };
    if (key === 'author') {
      if (interactiveSurname) entry.append(choice(book.firstName, 'first-name'), document.createTextNode(' '), choice(book.surname, 'surname', 'author-surname'));
      else {
        entry.append(document.createTextNode(`${book.firstName} `));
        const surname = document.createElement('span'); surname.className = 'author-surname'; surname.textContent = book.surname;
        entry.append(surname);
      }
    } else if (interactiveSurname && key !== 'year') entry.append(choice(value, key));
    else entry.textContent = value;
    row.append(term, entry); list.append(row);
  });
  card.append(list);
  const caption = document.createElement('figcaption'); caption.className = 'sample-note'; caption.textContent = 'כרטיס ספר לתרגול';
  figure.append(card, caption); return figure;
}

export function createDialogue(text, speaker = 'הינשופה') {
  const block = document.createElement('div'); block.className = 'guide-dialogue';
  const label = document.createElement('strong'); label.textContent = speaker;
  const copy = document.createElement('p'); copy.textContent = text;
  block.append(label, copy); return block;
}
