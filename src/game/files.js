// Pure file catalog, status, and open routing. No DOM, no storage, never throws.

// chapter: the chapter whose puzzle opens the file (null: always open).
// opens: which reward window an unlocked file uses.
export const FILES = Object.freeze([
  Object.freeze({ id: "mira_diary.txt", name: "mira_diary.txt", kind: "text", puzzleId: "chapter1", phase: 2, chapter: 1, opens: "notes" }),
  Object.freeze({ id: "messages.db", name: "messages.db", kind: "db", puzzleId: "chapter2", phase: 3, chapter: 2, opens: "notes" }),
  Object.freeze({ id: "contacts.zip", name: "contacts.zip", kind: "zip", puzzleId: "chapter3", phase: 3, chapter: 3, opens: "contacts" }),
  Object.freeze({ id: "note.txt", name: "note.txt", kind: "text", puzzleId: null, phase: 1, chapter: null, opens: "notes" }),
]);

const CHAPTER_FLAGS = Object.freeze(["chapter1Complete", "chapter2Complete", "chapter3Complete"]);

// Prerequisite_Line per file (R2.1).
const PREREQUISITE_LINES = Object.freeze({
  "messages.db": "Solve mira_diary.txt first.",
  "contacts.zip": "Solve messages.db first.",
});

function findFile(fileId) {
  if (typeof fileId !== "string") return null;
  for (const file of FILES) {
    if (file.id === fileId) return file;
  }
  return null;
}

// Number of chapters completed in order: 0, 1, 2 or 3. Never throws.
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
  if (level === file.chapter - 1) return "locked";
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
