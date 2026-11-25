// Scare gate and registry. No top-level browser references.

// A keystroke suppresses scares for this long (Requirement 10.8).
export const TYPING_WINDOW_MS = 3000;

// Creates the gate that decides whether a scare may fire.
// `now` and `isCalmMode` are injected so tests can use a fake clock.
export function createScareGate({ now = () => Date.now(), isCalmMode }) {
  let lastKeystrokeAt = -Infinity;
  return {
    // Call on every Code_Box keydown/input.
    noteKeystroke() {
      lastKeystrokeAt = now();
    },
    // True for t <= now < t + TYPING_WINDOW_MS after a keystroke at t.
    isTyping() {
      return now() - lastKeystrokeAt < TYPING_WINDOW_MS;
    },
    // Scares may fire only outside Calm Mode and when not typing.
    canFire() {
      return !isCalmMode() && !this.isTyping();
    },
  };
}

// Registry of scare effects by name, and the gate that guards them.
const scares = new Map();
let activeGate = null;

// Sets the gate used by fireScare. Until set, no scare can fire.
export function setScareGate(gate) {
  activeGate = gate;
}

// Registers a scare effect under a name.
export function registerScare(name, fn) {
  scares.set(name, fn);
}

// Fires a registered scare. Does nothing unless the gate allows it.
export function fireScare(name, ...args) {
  const fn = scares.get(name);
  if (!fn || !activeGate || !activeGate.canFire()) return false;
  fn(...args);
  return true;
}

// Removes all registered scares and the gate (used by tests).
export function clearScares() {
  scares.clear();
  activeGate = null;
}
