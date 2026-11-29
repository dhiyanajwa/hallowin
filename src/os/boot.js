// Boot_Screen: 1s black, then logo + loading indicator for 3s, then lock screen.
import { registerScare, fireScare } from '../game/scares.js';

export const BLACK_MS = 1000;
export const LOGO_MS = 3000;
export const LOGO_SRC = 'assets/images/hallowin-logo.svg';
// The game's title. "HalloWin" stays the name of the OS.
export const GAME_TITLE = "Searching for the Developer That Doesn't Exist";

// Registers the boot flicker. fireScare gates it on Calm Mode and typing.
function registerBootFlicker() {
  registerScare('boot-flicker', (el) => {
    el.classList.add('boot-flicker');
  });
}

// Builds the boot DOM: a hidden logo area and a host for the shared controls.
function buildBootDom(doc) {
  const screen = doc.createElement('div');
  screen.className = 'boot-screen';

  const logoArea = doc.createElement('div');
  logoArea.className = 'boot-logo-area';
  logoArea.hidden = true;

  const img = doc.createElement('img');
  img.className = 'boot-logo';
  img.src = LOGO_SRC;
  img.alt = 'HalloWin logo';

  const title = doc.createElement('p');
  title.className = 'boot-title';
  title.textContent = 'HalloWin';
  const subtitle = doc.createElement('p');
  subtitle.className = 'boot-subtitle';
  subtitle.textContent = GAME_TITLE;

  const spinner = doc.createElement('div');
  spinner.className = 'boot-spinner';
  spinner.setAttribute('role', 'progressbar');
  spinner.setAttribute('aria-label', 'Loading');

  logoArea.append(img, title, subtitle, spinner);

  // The Calm Mode toggle and Reset button mount here.
  const controls = doc.createElement('div');
  controls.className = 'boot-controls';

  screen.append(logoArea, controls);
  return { screen, logoArea, controls };
}

// Shows the Boot_Screen inside `root`. Calls `onDone` once, on timeout or skip.
// Returns { skip, destroy, controlsHost }.
export function showBootScreen(root, options = {}) {
  const {
    onDone = () => {},
    doc = root.ownerDocument,
    setTimer = (fn, ms) => setTimeout(fn, ms),
    clearTimer = (id) => clearTimeout(id),
  } = options;

  registerBootFlicker();
  const { screen, logoArea, controls } = buildBootDom(doc);
  root.replaceChildren(screen);

  let finished = false;
  let blackTimer = null;
  let logoTimer = null;

  // Stops timers and the key listener.
  function cleanup() {
    clearTimer(blackTimer);
    clearTimer(logoTimer);
    doc.removeEventListener('keydown', onKeyDown);
  }

  // Ends the boot screen once and proceeds to the lock screen.
  function finish() {
    if (finished) return;
    finished = true;
    cleanup();
    onDone();
  }

  // Escape or Enter skips immediately (Requirement 1.5).
  function onKeyDown(event) {
    if (event.key === 'Escape' || event.key === 'Enter') finish();
  }
  doc.addEventListener('keydown', onKeyDown);

  // After the black period, show the logo, then wait LOGO_MS.
  blackTimer = setTimer(() => {
    logoArea.hidden = false;
    fireScare('boot-flicker', logoArea); // no-op in Calm Mode
    logoTimer = setTimer(finish, LOGO_MS);
  }, BLACK_MS);

  return {
    skip: finish,
    destroy() {
      finished = true;
      cleanup();
    },
    controlsHost: controls,
  };
}
