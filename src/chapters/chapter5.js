// Chapter 5 puzzle definition and door_log.csv text. Pure data, no DOM, no imports.

// The entry value in the starter code. Tests compute the answer from it.
export const CHAPTER5_ENTRY = "unknown";

export const CHAPTER5_PUZZLE = {
  id: "chapter5",
  fileId: "door_log.csv",
  lesson: [
    "if runs code only when something is true.",
    "== checks if two things are equal.",
  ],
  prompt: "The door log marks one entry as unknown. Fill in the blank so the script prints ALERT.",
  starterCode:
    'entry = "unknown"\n' +
    "if entry == ___:\n" +
    '    print("ALERT")\n' +
    "else:\n" +
    '    print("ok")',
  expectedOutput: "ALERT",
  hints: [
    "Compare entry with the word in the log.",
    "Text needs quotes.",
    'if entry == "unknown":',
  ],
  successText: "Access granted. door_log.csv is open.",
  wrongText: "No alert. door_log.csv stays locked.",
  hintKey: "chapter5HintLevel",
};

// Halloween night sensor log shown in the Door_Log_Window, in order.
// Two spaces between time and event. Only sensor events, nothing graphic.
export const DOOR_LOG_LINES = Object.freeze([
  "October 31, 2025",
  "10:02 PM  front door locked",
  "10:40 PM  living room motion",
  "11:15 PM  living room lights off",
  "11:47 PM  front door unknown entry",
  "11:48 PM  hallway motion",
  "11:49 PM  bedroom window sensor opened",
  "11:50 PM  no more events",
]);
