// Ending reducer: pure state machine for send_evidence.exe and the two endings.
// No imports, no DOM, no clock. The Desktop runs the returned effects in order.
//
// Events: { type: 'open' | 'cancel' | 'typingDone' | 'messageClosed' |
//   'tryAgain' | 'destroy' }, { type: 'choose', choice: 'A' | 'B', reduced },
//   { type: 'timer', name: 'credits' | 'screen' }.
// Effects: { type: 'openChoice' }, { type: 'closeChoice' },
//   { type: 'save', choice }, { type: 'reportChoice', choice },
//   { type: 'openMessage', instant }, { type: 'stopTyping' },
//   { type: 'schedule', name, ms }, { type: 'openCredits' },
//   { type: 'showSignIn', silent }, { type: 'showEndingB', fade },
//   { type: 'removeEndingB' }, { type: 'cancelAll' }.

export const ENDING_CHOICES = Object.freeze(["A", "B"]);
export const MIRA_MESSAGE = "You found me. Now they can't say I don't exist.";
export const MIRA_TITLE = "mira.txt";
export const TYPE_INTERVAL_MS = 40;
export const CREDITS_DELAY_MS = 2000; // inside R13.6's 1 to 3 seconds
export const CREDITS_TITLE = "Credits";
export const SIGN_IN_HOLD_MS = 2000; // R14.3
export const FADE_MS = 1500; // R14.3, used by the CSS animation
export const ENDING_B_TIME = "11:52 PM";
export const ENDING_B_DATE = "October 31";
export const CHOICE_TITLE = "send_evidence.exe";
export const CHOICE_MESSAGE = "Mira's evidence is ready. What do you do?";
export const CHOICE_SEND = "Send the evidence";
export const CHOICE_CLOSE = "Close the laptop";

const CREDITS_FICTION_LINE = "All characters are fictional.";
const PHASES = Object.freeze([
  "idle", "choice", "aTyping", "aWaitCredits", "bSignIn", "bScreen", "destroyed",
]);

// The first `count` characters of `message`, with `count` clamped to the message length.
export function typedPrefix(message, count) {
  if (typeof message !== "string") return "";
  if (typeof count !== "number" || Number.isNaN(count)) return "";
  const n = Math.min(message.length, Math.max(0, Math.floor(count)));
  return message.slice(0, n);
}

// The Credits_Window lines: the game title, then the fiction line (R13.7).
export function creditsLines(gameTitle) {
  return [gameTitle, CREDITS_FICTION_LINE];
}

export function createEndingState() {
  return { phase: "idle", choice: null, reduced: false };
}

// True for a state object this reducer can work with.
function isEndingState(state) {
  return (
    state !== null &&
    typeof state === "object" &&
    PHASES.includes(state.phase) &&
    (state.choice === null || ENDING_CHOICES.includes(state.choice)) &&
    typeof state.reduced === "boolean"
  );
}

function withPhase(state, phase, extra) {
  return { phase, choice: state.choice, reduced: state.reduced, ...extra };
}

// Choosing A or B: one save, close the dialog, report, then start the ending.
function choose(state, choice, reduced) {
  const head = [
    { type: "save", choice },
    { type: "closeChoice" },
    { type: "reportChoice", choice },
  ];
  if (choice === "A") {
    const effects = [...head, { type: "openMessage", instant: reduced }];
    if (reduced) effects.push({ type: "schedule", name: "credits", ms: CREDITS_DELAY_MS });
    const phase = reduced ? "aWaitCredits" : "aTyping";
    return { state: withPhase(state, phase, { choice, reduced }), effects };
  }
  const effects = [
    ...head,
    { type: "showSignIn", silent: reduced },
    { type: "schedule", name: "screen", ms: SIGN_IN_HOLD_MS },
  ];
  return { state: withPhase(state, "bSignIn", { choice, reduced }), effects };
}

// One transition from the design table; null means "ignore this event".
function step(state, event) {
  const { phase } = state;
  const type = event.type;
  if (phase === "destroyed") return null;
  if (type === "destroy") {
    return { state: withPhase(state, "destroyed"), effects: [{ type: "cancelAll" }] };
  }
  if (phase === "idle" && type === "open") {
    return { state: withPhase(state, "choice"), effects: [{ type: "openChoice" }] };
  }
  if (phase === "choice" && type === "cancel") {
    return { state: withPhase(state, "idle"), effects: [{ type: "closeChoice" }] };
  }
  if (phase === "choice" && type === "choose") {
    const choice = event.choice;
    if (!ENDING_CHOICES.includes(choice)) return null;
    return choose(state, choice, event.reduced === true);
  }
  if (phase === "aTyping" && (type === "typingDone" || type === "messageClosed")) {
    return {
      state: withPhase(state, "aWaitCredits"),
      effects: [
        { type: "stopTyping" },
        { type: "schedule", name: "credits", ms: CREDITS_DELAY_MS },
      ],
    };
  }
  if (phase === "aWaitCredits" && type === "timer" && event.name === "credits") {
    return { state: withPhase(state, "idle"), effects: [{ type: "openCredits" }] };
  }
  if (phase === "bSignIn" && type === "timer" && event.name === "screen") {
    return {
      state: withPhase(state, "bScreen"),
      effects: [{ type: "showEndingB", fade: !state.reduced }],
    };
  }
  if (phase === "bScreen" && type === "tryAgain") {
    return { state: withPhase(state, "idle"), effects: [{ type: "removeEndingB" }] };
  }
  return null;
}

// Pure reducer: returns { state, effects }. Unknown or malformed input gives
// the same state and no effects. Never throws.
export function reduceEnding(state, event) {
  try {
    if (!isEndingState(state)) return { state, effects: [] };
    if (event === null || typeof event !== "object") return { state, effects: [] };
    const result = step(state, event);
    return result || { state, effects: [] };
  } catch {
    return { state, effects: [] };
  }
}
