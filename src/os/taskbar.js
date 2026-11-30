// Taskbar: Start_Button, pinned app buttons, Task_Buttons, System_Tray.
//
// createTaskbar({ doc, apps, onStart, onApp, onTaskClick, now, hour12, intervalMs })
//   apps:        [{ id, label, icon?, svgIcon? }] pinned app buttons (icon is a
//                short glyph; svgIcon(doc) builds an aria-hidden inline SVG)
//   onStart:     () => void, Start_Button activated
//   onApp:       (appId) => void, pinned app button activated
//   onTaskClick: (windowId) => void, Task_Button activated (wire to wm.taskbarClick)
//   now:         () => Date (default: new Date())
//
// The result is shaped so it can be passed as the `taskbar` option of the
// window manager: { addButton({id,title}), removeButton(id), update(state) }.
// It also exposes showCountdown(text, label), setCountdown(text, label) and
// hideCountdown() for the Countdown_Display in the System_Tray.
import { formatClock } from './clockText.js';
import { isCalmMode, onCalmModeChange } from './controls.js';
import { getSharedFullscreenToggle } from './fullscreen.js';

export const CLOCK_INTERVAL_MS = 15000;

export function calmIndicatorText(on) {
  return on ? 'Calm Mode on' : 'Calm Mode off';
}

export function createTaskbar({
  doc,
  apps = [],
  onStart,
  onApp,
  onTaskClick,
  now = () => new Date(),
  hour12 = true,
  intervalMs = CLOCK_INTERVAL_MS,
} = {}) {
  const d = doc || globalThis.document;
  let destroyed = false;

  const el = d.createElement('nav');
  el.className = 'taskbar';
  el.setAttribute('aria-label', 'Taskbar');

  const spacer = d.createElement('div');
  spacer.className = 'taskbar__spacer';
  spacer.setAttribute('aria-hidden', 'true');

  const center = d.createElement('div');
  center.className = 'taskbar__center';

  const startButton = d.createElement('button');
  startButton.type = 'button';
  startButton.className = 'taskbar__btn taskbar__start';
  startButton.setAttribute('aria-label', 'Start');
  startButton.setAttribute('aria-haspopup', 'dialog');
  startButton.setAttribute('aria-expanded', 'false');
  startButton.textContent = 'HalloWin';
  startButton.addEventListener('click', () => {
    if (typeof onStart === 'function') onStart();
  });
  center.appendChild(startButton);

  for (const app of apps) {
    const b = d.createElement('button');
    b.type = 'button';
    b.className = 'taskbar__btn taskbar__app';
    b.dataset.appId = app.id;
    b.setAttribute('aria-label', app.label);
    // An inline SVG builder (aria-hidden) wins over the glyph text.
    if (typeof app.svgIcon === 'function') b.append(app.svgIcon(d));
    else b.textContent = app.icon || app.label;
    b.addEventListener('click', () => {
      if (typeof onApp === 'function') onApp(app.id);
    });
    center.appendChild(b);
  }

  const tasks = d.createElement('div');
  tasks.className = 'taskbar__tasks';
  center.appendChild(tasks);

  // System tray: Fullscreen_Button, Calm_Indicator and clock (no live region).
  const tray = d.createElement('div');
  tray.className = 'taskbar__tray';

  const calmEl = d.createElement('span');
  calmEl.className = 'taskbar__calm';
  calmEl.setAttribute('role', 'img');

  const clockEl = d.createElement('div');
  clockEl.className = 'taskbar__clock';
  const timeEl = d.createElement('span');
  timeEl.className = 'taskbar__time';
  const dateEl = d.createElement('span');
  dateEl.className = 'taskbar__date';
  clockEl.append(timeEl, dateEl);

  // Fullscreen_Button before the Calm_Indicator (hidden without support).
  const fsToggle = getSharedFullscreenToggle(d);
  const fsButton = fsToggle.createButton({ className: 'taskbar__btn taskbar__fullscreen', doc: d });

  tray.append(fsButton, calmEl, clockEl);
  el.append(spacer, center, tray);

  function renderCalm(on) {
    const text = calmIndicatorText(on === true);
    calmEl.setAttribute('aria-label', text);
    calmEl.setAttribute('title', text);
    calmEl.dataset.calm = on ? 'on' : 'off';
    calmEl.textContent = on ? 'Calm' : 'Calm off';
  }

  function tick() {
    const c = formatClock(now(), { hour12 });
    timeEl.textContent = c.time;
    dateEl.textContent = c.dateText;
  }

  renderCalm(isCalmMode());
  tick();
  const timer = setInterval(tick, intervalMs);
  const unsubscribe = onCalmModeChange((on) => {
    if (!destroyed) renderCalm(on);
  });

  // ---- Task_Buttons ------------------------------------------------------

  const buttons = new Map(); // window id -> button

  function addButton({ id, title }) {
    if (destroyed || buttons.has(id)) return;
    const b = d.createElement('button');
    b.type = 'button';
    b.className = 'taskbar__btn taskbar__task';
    b.dataset.windowId = id;
    b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', title);
    b.textContent = title;
    b.addEventListener('click', () => {
      if (typeof onTaskClick === 'function') onTaskClick(id);
    });
    buttons.set(id, b);
    tasks.appendChild(b);
  }

  function removeButton(id) {
    const b = buttons.get(id);
    if (!b) return;
    if (b.parentNode) b.parentNode.removeChild(b);
    buttons.delete(id);
  }

  // Active = the focused, non-minimized window.
  function update(state) {
    const focusedId = state && state.focusedId;
    const wins = (state && state.windows) || {};
    for (const [id, b] of buttons) {
      const w = wins[id];
      if (w && w.title && b.textContent !== w.title) {
        b.textContent = w.title;
        b.setAttribute('aria-label', w.title);
      }
      const active = id === focusedId && !!w && !w.minimized;
      b.setAttribute('aria-pressed', String(active));
      b.classList.toggle('is-active', active);
    }
  }

  function setStartExpanded(open) {
    startButton.setAttribute('aria-expanded', String(!!open));
  }

  // ---- Countdown_Display -------------------------------------------------
  // Created on the first showCountdown; the tray is untouched until then.

  let countdownEl = null;

  function renderCountdown(text, label) {
    countdownEl.textContent = String(text);
    countdownEl.setAttribute('aria-label', String(label || text));
  }

  // Show the countdown directly before the clock.
  function showCountdown(text, label) {
    if (destroyed) return;
    if (!countdownEl) {
      countdownEl = d.createElement('span');
      countdownEl.className = 'taskbar__countdown';
      countdownEl.setAttribute('role', 'timer');
    }
    renderCountdown(text, label);
    tray.replaceChildren(fsButton, calmEl, countdownEl, clockEl);
  }

  // Update the shown text and accessible name (no-op before show).
  function setCountdown(text, label) {
    if (destroyed || !countdownEl) return;
    renderCountdown(text, label);
  }

  // Restore exactly the existing tray children.
  function hideCountdown() {
    if (destroyed || !countdownEl) return;
    tray.replaceChildren(fsButton, calmEl, clockEl);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    clearInterval(timer);
    unsubscribe();
    fsToggle.releaseButton(fsButton);
    buttons.clear();
    countdownEl = null;
    if (el.parentNode) el.parentNode.removeChild(el);
  }

  return {
    el,
    startButton,
    tasks,
    calmEl,
    clockEl,
    addButton,
    removeButton,
    update,
    setStartExpanded,
    tick,
    showCountdown,
    setCountdown,
    hideCountdown,
    destroy,
  };
}
