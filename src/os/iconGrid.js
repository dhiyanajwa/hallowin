// Pure icon-grid navigation helpers. No DOM.
// Layout is column-major: top to bottom, then left to right.

/**
 * Number of rows that fit in heightPx given cellPx per row. At least 1.
 */
export function gridRows(heightPx, cellPx) {
  const h = Number(heightPx);
  const c = Number(cellPx);
  if (!Number.isFinite(h) || !Number.isFinite(c) || c <= 0 || h <= 0) return 1;
  return Math.max(1, Math.floor(h / c));
}

/**
 * Returns the next index for an arrow/Home/End key. Result is always in
 * [0, count - 1]; count <= 0 returns -1. Unknown keys keep the index.
 */
export function moveIndex(index, key, { count, rows } = {}) {
  const n = Number.isFinite(count) ? Math.floor(count) : 0;
  if (n <= 0) return -1;
  const r = Number.isFinite(rows) && rows >= 1 ? Math.floor(rows) : 1;
  const raw = Number.isFinite(index) ? Math.floor(index) : 0;
  const i = Math.min(n - 1, Math.max(0, raw));

  switch (key) {
    case 'ArrowDown':
      return (i + 1) % r !== 0 && i + 1 < n ? i + 1 : i;
    case 'ArrowUp':
      return i % r !== 0 ? i - 1 : i;
    case 'ArrowRight':
      return i + r < n ? i + r : i;
    case 'ArrowLeft':
      return i - r >= 0 ? i - r : i;
    case 'Home':
      return 0;
    case 'End':
      return n - 1;
    default:
      return i;
  }
}
