// Lock_Screen: Mira's avatar, name, clock, and password box.
import { loadProgress, saveProgress } from '../game/progress.js';

export const AVATAR_SRC = 'assets/images/mira-avatar.svg';
export const CLOCK_INTERVAL_MS = 60000;

// Format a Date in the browser locale (12h or 24h follows the locale).
export function formatClock(date, locale) {
  return date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}

// Record that the lock screen has been shown (Requirement 11.2).
function markBootSeen() {
  const progress = loadProgress();
  if (!progress.bootSeen) saveProgress({ ...progress, bootSeen: true });
}

// Small helper to build an element with a class and optional text.
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Mount the Lock_Screen into `root`.
// Returns { element, passwordArea, setCalmMode, destroy }.
// The tutorial UI can replace the contents of `passwordArea`.
export function mountLockScreen(root, { isCalmMode = () => false, now = () => new Date() } = {}) {
  const screen = el('section', 'lock-screen');
  screen.setAttribute('aria-label', 'Lock screen');

  // Clock: time only, refreshed once per minute.
  const clock = el('time', 'lock-clock');
  const updateClock = () => {
    const date = now();
    clock.textContent = formatClock(date);
    clock.dateTime = date.toISOString();
  };
  updateClock();

  // Identity block: avatar and name.
  const avatar = el('img', 'lock-avatar');
  avatar.src = AVATAR_SRC;
  avatar.alt = 'Avatar of Mira Hale, a smiling woman with dark hair';
  avatar.width = 128;
  avatar.height = 128;
  const name = el('h1', 'lock-name', 'Mira Hale');

  // Password area: starts with a fake password box and blinking cursor.
  const passwordArea = el('div', 'lock-password-area');
  const box = el('div', 'lock-password-box');
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', 'Password box, empty');
  const placeholder = el('span', 'lock-password-placeholder', 'Password');
  const cursor = el('span', 'lock-cursor');
  cursor.setAttribute('aria-hidden', 'true');
  box.append(placeholder, cursor);
  passwordArea.append(box);

  screen.append(clock, avatar, name, passwordArea);

  // Calm Mode slows the cursor blink to no faster than 1 blink per second.
  const setCalmMode = (on) => screen.classList.toggle('calm', on === true);
  setCalmMode(isCalmMode());

  root.append(screen);
  const timer = setInterval(updateClock, CLOCK_INTERVAL_MS);
  markBootSeen();

  return {
    element: screen,
    passwordArea,
    setCalmMode,
    destroy() {
      clearInterval(timer);
      screen.remove();
    },
  };
}
