// Shared aria-live region helper. One region is reused for all announcements
// (loading status, feedback messages, hints) so ordering stays predictable.

// Wraps an existing element (e.g. #live-region). Returns { announce(text) }.
export function createLiveRegion(element) {
  return {
    // Sets the announced text exactly as given.
    announce(text) {
      // Clear first so repeating identical text is announced again.
      if (element.textContent === text) element.textContent = '';
      element.textContent = text;
    },
    clear() {
      element.textContent = '';
    },
  };
}

// Convenience: wrap the page's #live-region element.
export function getSharedLiveRegion(doc = globalThis.document) {
  return createLiveRegion(doc.getElementById('live-region'));
}
