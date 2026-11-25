// Pure Window_Model: geometry, z-order and focus. No DOM, no mutation.
// State: { windows: { [id]: Window }, order: string[] (bottom -> top), focusedId: string | null }
// Window: { id, title, x, y, w, h, minimized, maximized, restoreRect | null }

export const TASKBAR_HEIGHT = 48;
export const MIN_W = 320;
export const MIN_H = 200;
export const STEP = 16;
export const CASCADE = 32;

const DEFAULT_W = 640;
const DEFAULT_H = 420;

function num(v, fallback = 0) {
  return Number.isFinite(v) ? v : fallback;
}

function clamp(v, lo, hi) {
  return Math.min(Math.max(v, lo), hi);
}

export function workArea(screen) {
  const width = Math.max(0, num(screen && screen.width));
  const height = Math.max(0, num(screen && screen.height) - TASKBAR_HEIGHT);
  return { x: 0, y: 0, w: width, h: height };
}

// Size first (min, then <= area), then position inside the area.
export function clampRect(rect, area) {
  const minW = Math.min(MIN_W, area.w);
  const minH = Math.min(MIN_H, area.h);
  const w = clamp(num(rect.w, minW), minW, area.w);
  const h = clamp(num(rect.h, minH), minH, area.h);
  const x = clamp(num(rect.x), area.x, area.x + area.w - w);
  const y = clamp(num(rect.y), area.y, area.y + area.h - h);
  return { x, y, w, h };
}

export function createState() {
  return { windows: {}, order: [], focusedId: null };
}

export function topmostVisibleId(state) {
  for (let i = state.order.length - 1; i >= 0; i--) {
    const id = state.order[i];
    if (!state.windows[id].minimized) return id;
  }
  return null;
}

function normalize(state) {
  const focusedId = topmostVisibleId(state);
  return focusedId === state.focusedId ? state : { ...state, focusedId };
}

function withWindow(state, id, win) {
  return { ...state, windows: { ...state.windows, [id]: win } };
}

function has(state, id) {
  return Object.prototype.hasOwnProperty.call(state.windows, id);
}

function rectOf(win) {
  return { x: win.x, y: win.y, w: win.w, h: win.h };
}

export function openWindow(state, { id, title, w, h }, screen) {
  if (has(state, id)) return focusWindow(state, id);
  const area = workArea(screen);
  const size = clampRect(
    { x: 0, y: 0, w: num(w, DEFAULT_W), h: num(h, DEFAULT_H) },
    area
  );
  // Cascade: each open window shifts by CASCADE, wrapping inside the area.
  const n = state.order.length;
  const maxX = area.w - size.w;
  const maxY = area.h - size.h;
  const x = maxX > 0 ? (CASCADE * (n + 1)) % (maxX + 1) : 0;
  const y = maxY > 0 ? (CASCADE * (n + 1)) % (maxY + 1) : 0;
  const win = {
    id,
    title,
    ...clampRect({ x, y, w: size.w, h: size.h }, area),
    minimized: false,
    maximized: false,
    restoreRect: null,
  };
  return normalize({
    windows: { ...state.windows, [id]: win },
    order: [...state.order, id],
    focusedId: state.focusedId,
  });
}

export function focusWindow(state, id) {
  if (!has(state, id)) return state;
  const win = state.windows[id];
  const next = {
    windows: win.minimized
      ? { ...state.windows, [id]: { ...win, minimized: false } }
      : state.windows,
    order: [...state.order.filter((o) => o !== id), id],
    focusedId: state.focusedId,
  };
  return normalize(next);
}

export function closeWindow(state, id) {
  if (!has(state, id)) return state;
  const windows = { ...state.windows };
  delete windows[id];
  return normalize({
    windows,
    order: state.order.filter((o) => o !== id),
    focusedId: state.focusedId,
  });
}

export function minimizeWindow(state, id) {
  if (!has(state, id)) return state;
  const win = state.windows[id];
  if (win.minimized) return state;
  return normalize(withWindow(state, id, { ...win, minimized: true }));
}

export function toggleMaximize(state, id, screen) {
  if (!has(state, id)) return state;
  const area = workArea(screen);
  const win = state.windows[id];
  let next;
  if (win.maximized) {
    const back = clampRect(win.restoreRect || rectOf(win), area);
    next = withWindow(state, id, {
      ...win,
      ...back,
      maximized: false,
      restoreRect: null,
    });
  } else {
    next = withWindow(state, id, {
      ...win,
      ...area,
      maximized: true,
      restoreRect: rectOf(win),
    });
  }
  return focusWindow(next, id);
}

export function setRect(state, id, rect, screen) {
  if (!has(state, id)) return state;
  const win = state.windows[id];
  if (win.maximized) return state;
  const r = clampRect(rect, workArea(screen));
  return withWindow(state, id, { ...win, ...r });
}

export function moveWindow(state, id, dx, dy, screen) {
  if (!has(state, id)) return state;
  const win = state.windows[id];
  if (win.maximized) return state;
  return setRect(
    state,
    id,
    { x: win.x + num(dx), y: win.y + num(dy), w: win.w, h: win.h },
    screen
  );
}

export function resizeWindow(state, id, edge, dx, dy, screen) {
  if (!has(state, id)) return state;
  const win = state.windows[id];
  if (win.maximized) return state;
  const area = workArea(screen);
  const minW = Math.min(MIN_W, area.w);
  const minH = Math.min(MIN_H, area.h);
  const e = String(edge);
  const right = win.x + win.w;
  const bottom = win.y + win.h;
  let { x, y, w, h } = win;

  if (e.includes("e")) {
    w = clamp(win.w + num(dx), minW, Math.max(minW, area.x + area.w - win.x));
  } else if (e.includes("w")) {
    w = clamp(win.w - num(dx), minW, Math.max(minW, right - area.x));
    x = right - w; // right edge is the anchor
  }
  if (e.includes("s")) {
    h = clamp(win.h + num(dy), minH, Math.max(minH, area.y + area.h - win.y));
  } else if (e.includes("n")) {
    h = clamp(win.h - num(dy), minH, Math.max(minH, bottom - area.y));
    y = bottom - h; // bottom edge is the anchor
  }
  const r = clampRect({ x, y, w, h }, area);
  return withWindow(state, id, { ...win, ...r });
}

export function reclampAll(state, screen) {
  const area = workArea(screen);
  const windows = {};
  for (const id of state.order) {
    const win = state.windows[id];
    if (win.maximized) {
      windows[id] = {
        ...win,
        ...area,
        restoreRect: win.restoreRect ? clampRect(win.restoreRect, area) : null,
      };
    } else {
      windows[id] = { ...win, ...clampRect(rectOf(win), area) };
    }
  }
  return normalize({ ...state, windows });
}

export function taskbarClick(state, id) {
  if (!has(state, id)) return state;
  const win = state.windows[id];
  if (win.minimized || state.focusedId !== id) return focusWindow(state, id);
  return minimizeWindow(state, id);
}
