// Sticky_Note app: the "note.txt" window shown over the Lock_Screen.
import { createFocusTrap } from '../game/focusTrap.js';
import { loadProgress, saveProgress } from '../game/progress.js';

// Mira's message, one entry per line (Requirement 3.2).
export const NOTE_LINES = [
  "If you're reading this, you found my laptop.",
  "My name is Mira. If I'm not back by Halloween, something happened to me.",
  'Everything I know is locked inside this computer. I locked it myself, on purpose.',
  "To open a file, you must solve the problem it asks. It's Python. Don't be scared. I'll teach you everything you need.",
  'Take your time. Read the emails. Learn. Then solve.',
  "And if the computer starts acting strange... don't panic. It's only trying to help you.",
  'Probably.',
  '- Mira',
  // Postscript hint that more is hidden off screen (R10.1).
  'P.S. Not everything I left is on the screen.',
];

export const NOTE_TEXT = NOTE_LINES.join('\n');
export const NOTE_TITLE = 'note.txt';
export const NOTE_BUTTON_LABEL = "OK, I'll help";

// Marks the note as dismissed in saved progress.
function persistDismissed(load, save) {
  const progress = load();
  save({ ...progress, stickyDismissed: true });
}

// Builds the note window, adds it to `parent`, and focuses the button.
// `onDismiss` is called after the note is closed and progress is saved.
// `load`, `save`, and `doc` are injectable for tests.
export function showStickyNote({
  parent,
  onDismiss = () => {},
  load = loadProgress,
  save = saveProgress,
  doc = globalThis.document,
}) {
  const win = doc.createElement('div');
  win.className = 'sticky-note';
  win.setAttribute('role', 'dialog');
  win.setAttribute('aria-modal', 'true');
  win.setAttribute('aria-labelledby', 'sticky-note-title');

  const title = doc.createElement('div');
  title.className = 'sticky-note__title';
  title.id = 'sticky-note-title';
  title.textContent = NOTE_TITLE;

  // Each line is its own block so the line breaks match the spec exactly.
  const body = doc.createElement('div');
  body.className = 'sticky-note__body';
  for (const line of NOTE_LINES) {
    const p = doc.createElement('p');
    p.className = 'sticky-note__line';
    p.textContent = line;
    body.appendChild(p);
  }

  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'sticky-note__button';
  button.textContent = NOTE_BUTTON_LABEL;

  win.appendChild(title);
  win.appendChild(body);
  win.appendChild(button);
  parent.appendChild(win);

  const trap = createFocusTrap(win, { doc });
  let closed = false;

  function close() {
    if (closed) return;
    closed = true;
    trap.release();
    win.remove();
    persistDismissed(load, save);
    onDismiss();
  }

  button.addEventListener('click', close);
  button.focus();

  return { element: win, button, close };
}

// Picks the article class: Thought_Voice, handwriting, or the plain body font.
function articleClass(handwriting, thought) {
  if (thought === true) return 'notes-article notes-article--thought';
  return handwriting ? 'notes-article notes-article--handwriting' : 'notes-article';
}

// Notes window content: a read-only article with one paragraph per line.
// `handwriting` is true only for note.txt; other content uses the body font.
// `focusable` (default off) adds tabindex="0" so keyboard users can reach and
// scroll the article; `label` sets its aria-label when focusable (R11.2, R11.3).
// `thought` (default off) uses the Thought_Voice style for thoughts.txt (R6.11).
export function renderNotes(
  contentEl,
  {
    lines = [],
    handwriting = false,
    focusable = false,
    label,
    thought = false,
    doc = globalThis.document,
  } = {},
) {
  const article = doc.createElement('article');
  article.className = articleClass(handwriting, thought);
  if (focusable) {
    article.setAttribute('tabindex', '0');
    if (label) article.setAttribute('aria-label', label);
  }
  for (const line of lines) {
    const p = doc.createElement('p');
    p.className = 'notes-article__line';
    p.textContent = line;
    article.appendChild(p);
  }
  if (typeof contentEl.replaceChildren === 'function') {
    contentEl.replaceChildren(article);
  } else {
    contentEl.appendChild(article);
  }
  return article;
}
