// Pure quest catalog and validation. No imports, no DOM, no storage, never throws.

export const QUEST_KINDS = Object.freeze(["quest", "learn", "complete", "reminder"]);

export const QUEST_TRIGGERS = Object.freeze([
  "desktopShown",
  "appOpened",
  "diaryOpenedAfterSolve",
  "afterNotification",
  "idle",
  "fileOpenedAfterSolve",
]);

// Reads chapter1Complete safely, even from odd inputs.
function chapter1Done(progress) {
  try {
    return !!(progress && progress.chapter1Complete === true);
  } catch {
    return false;
  }
}

// Chapters completed in order: 0 to 3. Same rule as files.js chapterLevel (R9.18).
// A flag counts only when it is exactly true and every earlier flag counts.
// A throwing read stops the count at the last good chapter (R9.19). Never throws.
const CHAPTER_FLAGS = Object.freeze(["chapter1Complete", "chapter2Complete", "chapter3Complete"]);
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

// Relevance_Conditions by name. Each takes progress and returns a boolean.
export const RELEVANCE = Object.freeze({
  chapter1Incomplete: (p) => !chapter1Done(p),
  chapter1Complete: (p) => chapter1Done(p),
  chapter2Pending: (p) => chapterLevel(p) === 1, // Chapter 1 done, Chapter 2 not
  chapter3Pending: (p) => chapterLevel(p) === 2, // Chapter 2 done, Chapter 3 not
  chapter4Pending: (p) => chapterLevel(p) >= 3, // Chapter 3 done; no Chapter 4 flag yet
});

// Freezes an object and every nested object.
function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const key of Object.keys(value)) deepFreeze(value[key]);
    Object.freeze(value);
  }
  return value;
}

// Quest catalog, in design order. Add later quests at the end.
export const QUEST_CATALOG = deepFreeze([
  {
    id: "find-diary",
    kind: "quest",
    title: "New Quest: Find Mira's diary",
    text: "Open File Explorer and solve the Python problem.",
    trigger: { type: "desktopShown" },
    action: { type: "openApp", appId: "explorer" },
    relevance: "chapter1Incomplete",
  },
  {
    id: "learn-print",
    kind: "learn",
    title: "Learn: print() shows text",
    text: "Fill in the blank to unlock the file.",
    trigger: { type: "appOpened", appId: "explorer" },
    action: { type: "openFile", fileId: "mira_diary.txt" },
    relevance: "chapter1Incomplete",
  },
  {
    id: "diary-unlocked",
    kind: "complete",
    title: "Quest complete: Mira's diary unlocked",
    text: "Read what Mira wrote.",
    trigger: { type: "diaryOpenedAfterSolve" },
    action: { type: "openFile", fileId: "mira_diary.txt" },
  },
  {
    id: "messages-db",
    kind: "quest",
    title: "New Quest: messages.db",
    text: "Read the signature backwards.",
    trigger: { type: "afterNotification", afterId: "diary-unlocked" },
    relevance: "chapter2Pending",
  },
  {
    id: "find-diary-reminder",
    kind: "reminder",
    questId: "find-diary",
    title: "Still looking for Mira's diary?",
    text: "Open File Explorer, then open mira_diary.txt.",
    trigger: { type: "idle" },
    action: { type: "openApp", appId: "explorer" },
    relevance: "chapter1Incomplete",
  },
  // Chapters 2 and 3, appended after the Phase 3 entries.
  {
    id: "messages-unlocked",
    kind: "complete",
    title: "Quest complete: messages.db",
    text: "Read the late-night messages.",
    trigger: { type: "fileOpenedAfterSolve", fileId: "messages.db" },
    action: { type: "openFile", fileId: "messages.db" },
  },
  {
    id: "contacts-zip",
    kind: "quest",
    title: "New Quest: contacts.zip",
    text: "Find the contact who never replied.",
    trigger: { type: "afterNotification", afterId: "messages-unlocked" },
    action: { type: "openFile", fileId: "contacts.zip" },
    relevance: "chapter3Pending",
  },
  {
    id: "contacts-unlocked",
    kind: "complete",
    title: "Quest complete: contacts.zip",
    text: "See who is on Mira's list.",
    trigger: { type: "fileOpenedAfterSolve", fileId: "contacts.zip" },
    action: { type: "openFile", fileId: "contacts.zip" },
  },
  {
    id: "private-folder",
    kind: "quest",
    title: "New Quest: Private/",
    text: "Coming soon...",
    trigger: { type: "afterNotification", afterId: "contacts-unlocked" },
    relevance: "chapter4Pending",
  },
]);

export const QUEST_IDS = Object.freeze(QUEST_CATALOG.map((def) => def.id));

// Returns the Quest_Definition for an id, or null.
export function getQuest(id) {
  if (typeof id !== "string") return null;
  for (const def of QUEST_CATALOG) {
    if (def.id === id) return def;
  }
  return null;
}

// --- validation helpers ---

const BANNED_FRAGMENTS = Object.freeze(["<", ">", "http://", "https://", "www."]);

// True for {} or Object.create(null) style objects. Never throws.
function isPlainObject(value) {
  try {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
  } catch {
    return false;
  }
}

// Reads obj[key]. A throwing getter adds a problem and yields { ok: false }.
function readField(obj, key, label, problems) {
  try {
    return { ok: true, value: obj[key] };
  } catch {
    problems.push(`${label} could not be read`);
    return { ok: false, value: undefined };
  }
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.length > 0;
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

// Checks a required non-empty string field.
function checkRequiredString(obj, key, problems) {
  const field = readField(obj, key, key, problems);
  if (field.ok && !isNonEmptyString(field.value)) {
    problems.push(`${key} must be a non-empty string`);
  }
  return field;
}

// Checks that title or text is plain text: no HTML and no links.
function checkPlainText(field, key, problems) {
  if (!field.ok || typeof field.value !== "string") return;
  const lower = field.value.toLowerCase();
  for (const bad of BANNED_FRAGMENTS) {
    if (lower.includes(bad)) problems.push(`${key} must not contain "${bad}"`);
  }
}

function checkKind(obj, problems) {
  const field = readField(obj, "kind", "kind", problems);
  if (field.ok && !QUEST_KINDS.includes(field.value)) {
    problems.push(`kind must be one of ${QUEST_KINDS.join(", ")}`);
  }
  return field;
}

// Checks trigger shape: known type, plus appId, afterId, or fileId where needed.
function checkTrigger(obj, problems) {
  const field = readField(obj, "trigger", "trigger", problems);
  if (!field.ok) return;
  const trigger = field.value;
  if (!isPlainObject(trigger)) {
    problems.push("trigger must be an object");
    return;
  }
  const type = readField(trigger, "type", "trigger.type", problems);
  if (!type.ok) return;
  if (!QUEST_TRIGGERS.includes(type.value)) {
    problems.push(`trigger.type must be one of ${QUEST_TRIGGERS.join(", ")}`);
    return;
  }
  if (type.value === "appOpened") checkTargetString(trigger, "appId", "trigger.appId", problems);
  if (type.value === "afterNotification") checkTargetString(trigger, "afterId", "trigger.afterId", problems);
  if (type.value === "fileOpenedAfterSolve") checkTargetString(trigger, "fileId", "trigger.fileId", problems);
}

// Checks a string field inside a trigger or action.
function checkTargetString(obj, key, label, problems) {
  const field = readField(obj, key, label, problems);
  if (field.ok && typeof field.value !== "string") {
    problems.push(`${label} must be a string`);
  }
}

// Checks action shape: absent, openApp with appId, or openFile with fileId.
function checkAction(obj, problems) {
  const field = readField(obj, "action", "action", problems);
  if (!field.ok || field.value === undefined) return;
  const action = field.value;
  if (!isPlainObject(action)) {
    problems.push("action must be an object when present");
    return;
  }
  const type = readField(action, "type", "action.type", problems);
  if (!type.ok) return;
  if (type.value === "openApp") checkTargetString(action, "appId", "action.appId", problems);
  else if (type.value === "openFile") checkTargetString(action, "fileId", "action.fileId", problems);
  else problems.push("action.type must be openApp or openFile");
}

// Checks relevance: absent or a known Relevance_Condition name.
function checkRelevance(obj, problems) {
  const field = readField(obj, "relevance", "relevance", problems);
  if (!field.ok || field.value === undefined) return;
  if (typeof field.value !== "string" || !hasOwn(RELEVANCE, field.value)) {
    problems.push(`relevance must be one of ${Object.keys(RELEVANCE).join(", ")}`);
  }
}

// Checks questId: a string on reminders, absent on every other kind.
function checkQuestId(obj, kindField, problems) {
  const field = readField(obj, "questId", "questId", problems);
  if (!field.ok || !kindField.ok) return;
  if (kindField.value === "reminder") {
    if (typeof field.value !== "string") problems.push("questId must be a string on reminders");
  } else if (field.value !== undefined) {
    problems.push("questId is only allowed on reminders");
  }
}

// Returns one message per problem, [] when valid. Never throws.
export function validateQuestDefinition(value) {
  if (!isPlainObject(value)) return ["quest definition must be a plain object"];
  const problems = [];
  try {
    checkRequiredString(value, "id", problems);
    const title = checkRequiredString(value, "title", problems);
    const text = checkRequiredString(value, "text", problems);
    checkPlainText(title, "title", problems);
    checkPlainText(text, "text", problems);
    const kind = checkKind(value, problems);
    checkTrigger(value, problems);
    checkAction(value, problems);
    checkRelevance(value, problems);
    checkQuestId(value, kind, problems);
  } catch {
    // Safety net for exotic inputs such as revoked proxies.
    problems.push("quest definition could not be checked");
  }
  return problems;
}
