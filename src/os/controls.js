// Shared controls: Calm Mode toggle and "Reset game" button with confirmation.
// Mount them on the Boot_Screen, Lock_Screen, and Placeholder_Desktop.
// No top-level browser references, so the module imports under Node.

import { loadProgress, saveProgress, resetProgress } from '../game/progress.js';
import { getSharedFullscreenToggle } from './fullscreen.js';

let calmMode = false;
const calmListeners = new Set();
const toggleButtons = new Set();
// Fullscreen_Button -> the toggle that created it, for release on unmount.
const fullscreenToggles = new WeakMap();

// Current Calm Mode value. Pass this as `isCalmMode` to the scare gate.
export function isCalmMode() {
  return calmMode;
}

// Subscribe to Calm Mode changes. Returns an unsubscribe function.
export function onCalmModeChange(fn) {
  calmListeners.add(fn);
  return () => calmListeners.delete(fn);
}

// Reflect Calm Mode on the page and on every mounted toggle.
function applyCalmToPage() {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('calm-mode', calmMode);
    document.documentElement.dataset.calm = calmMode ? 'on' : 'off';
  }
  for (const btn of toggleButtons) {
    btn.setAttribute('aria-pressed', String(calmMode));
    btn.textContent = calmMode ? 'Calm Mode: On' : 'Calm Mode: Off';
  }
}

// Set Calm Mode in memory and on the page, without saving.
export function applyCalmMode(value) {
  calmMode = value === true;
  applyCalmToPage();
  for (const fn of calmListeners) fn(calmMode);
}

// Load progress and apply the saved (or reduced-motion default) Calm Mode.
// Call before the Boot_Screen renders. Returns the loaded progress.
export function initCalmMode() {
  const progress = loadProgress();
  applyCalmMode(progress.calmMode);
  return progress;
}

// Toggle Calm Mode, apply immediately, and save the setting.
export function setCalmMode(value) {
  applyCalmMode(value);
  saveProgress({ ...loadProgress(), calmMode });
}

// Build the Calm Mode toggle button.
export function createCalmToggle() {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'control-button calm-toggle';
  btn.setAttribute('aria-label', 'Calm Mode');
  btn.addEventListener('click', () => setCalmMode(!calmMode));
  toggleButtons.add(btn);
  applyCalmToPage();
  return btn;
}

// Build the Reset game button. The first click asks for confirmation.
// `onReset(freshProgress)` runs after a confirmed reset (restart at Boot_Screen).
export function createResetControl({ onReset } = {}) {
  const wrap = document.createElement('span');
  wrap.className = 'reset-control';

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'control-button reset-button';
  resetBtn.textContent = 'Reset game';

  const confirmBox = document.createElement('span');
  confirmBox.className = 'reset-confirm';
  confirmBox.setAttribute('role', 'group');
  confirmBox.setAttribute('aria-label', 'Confirm reset');
  confirmBox.hidden = true;

  const question = document.createElement('span');
  question.textContent = 'Erase all progress? Calm Mode stays as it is.';

  const yesBtn = document.createElement('button');
  yesBtn.type = 'button';
  yesBtn.className = 'control-button reset-yes';
  yesBtn.textContent = 'Yes, reset';

  const noBtn = document.createElement('button');
  noBtn.type = 'button';
  noBtn.className = 'control-button reset-no';
  noBtn.textContent = 'Cancel';

  confirmBox.append(question, yesBtn, noBtn);
  wrap.append(resetBtn, confirmBox);

  // Show or hide the confirmation step and move focus sensibly.
  function showConfirm(show) {
    confirmBox.hidden = !show;
    resetBtn.hidden = show;
    (show ? noBtn : resetBtn).focus();
  }

  resetBtn.addEventListener('click', () => showConfirm(true));
  noBtn.addEventListener('click', () => showConfirm(false));
  confirmBox.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') showConfirm(false);
  });
  yesBtn.addEventListener('click', () => {
    const fresh = resetProgress(); // keeps calmMode
    applyCalmMode(fresh.calmMode);
    showConfirm(false);
    if (onReset) onReset(fresh);
  });

  return wrap;
}

// Mount the controls into `container`: Calm Mode, Full screen, Reset game.
// Returns the controls element.
export function mountControls(container, { onReset } = {}) {
  const bar = document.createElement('div');
  bar.className = 'shared-controls';
  const fsToggle = getSharedFullscreenToggle(document);
  const fsButton = fsToggle.createButton({ className: 'control-button fullscreen-toggle' });
  fullscreenToggles.set(fsButton, fsToggle);
  bar.append(createCalmToggle(), fsButton, createResetControl({ onReset }));
  container.append(bar);
  return bar;
}

// Remove a mounted controls bar and forget its toggle buttons.
export function unmountControls(bar) {
  const toggle = bar.querySelector('.calm-toggle');
  if (toggle) toggleButtons.delete(toggle);
  // Release through the toggle that created the button, even if the
  // global document changed since mount.
  const fsButton = bar.querySelector('.fullscreen-toggle');
  if (fsButton) {
    const fsToggle = fullscreenToggles.get(fsButton) || getSharedFullscreenToggle(document);
    fsToggle.releaseButton(fsButton);
    fullscreenToggles.delete(fsButton);
  }
  bar.remove();
}
