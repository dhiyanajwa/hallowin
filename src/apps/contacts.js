// Contacts app: the "contacts.zip" window with text-only Contact_Cards.

// Returns a card field as a string, or '' when it is missing or not a string.
function cardText(value) {
  return typeof value === 'string' ? value : '';
}

// Visible text of one card, joined with ", ", empty lines skipped. Pure.
// { name: '', detail: 'Developer' } -> 'Developer'
export function contactCardLabel(card) {
  const name = cardText(card?.name);
  const detail = cardText(card?.detail);
  return [name, detail].filter((text) => text !== '').join(', ');
}

// Builds one text paragraph for a card line.
function makeLine(doc, className, text) {
  const p = doc.createElement('p');
  p.className = className;
  p.textContent = text;
  return p;
}

// Builds one list item. A card with no name gets the blank modifier class.
function makeCard(doc, card) {
  const name = cardText(card?.name);
  const li = doc.createElement('li');
  li.className = name === '' ? 'contact-card contact-card--blank' : 'contact-card';
  li.setAttribute('aria-label', contactCardLabel(card));
  // The name line is kept even when empty, so the blank space shows.
  li.appendChild(makeLine(doc, 'contact-card__name', name));
  li.appendChild(makeLine(doc, 'contact-card__detail', cardText(card?.detail)));
  return li;
}

// Renders the Contacts_Window content into contentEl. Returns the root element.
// The section is focusable so keyboard users can scroll the window content.
export function renderContacts(contentEl, { cards = [], doc = globalThis.document } = {}) {
  const section = doc.createElement('section');
  section.className = 'contacts';
  section.setAttribute('tabindex', '0');
  section.setAttribute('aria-label', 'contacts.zip');

  // role="list" is explicit because Safari drops it from unstyled-marker lists.
  const list = doc.createElement('ul');
  list.className = 'contacts__list';
  list.setAttribute('role', 'list');
  list.setAttribute('aria-label', 'Contacts');
  for (const card of cards) {
    list.appendChild(makeCard(doc, card));
  }

  section.appendChild(list);
  if (typeof contentEl.replaceChildren === 'function') {
    contentEl.replaceChildren(section);
  } else {
    contentEl.appendChild(section);
  }
  return section;
}
