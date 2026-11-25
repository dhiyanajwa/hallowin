// Pure file catalog, status, and open routing. No DOM, no storage, never throws.

export const FILES = Object.freeze([
  Object.freeze({ id: "mira_diary.txt", name: "mira_diary.txt", kind: "text", puzzleId: "chapter1", phase: 2 }),
  Object.freeze({ id: "messages.db", name: "messages.db", kind: "db", puzzleId: null, phase: 3 }),
  Object.freeze({ id: "contacts.zip", name: "contacts.zip", kind: "zip", puzzleId: null, phase: 3 }),
  Object.freeze({ id: "note.txt", name: "note.txt", kind: "text", puzzleId: null, phase: 1 }),
]);

function findFile(fileId) {
  if (typeof fileId !== "string") return null;
  for (const file of FILES) {
    if (file.id === fileId) return file;
  }
  return null;
}

function chapter1Done(progress) {
  if (progress === null || typeof progress !== "object") return false;
  try {
    return progress.chapter1Complete === true;
  } catch {
    return false;
  }
}

export function getFileStatus(fileId, progress) {
  const file = findFile(fileId);
  if (!file) return "unavailable";
  if (file.id === "note.txt") return "unlocked";
  if (file.id === "mira_diary.txt") {
    return chapter1Done(progress) ? "unlocked" : "locked";
  }
  return "unavailable";
}

export function routeOpen(fileId, progress) {
  const file = findFile(fileId);
  const id = file ? file.id : fileId;
  const status = getFileStatus(fileId, progress);
  if (status === "unlocked" && file && file.kind === "text") {
    return { kind: "notes", fileId: id };
  }
  if (status === "locked" && file && file.puzzleId) {
    return { kind: "puzzle", puzzleId: file.puzzleId, fileId: id };
  }
  return { kind: "unavailable", fileId: id };
}

export function listFiles(progress) {
  return FILES.map((file) => ({ ...file, status: getFileStatus(file.id, progress) }));
}
