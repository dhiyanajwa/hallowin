// Ending reducer: pure state machine for send_evidence.exe and the two endings.
// No imports, no DOM, no clock. The Desktop runs the returned effects in order.
//
// Events: { type: 'open' | 'cancel' | 'typingDone' | 'messageClosed' |
//   'continue' | 'tryAgain' | 'destroy' },
//   { type: 'choose', choice: 'A' | 'B', reduced },
//   { type: 'timer', name: 'credits' | 'titleCard' | 'titleLine' |
//   'unknown' | 'screen' }.
// Effects: { type: 'openChoice' }, { type: 'closeChoice' },
//   { type: 'save', choice }, { type: 'reportChoice', choice },
//   { type: 'openMessage', instant }, { type: 'stopTyping' },
//   { type: 'schedule', name, ms }, { type: 'showMiraToast', silent },
//   { type: 'showTitleCard', fade }, { type: 'openCredits' },
//   { type: 'showTitleLine' }, { type: 'removeTitleCard' },
//   { type: 'showSignIn', silent }, { type: 'openUnknown', instant },
//   { type: 'showEndingB', fade }, { type: 'removeEndingB' },
//   { type: 'cancelAll' }.

export const ENDING_CHOICES = Object.freeze(["A", "B"]);

// Mira's letter: nine paragraphs, one blank line between two (R1.2).
export const MIRA_LETTER_LINES = Object.freeze([
  "If you're reading this, you sent it.",
  "A year ago I locked everything inside this laptop and hoped someone would care enough to learn how to open it.",
  "You did. One print() at a time.",
  "Daniel took my work, and then he took my name. He made it look like I was never here.",
  "But code keeps records. Every file you opened was proof that I existed.",
  "I'm safe. I have been for a while. I just couldn't come back while nobody believed me.",
  "Now they will.",
  "Thank you for not closing the laptop.",
  "\u2014 Mira Hale, developer",
]);
export const MIRA_MESSAGE = MIRA_LETTER_LINES.join("\n\n");
export const MIRA_TITLE = "mira.txt";

// Title_Card (R3.4).
export const TITLE_SECOND_LINE = "She does.";
export const CONTINUE_LABEL = "Continue";

// Credits_Window lines (R4.1).
export const CREDITS_TITLE = "Credits";
export const CREDITS_LINES = Object.freeze([
  "What you learned",
  "print() \u00B7 variables \u00B7 slicing \u00B7 lists \u00B7 for loops \u00B7 if / else \u00B7 functions",
  "You can open Python Notes any time.",
  "Written and built by Dhiya Najwa",
  "Made with Kiro for Kiroween 2026",
  "All characters are fictional.",
  "Thank you for learning.",
]);

// Ending_B note window and screen line (R6.4, R7.2).
export const UNKNOWN_TITLE = "unknown.txt";
export const UNKNOWN_LINES = Object.freeze([
  "Good choice.",
  "Some things are better left closed.",
  "She was never really here anyway.",
]);
export const UNKNOWN_TEXT = UNKNOWN_LINES.join("\n"); // 82 characters
export const ENDING_B_NOTE = "The laptop is off. The logins aren't.";

// Timings (R9.2).
export const TYPE_INTERVAL_MS = 40;
export const CREDITS_DELAY_MS = 2000; // letter end -> Mira_Toast
export const TITLE_CARD_DELAY_MS = 3000; // Mira_Toast -> Title_Card
export const TITLE_LINE_DELAY_MS = 1500; // Title_Card -> "She does."
export const ENDING_A_CREDITS_MS =
  CREDITS_DELAY_MS + TITLE_CARD_DELAY_MS + TITLE_LINE_DELAY_MS; // 6500
export const UNKNOWN_DELAY_MS = 2000; // choice -> Unknown_Window
export const UNKNOWN_HOLD_MS = 3000; // typing end -> Ending_B_Screen
export const SIGN_IN_HOLD_MS =
  UNKNOWN_DELAY_MS + UNKNOWN_TEXT.length * TYPE_INTERVAL_MS + UNKNOWN_HOLD_MS; // 8280
export const FADE_MS = 1500; // used by the CSS animation
export const ENDING_B_TIME = "11:52 PM";
export const ENDING_B_DATE = "October 31";
export const CHOICE_TITLE = "send_evidence.exe";
export const CHOICE_MESSAGE = "Mira's evidence is ready. What do you do?";
export const CHOICE_SEND = "Send the evidence";
export const CHOICE_CLOSE = "Close the laptop";

const PHASES = Object.freeze([
  "idle", "choice", "aTyping", "aWaitCredits", "aToast", "aTitle", "aContinue",
  "bSignIn", "bScreen", "destroyed",
]);

// The first `count` characters of `message`, with `count` clamped to the message length.
export function typedPrefix(message, count) {
  if (typeof message !== "string") return "";
  if (typeof count !== "number" || Number.isNaN(count)) return "";
  const n = Math.min(message.length, Math.max(0, Math.floor(count)));
  return message.slice(0, n);
}

// The lines typed so far: typedPrefix(text, count).split("\n"), or [""] for
// a non-string text or a non-finite count, ±Infinity included (R8.3, R8.4).
export function typedLines(text, count) {
  if (typeof text !== "string") return [""];
  if (typeof count !== "number" || !Number.isFinite(count)) return [""];
  return typedPrefix(text, count).split("\n");
}

// The seven Credits_Lines as a new array; any argument is ignored (R4.2).
export function creditsLines() {
  return [...CREDITS_LINES];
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
    { type: "schedule", name: "unknown", ms: UNKNOWN_DELAY_MS },
    { type: "schedule", name: "screen", ms: SIGN_IN_HOLD_MS },
  ];
  return { state: withPhase(state, "bSignIn", { choice, reduced }), effects };
}

// Ending_A after the letter: credits -> toast -> title card -> title line (R9.5).
// Returns { state, effects } or null for a timer this phase does not expect.
function stepEndingATimer(state, name) {
  const { phase, reduced } = state;
  if (phase === "aWaitCredits" && name === "credits") {
    return {
      state: withPhase(state, "aToast"),
      effects: [
        { type: "showMiraToast", silent: reduced },
        { type: "schedule", name: "titleCard", ms: TITLE_CARD_DELAY_MS },
      ],
    };
  }
  if (phase === "aToast" && name === "titleCard") {
    return {
      state: withPhase(state, "aTitle"),
      effects: [
        { type: "showTitleCard", fade: !reduced },
        { type: "schedule", name: "titleLine", ms: TITLE_LINE_DELAY_MS },
      ],
    };
  }
  if (phase === "aTitle" && name === "titleLine") {
    return {
      state: withPhase(state, "aContinue"),
      effects: [{ type: "openCredits" }, { type: "showTitleLine" }],
    };
  }
  return null;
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
  if (type === "timer") {
    const aResult = stepEndingATimer(state, event.name);
    if (aResult) return aResult;
  }
  if (phase === "aContinue" && type === "continue") {
    return { state: withPhase(state, "idle"), effects: [{ type: "removeTitleCard" }] };
  }
  // The Unknown_Window opens while the phase stays bSignIn (same state object).
  if (phase === "bSignIn" && type === "timer" && event.name === "unknown") {
    return { state, effects: [{ type: "openUnknown", instant: state.reduced }] };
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
