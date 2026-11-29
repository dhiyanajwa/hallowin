// Pure file catalog, status, and open routing. No DOM, no storage, never throws.

// chapter: the chapter whose puzzle opens the file (null: always open).
// opens: which reward window an unlocked file uses.
export const FILES = Object.freeze([
  Object.freeze({ id: "mira_diary.txt", name: "mira_diary.txt", kind: "text", puzzleId: "chapter1", phase: 2, chapter: 1, opens: "notes" }),
  Object.freeze({ id: "messages.db", name: "messages.db", kind: "db", puzzleId: "chapter2", phase: 3, chapter: 2, opens: "notes" }),
  Object.freeze({ id: "contacts.zip", name: "contacts.zip", kind: "zip", puzzleId: "chapter3", phase: 3, chapter: 3, opens: "contacts" }),
  Object.freeze({ id: "note.txt", name: "note.txt", kind: "text", puzzleId: null, phase: 1, chapter: null, opens: "notes" }),
]);

// Late_Files for Chapters 4 to 6. Kept apart so FILES and listFiles stay as they are.
// send_evidence.exe has no puzzle: it is never locked and opens the ending.
export const LATE_FILES = Object.freeze([
  Object.freeze({ id: "Private/", name: "Private/", kind: "folder", puzzleId: "chapter4", phase: 4, chapter: 4, opens: "notes" }),
  Object.freeze({ id: "door_log.csv", name: "door_log.csv", kind: "csv", puzzleId: "chapter5", phase: 4, chapter: 5, opens: "notes" }),
  Object.freeze({ id: "trace.exe", name: "trace.exe", kind: "exe", puzzleId: "chapter6", phase: 4, chapter: 6, opens: "notes" }),
  Object.freeze({ id: "send_evidence.exe", name: "send_evidence.exe", kind: "exe", puzzleId: null, phase: 4, chapter: 6, opens: "ending" }),
]);

const CHAPTER_FLAGS = Object.freeze([
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
]);

// Prerequisite_Line per file (R2.1).
const PREREQUISITE_LINES = Object.freeze({
  "messages.db": "Solve mira_diary.txt first.",
  "contacts.zip": "Solve messages.db first.",
  "Private/": "Solve contacts.zip first.",
  "door_log.csv": "Solve Private/ first.",
  "trace.exe": "Solve door_log.csv first.",
  "send_evidence.exe": "Solve trace.exe first.",
});

// Looks in FILES first, then LATE_FILES.
function findFile(fileId) {
  if (typeof fileId !== "string") return null;
  for (const file of FILES) {
    if (file.id === fileId) return file;
  }
  for (const file of LATE_FILES) {
    if (file.id === fileId) return file;
  }
  return null;
}

// Number of chapters completed in order: 0 to 6. Never throws.
// A flag counts only when it is exactly true and every earlier flag counts (R1.8, R1.9).
export function chapterLevel(progress) {
  if (progress === null || typeof progress !== "object") return 0;
  let level = 0;
  try {
    for (const key of CHAPTER_FLAGS) {
      if (progress[key] !== true) break;
      level += 1;
    }
  } catch {
    // A throwing getter stops the count at the last good chapter. A Proxy whose
    // get trap always throws gives 0, so nothing is unlocked by accident.
  }
  return level;
}

// 'unlocked' | 'locked' | 'unavailable' (R1.3). Never throws.
export function getFileStatus(fileId, progress) {
  const file = findFile(fileId);
  if (!file) return "unavailable";
  if (file.chapter === null) return "unlocked";
  const level = chapterLevel(progress);
  if (level >= file.chapter) return "unlocked";
  // A file without a puzzle is never locked (R1.6).
  if (level === file.chapter - 1 && typeof file.puzzleId === "string") return "locked";
  return "unavailable";
}

// Route for opening a file (R1.4 to R1.7). Never throws.
export function routeOpen(fileId, progress) {
  const file = findFile(fileId);
  const id = file ? file.id : fileId;
  const status = getFileStatus(fileId, progress);
  if (status === "unlocked" && file) {
    return { kind: file.opens, fileId: id };
  }
  if (status === "locked" && file && file.puzzleId) {
    return { kind: "puzzle", puzzleId: file.puzzleId, fileId: id };
  }
  return { kind: "unavailable", fileId: id };
}

// Prerequisite_Line for a file id, or null for every other value (R2.1).
export function prerequisiteLine(fileId) {
  if (typeof fileId !== "string") return null;
  return Object.prototype.hasOwnProperty.call(PREREQUISITE_LINES, fileId) ? PREREQUISITE_LINES[fileId] : null;
}

export function listFiles(progress) {
  return FILES.map((file) => ({ ...file, status: getFileStatus(file.id, progress) }));
}

// All eight Story_Files with their status, for the File_Explorer (R1.3).
export function listStoryFiles(progress) {
  return [...FILES, ...LATE_FILES].map((file) => ({ ...file, status: getFileStatus(file.id, progress) }));
}

// Thoughts_File: always unlocked, no puzzle, no chapter, opened by the Desktop
// itself (never through routeOpen). Kept apart so every existing list is unchanged.
export const THOUGHTS_FILE = Object.freeze({
  id: "thoughts.txt", name: "thoughts.txt", kind: "text", puzzleId: null, phase: 5, chapter: null, opens: "thoughts",
});

// Inserts thoughts.txt, always unlocked, directly after note.txt.
function withThoughtsFile(storyFiles) {
  const out = [];
  for (const file of storyFiles) {
    out.push(file);
    if (file.id === "note.txt") out.push({ ...THOUGHTS_FILE, status: "unlocked" });
  }
  return out;
}

// Explorer_Files: the eight Story_Files plus thoughts.txt, nine in total (R6.3). Never throws.
export function listExplorerFiles(progress) {
  try {
    return withThoughtsFile(listStoryFiles(progress));
  } catch {
    return withThoughtsFile(listStoryFiles(null)); // level 0
  }
}
