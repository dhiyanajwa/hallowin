// Start_Menu: non-modal popup above the Taskbar with Pinned_Apps, Recommended
// files, and the Shared_Controls. DOM shell only; file status comes from files.js.
// No top-level browser references, so the module imports under Node.

import { createFocusTrap } from '../game/focusTrap.js';
import { mountControls, unmountControls } from './controls.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// Python_Notes_Icon: an original notebook with rings and a code prompt,
// built in code and hidden from assistive tech (R3.3). Falls back to
// createElement when the document has no createElementNS (test DOM).
export function createPythonNotesIcon(doc = globalThis.document) {
  const mk = (tag, attrs) => {
    const el = typeof doc.createElementNS === 'function'
      ? doc.createElementNS(SVG_NS, tag)
      : doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };
  const svg = mk('svg', {
    class: 'python-notes-icon',
    viewBox: '0 0 32 32',
    width: '32',
    height: '32',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  svg.append(
    mk('rect', { x: '7', y: '3', width: '20', height: '26', rx: '3', fill: '#e8dcc0', stroke: '#5a4a32', 'stroke-width': '1.5' }),
    mk('path', { d: 'M5 9 h4 M5 16 h4 M5 23 h4', stroke: '#5a4a32', 'stroke-width': '2', 'stroke-linecap': 'round' }),
    mk('path', { d: 'M12 11 l3 2.5 l-3 2.5', fill: 'none', stroke: '#2f6b3a', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    mk('path', { d: 'M17 16 h5 M12 21 h10', stroke: '#5a4a32', 'stroke-width': '1.5', 'stroke-linecap': 'round' }),
  );
  return svg;
}

// Pinned apps. An entry with `svgIcon` renders that SVG builder instead of its glyph text.
export const PINNED_APPS = Object.freeze([
  Object.freeze({ id: 'explorer', label: 'File Explorer', glyph: '\u{1F4C1}' }),
  Object.freeze({ id: 'notes', label: 'Notes', glyph: '\u{1F4DD}' }),
  Object.freeze({ id: 'recycle', label: 'Recycle Bin', glyph: '\u{1F5D1}' }),
  Object.freeze({ id: 'pythonNotes', label: 'Python Notes', glyph: '', svgIcon: createPythonNotesIcon }),
]);

// Fills an aria-hidden icon slot with the entry's SVG or its glyph text.
export function fillAppIcon(slot, app, doc = globalThis.document) {
  if (app && typeof app.svgIcon === 'function') slot.append(app.svgIcon(doc));
  else slot.textContent = app ? app.glyph : '';
}

const RECOMMENDED_IDS = ['note.txt', 'mira_diary.txt', 'messages.db', 'contacts.zip'];

export const STATUS_TEXT = Object.freeze({
  unlocked: 'Unlocked',
  locked: 'Locked',
  unavailable: 'Not available yet',
});

// Pick and order the Recommended entries from a listFiles() result.
export function recommendedFiles(files) {
  const list = Array.isArray(files) ? files : [];
  const out = [];
  for (const id of RECOMMENDED_IDS) {
    const found = list.find((f) => f && f.id === id);
    out.push(found ?? { id, name: id, status: 'unavailable' });
  }
  return out;
}

// parent: element the menu is appended to (the desktop root).
// startButton: the Taskbar Start_Button element (toggles the menu).
// files: listFiles(progress) result.
export function createStartMenu({
  parent,
  startButton,
  files = [],
  onOpenApp = () => {},
  onOpenFile = () => {},
  onReset,
  doc = globalThis.document,
} = {}) {
  const menu = doc.createElement('div');
  menu.className = 'start-menu';
  menu.id = 'start-menu';
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', 'Start');
  menu.hidden = true;

  const brand = doc.createElement('div');
  brand.className = 'start-menu__brand';
  const logo = doc.createElement('img');
  logo.className = 'start-menu__logo';
  logo.src = 'assets/images/hallowin-logo.svg';
  logo.alt = '';
  const brandName = doc.createElement('span');
  brandName.textContent = 'HalloWin';
  brand.append(logo, brandName);

  const pinnedHeading = doc.createElement('h2');
  pinnedHeading.className = 'start-menu__heading';
  pinnedHeading.id = 'start-menu-pinned';
  pinnedHeading.textContent = 'Pinned';
  const pinnedGrid = doc.createElement('div');
  pinnedGrid.className = 'start-menu__pinned';
  pinnedGrid.setAttribute('role', 'group');
  pinnedGrid.setAttribute('aria-labelledby', 'start-menu-pinned');

  const recHeading = doc.createElement('h2');
  recHeading.className = 'start-menu__heading';
  recHeading.id = 'start-menu-recommended';
  recHeading.textContent = 'Recommended';
  const recList = doc.createElement('ul');
  recList.className = 'start-menu__recommended';
  recList.setAttribute('aria-labelledby', 'start-menu-recommended');

  const footer = doc.createElement('div');
  footer.className = 'start-menu__footer';

  menu.append(brand, pinnedHeading, pinnedGrid, recHeading, recList, footer);
  parent.append(menu);

  let opened = false;
  let trap = null;
  let destroyed = false;

  // Close first, then hand off to the injected callback (R4.4).
  function activate(callback, arg) {
    close();
    callback(arg);
  }

  for (const app of PINNED_APPS) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'start-menu__app';
    btn.dataset.appId = app.id;
    const glyph = doc.createElement('span');
    glyph.className = 'start-menu__glyph';
    glyph.setAttribute('aria-hidden', 'true');
    fillAppIcon(glyph, app, doc);
    const label = doc.createElement('span');
    label.textContent = app.label;
    btn.append(glyph, label);
    btn.addEventListener('click', () => activate((id) => onOpenApp(id), app.id));
    pinnedGrid.append(btn);
  }

  const controlsBar = mountControls(footer, { onReset });

  function renderRecommended(list) {
    recList.replaceChildren();
    for (const file of recommendedFiles(list)) {
      const li = doc.createElement('li');
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'start-menu__file';
      btn.dataset.fileId = file.id;
      btn.dataset.status = file.status;

      const icon = doc.createElement('span');
      icon.className = 'start-menu__file-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = file.status === 'unlocked' ? '\u{1F4C4}' : '\u{1F512}';

      const name = doc.createElement('span');
      name.className = 'start-menu__file-name';
      name.textContent = file.name;

      const status = doc.createElement('span');
      status.className = 'start-menu__file-status';
      status.textContent = STATUS_TEXT[file.status] ?? STATUS_TEXT.unavailable;

      btn.append(icon, name, status);
      btn.addEventListener('click', () => activate((id) => onOpenFile(id), file.id));
      li.append(btn);
      recList.append(li);
    }
  }
  renderRecommended(files);

  function onDocKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault?.();
      close();
    }
  }

  function onDocPointerdown(event) {
    const target = event.target;
    if (menu.contains(target)) return;
    if (startButton && startButton.contains(target)) return; // the click toggles
    close({ restoreFocus: false });
  }

  function open() {
    if (opened || destroyed) return;
    opened = true;
    menu.hidden = false;
    startButton?.setAttribute('aria-expanded', 'true');
    doc.addEventListener('keydown', onDocKeydown);
    doc.addEventListener('pointerdown', onDocPointerdown);
    trap = createFocusTrap(menu, { doc });
    const first = menu.querySelector('button');
    first?.focus();
  }

  function close({ restoreFocus = true } = {}) {
    if (!opened) return;
    opened = false;
    menu.hidden = true;
    startButton?.setAttribute('aria-expanded', 'false');
    doc.removeEventListener('keydown', onDocKeydown);
    doc.removeEventListener('pointerdown', onDocPointerdown);
    trap?.release();
    trap = null;
    if (restoreFocus) startButton?.focus();
  }

  function toggle() {
    if (opened) close();
    else open();
  }

  function onStartClick() {
    toggle();
  }
  startButton?.setAttribute('aria-haspopup', 'dialog');
  startButton?.setAttribute('aria-expanded', 'false');
  startButton?.setAttribute('aria-controls', menu.id);
  startButton?.addEventListener('click', onStartClick);

  // Re-render Recommended from a new listFiles() result. Keeps focus on the
  // same file when the menu is open.
  function update(nextFiles) {
    const activeId = doc.activeElement?.dataset?.fileId;
    renderRecommended(nextFiles);
    if (opened && activeId) {
      const again = recList.querySelector(`[data-file-id="${activeId}"]`);
      again?.focus();
    }
  }

  function destroy() {
    if (destroyed) return;
    close({ restoreFocus: false });
    destroyed = true;
    startButton?.removeEventListener('click', onStartClick);
    unmountControls(controlsBar);
    menu.remove();
  }

  return {
    element: menu,
    open,
    close,
    toggle,
    isOpen: () => opened,
    update,
    refresh: update,
    destroy,
  };
}
