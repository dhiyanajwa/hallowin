// Unlock_Dialog: the shared "Access Denied" dialog shell used by every locked item.
// Browser-only (uses the DOM). Problem content is supplied through the body slot.

import { createFocusTrap } from './focusTrap.js';
import { getSharedLiveRegion } from './liveRegion.js';

// Opens the dialog inside `parent`.
// options: { title?, content?: Node, initialFocus?: HTMLElement, doc? }
// Returns { element, body, announce, setInitialFocus, close }.
export function openUnlockDialog(parent, options = {}) {
  const doc = options.doc || globalThis.document;
  const live = getSharedLiveRegion(doc);

  const dialog = doc.createElement('div');
  dialog.className = 'unlock-dialog';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'unlock-dialog-title');

  const title = doc.createElement('h2');
  title.id = 'unlock-dialog-title';
  title.className = 'unlock-dialog__title';
  title.textContent = options.title || 'Access Denied';

  // Body slot: the problem content (prompt, Code_Box, buttons, feedback) goes here.
  const body = doc.createElement('div');
  body.className = 'unlock-dialog__body';
  if (options.content) body.appendChild(options.content);

  dialog.append(title, body);
  parent.appendChild(dialog);

  const trap = createFocusTrap(dialog, { doc });
  const previouslyFocused = doc.activeElement;

  // Moves focus to the given element (e.g. the Code_Box).
  function setInitialFocus(el) {
    if (el && typeof el.focus === 'function') el.focus();
  }
  if (options.initialFocus) setInitialFocus(options.initialFocus);

  // Optional Escape handler; without it Escape does nothing (Phase 1 behavior).
  if (typeof options.onEscape === 'function') {
    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') options.onEscape(e);
    });
  }

  let closed = false;
  return {
    element: dialog,
    body,
    announce: (text) => live.announce(text),
    setInitialFocus,
    close() {
      trap.release();
      dialog.remove();
      if (previouslyFocused && previouslyFocused.isConnected !== false
          && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      } else if (typeof options.fallbackFocus === 'function') {
        const target = options.fallbackFocus();
        if (target && typeof target.focus === 'function') target.focus();
      }
      if (!closed) {
        closed = true;
        if (typeof options.onClose === 'function') options.onClose();
      }
    },
  };
}
