// Python Notes app: the Notes_Folder_Window listing Mira's seven study notes,
// and the read-only Note_Window for one note.
// renderPythonNotes(contentEl, { progress, onOpenNote, onLockedNote, announce, doc })
//   -> { element, update(progress), focusRow(fileName), destroy() }
// renderNoteWindow(contentEl, { note, onTryIt, announce, doc }) -> { element }
// No sound, no scare requests, no storage (R7.3, R7.4, R7.7).
import { listNotes } from '../game/pythonNotesCatalog.js';
import { renderNotes } from './notes.js';
import { moveIndex } from '../os/iconGrid.js';

export const FOLDER_LABEL = 'Python Notes';
export const UNLOCKED_TEXT = 'Unlocked';
export const LOCKED_TEXT = 'Solve a puzzle to unlock.';
export const EXAMPLE_LABEL = 'Example';
export const OUTPUT_LABEL = 'Output';
export const TRY_IT_LABEL = 'Try it';

const NAV_KEYS = new Set(['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End']);
const SVG_NS = 'http://www.w3.org/2000/svg';

// Accessible name of a row (R8.2).
export function rowLabel(note, status) {
  return status === 'unlocked'
    ? `${note.fileName}, ${note.title}, unlocked`
    : `${note.fileName}, locked. ${LOCKED_TEXT}`;
}

// Picks the document: injected, the container's, or the global one.
function pickDoc(contentEl, doc) {
  return doc || (contentEl && contentEl.ownerDocument) || globalThis.document;
}

// Calls an injected callback; a throwing callback never breaks the window (R11.6).
function safeCall(fn, ...args) {
  if (typeof fn !== 'function') return;
  try {
    fn(...args);
  } catch {
    // Ignored on purpose.
  }
}

// Original padlock glyph as inline SVG, hidden from assistive tech (R3.8).
function createPadlock(doc) {
  const mk = (tag, attrs) => {
    const el = typeof doc.createElementNS === 'function'
      ? doc.createElementNS(SVG_NS, tag)
      : doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };
  const svg = mk('svg', {
    class: 'python-notes__padlock',
    viewBox: '0 0 24 24',
    width: '20',
    height: '20',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  svg.append(
    mk('path', { d: 'M8 11 V8 a4 4 0 0 1 8 0 V11', fill: 'none', stroke: 'currentColor', 'stroke-width': '2' }),
    mk('rect', { x: '5', y: '11', width: '14', height: '10', rx: '2', fill: 'currentColor' }),
  );
  return svg;
}

// A text span inside a row; the row's aria-label carries the name.
function rowSpan(doc, className, text) {
  const span = doc.createElement('span');
  span.className = className;
  span.setAttribute('aria-hidden', 'true');
  span.textContent = text;
  return span;
}

// Fills a row for its status. Locked rows hold only the file name (R3.7, R3.8).
function fillRow(row, note, status, doc) {
  row.className = `python-notes__item python-notes__item--${status}`;
  row.setAttribute('aria-label', rowLabel(note, status));
  const name = rowSpan(doc, 'python-notes__name', note.fileName);
  if (status === 'unlocked') {
    row.replaceChildren(
      name,
      rowSpan(doc, 'python-notes__title', note.title),
      rowSpan(doc, 'python-notes__status', UNLOCKED_TEXT),
    );
  } else {
    row.replaceChildren(
      createPadlock(doc),
      name,
      rowSpan(doc, 'python-notes__status', LOCKED_TEXT),
    );
  }
}

// Notes_Folder_Window: a listbox of the seven Notes in catalog order (R3.6, R3.13).
export function renderPythonNotes(contentEl, opts = {}) {
  const doc = pickDoc(contentEl, opts.doc);
  const announce = typeof opts.announce === 'function' ? opts.announce : () => {};
  let entries = listNotes(opts.progress);
  let rows = [];
  let selected = -1;
  let roving = 0;
  let destroyed = false;

  const root = doc.createElement('div');
  root.className = 'python-notes';
  const list = doc.createElement('div');
  list.className = 'python-notes__list';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', FOLDER_LABEL);
  root.append(list);
  contentEl.append(root);

  // One row in the Tab order; aria-selected follows the selection.
  function applyState() {
    rows.forEach((row, i) => {
      row.tabIndex = i === roving ? 0 : -1;
      row.setAttribute('aria-selected', i === selected ? 'true' : 'false');
      row.classList.toggle('is-selected', i === selected);
    });
  }

  function select(i, { focus = false } = {}) {
    selected = i;
    roving = i;
    applyState();
    if (focus && rows[i] && typeof rows[i].focus === 'function') rows[i].focus();
  }

  // Opens an unlocked note, or hands a locked one to the Desktop dialog (R3.9, R3.10).
  function activate(i) {
    select(i);
    const { note, status } = entries[i];
    if (status === 'unlocked') {
      announce(`Opening ${note.fileName}`);
      safeCall(opts.onOpenNote, note.fileName);
    } else {
      safeCall(opts.onLockedNote, note.fileName, rows[i]);
    }
  }

  function onKeydown(i, event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      activate(i);
      return;
    }
    if (NAV_KEYS.has(event.key)) {
      event.preventDefault();
      const next = moveIndex(i, event.key, { count: rows.length, rows: rows.length });
      if (next >= 0) select(next, { focus: true });
    }
  }

  // Builds one row and its listeners.
  function buildRow({ note, status }, i) {
    const row = doc.createElement('div');
    row.setAttribute('role', 'option');
    row.dataset.fileName = note.fileName;
    fillRow(row, note, status, doc);
    row.addEventListener('click', () => select(i));
    row.addEventListener('dblclick', () => activate(i));
    row.addEventListener('focus', () => {
      roving = i;
      applyState();
    });
    row.addEventListener('keydown', (event) => onKeydown(i, event));
    return row;
  }

  rows = entries.map(buildRow);
  list.append(...rows);
  applyState();

  return {
    element: root,
    // Rewrites only rows whose status changed; rows stay in place, so focus stays (R3.12).
    update(progress) {
      if (destroyed) return;
      const next = listNotes(progress);
      next.forEach((entry, i) => {
        if (entry.status !== entries[i].status) fillRow(rows[i], entry.note, entry.status, doc);
      });
      entries = next;
      applyState();
    },
    // Selects and focuses the row of a Note_File_Name, e.g. after a dialog closes (R3.11).
    focusRow(fileName) {
      if (destroyed) return;
      const i = entries.findIndex((e) => e.note.fileName === fileName);
      if (i >= 0) select(i, { focus: true });
    },
    destroy() {
      destroyed = true;
      root.remove();
      rows = [];
    },
  };
}

// Renders prose lines through the Notes_Renderer and returns its paragraphs.
function proseLines(lines, className, doc) {
  const scratch = doc.createElement('div');
  const article = renderNotes(scratch, { lines, doc });
  const paragraphs = Array.from(article.children);
  paragraphs.forEach((p) => p.classList.add(className));
  return paragraphs;
}

// A small label line such as "Example" or "Output".
function labelLine(doc, text) {
  const p = doc.createElement('p');
  p.className = 'python-note__label';
  p.textContent = text;
  return p;
}

// Monospace block with every space and line break kept, text only (R5.3, R5.4).
function codeBlock(doc, lines, className) {
  const pre = doc.createElement('pre');
  pre.className = `python-note__pre ${className}`;
  pre.textContent = lines.join('\n');
  return pre;
}

// Note_Window: title, explanation, example, output, Try_It_Line, Closing_Line,
// then the "Try it" button (R5.1). The article is focusable and named (R5.5).
export function renderNoteWindow(contentEl, opts = {}) {
  const doc = pickDoc(contentEl, opts.doc);
  const note = opts.note || {};
  const list = (v) => (Array.isArray(v) ? v : []);

  const root = doc.createElement('div');
  root.className = 'python-note';
  contentEl.append(root);

  const article = renderNotes(root, {
    lines: [],
    focusable: true,
    label: note.fileName,
    doc,
  });
  article.classList.add('python-note__article');
  article.append(
    ...proseLines([note.title], 'python-note__title', doc),
    ...proseLines(list(note.explanation), 'python-note__explanation', doc),
    labelLine(doc, EXAMPLE_LABEL),
    codeBlock(doc, list(note.exampleCode), 'python-note__code'),
    labelLine(doc, OUTPUT_LABEL),
    codeBlock(doc, list(note.exampleOutput), 'python-note__output'),
    ...proseLines([note.tryItLine], 'python-note__try-line', doc),
    ...proseLines([note.closingLine], 'python-note__closing', doc),
  );

  const actions = doc.createElement('div');
  actions.className = 'python-note__actions';
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'python-note__try';
  button.textContent = TRY_IT_LABEL;
  button.addEventListener('click', () => safeCall(opts.onTryIt));
  actions.append(button);
  root.append(actions);

  return { element: root };
}
