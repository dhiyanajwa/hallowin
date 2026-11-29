// Chapter 6 puzzle definition and trace.exe lines. Pure data, no DOM, no imports.

// The login source passed to the function in the starter code.
export const CHAPTER6_SOURCE = "mira-laptop";

export const CHAPTER6_PUZZLE = {
  id: "chapter6",
  fileId: "trace.exe",
  lesson: [
    "A function is a named block of code.",
    "return sends a result back.",
  ],
  prompt:
    "trace.exe needs a function that names the login source. Fill in the blank so the script prints where the login came from.",
  starterCode:
    "def find_source(ip):\n" +
    '    return "login from " + ___\n' +
    'print(find_source("mira-laptop"))',
  expectedOutput: "login from mira-laptop",
  hints: [
    "The function gets the source as ip.",
    "Use the parameter name.",
    'return "login from " + ip',
  ],
  successText: "Access granted. trace.exe is open.",
  wrongText: "That is not the login source. trace.exe stays locked.",
  hintKey: "chapter6HintLevel",
};

export const TRACE_HEADING = "Remote login history";
export const TRACE_FINAL_LINE = "She is still logging in.";

// Logins after Halloween 2025, in order. Shown only when dated before Today.
export const TRACE_FIXED_LOGINS = Object.freeze([
  Object.freeze({ date: "2025-11-01", time: "02:14" }),
  Object.freeze({ date: "2025-11-04", time: "03:02" }),
  Object.freeze({ date: "2025-11-12", time: "01:37" }),
]);

// Used when the injected clock is not a valid Date or its year is outside 1000..9999.
export const TRACE_FALLBACK = Object.freeze({ year: 2026, hours: 23, minutes: 52 });

// "YYYY-MM-DD HH:MM  login from mira-laptop" (two spaces before "login").
export function traceLoginLine(date, time) {
  return `${date} ${time}  login from ${CHAPTER6_SOURCE}`;
}

// Two-digit padding for hours and minutes.
function pad2(n) {
  return String(n).padStart(2, "0");
}

// Local year, hours, and minutes of the clock, or TRACE_FALLBACK.
function readClock(clock) {
  try {
    if (!(clock instanceof Date) || Number.isNaN(clock.getTime())) return TRACE_FALLBACK;
    const year = clock.getFullYear();
    const hours = clock.getHours();
    const minutes = clock.getMinutes();
    if (!Number.isInteger(year) || year < 1000 || year > 9999) return TRACE_FALLBACK;
    if (!Number.isInteger(hours) || hours < 0 || hours > 23) return TRACE_FALLBACK;
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 59) return TRACE_FALLBACK;
    return { year, hours, minutes };
  } catch {
    return TRACE_FALLBACK;
  }
}

// Lines for the Trace_Window. Pure, never throws.
export function buildTraceLines(clock) {
  const { year, hours, minutes } = readClock(clock);
  // Today is always October 31 of the clock's year, like the Taskbar clock.
  const today = `${year}-10-31`;
  const time = `${pad2(hours)}:${pad2(minutes)}`;
  // Four-digit ISO dates compare in date order as strings.
  const kept = TRACE_FIXED_LOGINS.filter((login) => login.date < today);
  return [
    TRACE_HEADING,
    ...kept.map((login) => traceLoginLine(login.date, login.time)),
    traceLoginLine(today, time),
    TRACE_FINAL_LINE,
  ];
}
