// Focus trap: keeps Tab / Shift+Tab inside a container while it is open.
// Shared by the Sticky_Note and the Unlock_Dialog. No top-level browser refs.

export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

// Returns the container's currently focusable elements, in DOM order.
export function getFocusable(container) {
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));
}

// Installs a keydown handler on `container`. Returns { release() }.
// `doc` is injectable so tests can pass a fake document.
export function createFocusTrap(container, { doc = globalThis.document } = {}) {
  function onKeydown(event) {
    if (event.key !== 'Tab') return;
    const items = getFocusable(container);
    if (items.length === 0) {
      event.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = doc.activeElement;
    const index = items.indexOf(active);

    if (event.shiftKey) {
      // Wrap backward from the first element (or from outside the dialog).
      if (index <= 0) {
        event.preventDefault();
        last.focus();
      }
    } else if (index === -1 || active === last) {
      // Wrap forward from the last element (or from outside the dialog).
      event.preventDefault();
      first.focus();
    }
  }

  container.addEventListener('keydown', onKeydown);
  return {
    release() {
      container.removeEventListener('keydown', onKeydown);
    },
  };
}
