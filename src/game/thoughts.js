// Pure Thought_Catalog, validation, and catch-up rule.
// No imports, no DOM, no storage, no timers, never throws.

export const THOUGHT_TRIGGERS = Object.freeze([
  "desktopShown", "diaryOpenedAfterSolve", "fileOpenedAfterSolve",
  "cameBack", "ghostCursorOpened",
]);

// Fourth_Wall Thoughts that only show from their live trigger, never catch up.
const NO_CATCH_UP_IDS = Object.freeze(["t-cameback", "t-ghostcursor"]);

// The Thought whose bubble never shows after an ending is chosen (R2.14).
export const ENDING_THOUGHT_ID = "t-choice";

// Text of the Thoughts_Window while nothing has been shown (R6.8).
export const THOUGHTS_EMPTY_TEXT = "Nothing yet.";

// Freezes an object and every nested object. Local copy of the quests.js helper.
function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const key of Object.keys(value)) deepFreeze(value[key]);
    Object.freeze(value);
  }
  return value;
}

// Twelve story Thoughts in order (R1.1), then the two Fourth_Wall Thoughts.
// `level` is the Earliest_Level.
export const THOUGHT_CATALOG = deepFreeze([
  { id: "t-desktop", trigger: { type: "desktopShown" }, level: 0, text: "Someone's laptop, still logged in. Nobody's touched it in a year... except someone has." },
  { id: "t-diary", trigger: { type: "diaryOpenedAfterSolve" }, level: 1, text: 'She knew someone was watching her. And she hid something "inside the computer." For whoever found it. For me?' },
  { id: "t-teamlink", after: "t-diary", level: 1, text: "/vellum-labs/team... that's part of a web address. The page might be on this same site." },
  { id: "t-messages", trigger: { type: "fileOpenedAfterSolve", fileId: "messages.db" }, level: 2, text: "nivroc_n backwards is n_corvin. The same name that just messaged me. That's not a coincidence." },
  { id: "t-underneath", after: "t-messages", level: 2, text: "Developers never trust what's on the screen. They look underneath." },
  { id: "t-contacts", trigger: { type: "fileOpenedAfterSolve", fileId: "contacts.zip" }, level: 3, text: "Daniel Corvin never replied. And her own card is blank, like someone erased her." },
  { id: "t-checkaddress", after: "t-contacts", level: 3, text: "A blank card, just like she said about the team page. I should check that address from her diary." },
  { id: "t-private", trigger: { type: "fileOpenedAfterSolve", fileId: "Private/" }, level: 4, text: "She made this in June. The pitch was in September. It was hers first. He took it." },
  { id: "t-lookdeeper", after: "t-private", level: 4, text: "Where would a developer hide something? Not in a file... in the page itself." },
  { id: "t-doorlog", trigger: { type: "fileOpenedAfterSolve", fileId: "door_log.csv" }, level: 5, text: "Someone came in at 11:47. Her window opened at 11:49. She didn't wait for them. She got out." },
  { id: "t-trace", trigger: { type: "fileOpenedAfterSolve", fileId: "trace.exe" }, level: 6, text: "Every login comes from her laptop. The last one is today. She's still out there." },
  { id: "t-choice", after: "t-trace", level: 6, text: "I could send all of this. Or close the laptop and pretend I never saw any of it." },
  { id: "t-cameback", trigger: { type: "cameBack" }, level: 0, text: "You came back. I knew you would." },
  { id: "t-ghostcursor", trigger: { type: "ghostCursorOpened" }, level: 4, text: "I didn't click that." },
]);

// Thought ids in catalog order, for the Progress_Store (R1.5).
export const THOUGHT_IDS = Object.freeze(THOUGHT_CATALOG.map((t) => t.id));

// The catalog Thought with this id, or null. Inherited names never match.
export function getThought(id) {
  if (typeof id !== "string") return null;
  return THOUGHT_CATALOG.find((t) => t.id === id) || null;
}

// The Follower_Thought whose `after` is this id, or null.
export function followerOf(id) {
  if (typeof id !== "string") return null;
  return THOUGHT_CATALOG.find((t) => t.after === id) || null;
}

// True for a non-empty string.
function isNonEmptyString(value) {
  return typeof value === "string" && value.length > 0;
}

// Reads every field the validator needs. Throws when a getter throws.
function readThoughtFields(value) {
  const fields = {
    id: value.id,
    trigger: value.trigger,
    after: value.after,
    level: value.level,
    text: value.text,
    triggerType: undefined,
    triggerFileId: undefined,
  };
  if (fields.trigger !== null && typeof fields.trigger === "object") {
    fields.triggerType = fields.trigger.type;
    fields.triggerFileId = fields.trigger.fileId;
  }
  return fields;
}

// Checks the trigger object: a known type, and a fileId for file triggers.
function checkTrigger(fields, problems) {
  const isObject = fields.trigger !== null && typeof fields.trigger === "object";
  if (!isObject || !THOUGHT_TRIGGERS.includes(fields.triggerType)) {
    problems.push("unknown trigger type");
    return;
  }
  if (fields.triggerType === "fileOpenedAfterSolve" && !isNonEmptyString(fields.triggerFileId)) {
    problems.push("fileOpenedAfterSolve needs a fileId");
  }
}

// Returns one message per problem, [] when valid. Never throws (R1.7).
export function validateThought(value) {
  if (value === null || typeof value !== "object") return ["thought must be an object"];
  let fields;
  try {
    fields = readThoughtFields(value);
  } catch {
    return ["thought could not be read"];
  }
  const problems = [];
  try {
    if (!isNonEmptyString(fields.id)) problems.push("id must be a non-empty string");
    const hasTrigger = fields.trigger !== undefined;
    const hasAfter = fields.after !== undefined;
    if (hasTrigger === hasAfter) problems.push("needs exactly one of trigger or after");
    if (hasTrigger) checkTrigger(fields, problems);
    if (hasAfter && !isNonEmptyString(fields.after)) problems.push("after must be a non-empty string");
    if (!Number.isInteger(fields.level) || fields.level < 0 || fields.level > 6) {
      problems.push("level must be an integer from 0 to 6");
    }
    if (!isNonEmptyString(fields.text)) problems.push("text must be a non-empty string");
  } catch {
    // Safety net for exotic values read above.
    problems.push("thought could not be read");
  }
  return problems;
}

// Chapters completed in order: 0 to 6. Private copy of the files.js chain rule.
// A flag counts only when it is exactly true and every earlier flag counts.
// A throwing read stops the count at the last good chapter. Never throws.
const CHAPTER_FLAGS = Object.freeze([
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
]);
function chapterLevel(progress) {
  if (progress === null || typeof progress !== "object") return 0;
  let level = 0;
  try {
    for (const key of CHAPTER_FLAGS) {
      if (progress[key] !== true) break;
      level += 1;
    }
  } catch {
    // keep the level reached so far
  }
  return level;
}

// True only when tutorialComplete reads as exactly true. A throw counts as false.
function tutorialDone(progress) {
  if (progress === null || typeof progress !== "object") return false;
  try {
    return progress.tutorialComplete === true;
  } catch {
    return false;
  }
}

// Catch_Up_Condition of one Thought (R8.1, R8.3, R8.4). Never throws.
export function catchUpHolds(id, progress) {
  try {
    const thought = getThought(id);
    if (!thought) return false;
    if (NO_CATCH_UP_IDS.includes(thought.id)) return false;
    const level = chapterLevel(progress);
    if (thought.id === "t-desktop") return tutorialDone(progress) || level >= 1;
    return level >= thought.level;
  } catch {
    return false;
  }
}

// Ids whose Catch_Up_Condition holds, in catalog order (R8.9). Never throws.
export function catchUpIds(progress) {
  try {
    return THOUGHT_IDS.filter((id) => catchUpHolds(id, progress));
  } catch {
    return [];
  }
}
