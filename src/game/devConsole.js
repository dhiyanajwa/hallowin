// Console_Message: the ARG note Mira leaves in the browser developer console.
// No top-level browser references, so the module imports under Node.
export const CONSOLE_LINES = Object.freeze([
  "If you can read this, you're already learning.",
  "They erased me from the team page. Look at what's left.",
  "I'm not where they think I am.",
  '\u2014 M',
]);
let logged = false;
// Logs each line with its own log() call, once per page load.
// Returns true when it logged. Never throws.
export function logConsoleMessage(logger = globalThis.console) {
  if (logged) return false;
  logged = true;
  try {
    for (const line of CONSOLE_LINES) logger.log(line);
    return true;
  } catch {
    // A missing or broken console must not stop the game.
    return false;
  }
}
