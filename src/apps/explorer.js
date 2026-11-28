// File Explorer window content. Also used for the Recycle Bin (empty list).
// renderExplorer(contentEl, { files, onOpen, announce, emptyText, label, doc })
//   -> { update(files), destroy(), element }
import { moveIndex } from '../os/iconGrid.js';

export const RECYCLE_EMPTY_TEXT = 'Recycle Bin is empty.';
export const EXPLORER_EMPTY_TEXT = 'This folder is empty.';

const NAV_KEYS = new Set(['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End']);

export function statusText(status) {
  return status === 'unlocked' ? 'unlocked' : status === 'locked' ? 'locked' : 'not available yet';
}

export function renderExplorer(contentEl, opts = {}) {
  const doc = opts.doc || contentEl.ownerDocument || globalThis.document;
  const onOpen = typeof opts.onOpen === 'function' ? opts.onOpen : () => {};
  const announce = typeof opts.announce === 'function' ? opts.announce : () => {};
  const emptyText = opts.emptyText || EXPLORER_EMPTY_TEXT;
  let files = Array.isArray(opts.files) ? opts.files.slice() : [];
  let selectedId = null;
  let rovingId = null;
  let rows = [];

  const root = doc.createElement('div');
  root.className = 'explorer';
  contentEl.append(root);

  function indexOfId(id) {
    return files.findIndex((f) => f.id === id);
  }

  function applyState() {
    rows.forEach((row, i) => {
      const id = files[i].id;
      row.tabIndex = id === rovingId ? 0 : -1;
      row.setAttribute('aria-selected', id === selectedId ? 'true' : 'false');
      row.classList.toggle('is-selected', id === selectedId);
    });
  }

  function select(id, { focus = false } = {}) {
    selectedId = id;
    rovingId = id;
    applyState();
    if (focus) {
      const row = rows[indexOfId(id)];
      if (row && typeof row.focus === 'function') row.focus();
    }
  }

  function open(file) {
    announce(`Opening ${file.name}`);
    onOpen(file);
  }

  function render() {
    root.replaceChildren();
    rows = [];
    if (files.length === 0) {
      rovingId = null;
      selectedId = null;
      const p = doc.createElement('p');
      p.className = 'explorer__empty';
      p.setAttribute('role', 'status');
      p.textContent = emptyText;
      root.append(p);
      return;
    }
    if (indexOfId(selectedId) < 0) selectedId = null;
    if (indexOfId(rovingId) < 0) rovingId = selectedId !== null ? selectedId : files[0].id;

    const list = doc.createElement('div');
    list.className = 'explorer__list';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', opts.label || 'Files');

    files.forEach((file, i) => {
      const row = doc.createElement('div');
      row.className = `explorer__item explorer__item--${file.status || 'unavailable'}`;
      row.setAttribute('role', 'option');
      row.dataset.fileId = file.id;
      row.setAttribute('aria-label', `${file.name}, ${statusText(file.status)}`);

      const icon = doc.createElement('span');
      icon.className = 'explorer__icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = file.status !== 'unlocked' ? '\u{1F512}' : '\u{1F4C4}';

      const name = doc.createElement('span');
      name.className = 'explorer__name';
      name.setAttribute('aria-hidden', 'true');
      name.textContent = file.name;

      const status = doc.createElement('span');
      status.className = 'explorer__status';
      status.setAttribute('aria-hidden', 'true');
      status.textContent = statusText(file.status);

      row.append(icon, name, status);

      row.addEventListener('click', () => select(file.id));
      row.addEventListener('dblclick', () => {
        select(file.id);
        open(file);
      });
      row.addEventListener('focus', () => {
        rovingId = file.id;
        applyState();
      });
      row.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          select(file.id);
          open(file);
          return;
        }
        if (NAV_KEYS.has(event.key)) {
          event.preventDefault();
          const next = moveIndex(i, event.key, { count: files.length, rows: files.length });
          if (next >= 0) select(files[next].id, { focus: true });
        }
      });

      rows.push(row);
      list.append(row);
    });
    root.append(list);
    applyState();
  }

  render();

  return {
    element: root,
    update(nextFiles) {
      const active = doc.activeElement;
      const hadFocus = !!active && root.contains(active);
      files = Array.isArray(nextFiles) ? nextFiles.slice() : [];
      render();
      if (hadFocus && rovingId !== null) {
        const row = rows[indexOfId(rovingId)];
        if (row && typeof row.focus === 'function') row.focus();
      }
    },
    destroy() {
      root.remove();
      rows = [];
    },
  };
}

export function renderRecycleBin(contentEl, opts = {}) {
  return renderExplorer(contentEl, {
    ...opts,
    files: [],
    emptyText: RECYCLE_EMPTY_TEXT,
    label: 'Recycle Bin',
  });
}
