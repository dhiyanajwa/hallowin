// Feature: hallowin-inner-thoughts, wiring and integration rules
// (design.md "Architecture" dependency rules and "main.js wiring").
// Static checks on the source text of src/main.js, the Thought_Bubble, and the
// Thought_Engine, the import graph of the new modules, and a check that the
// feature adds no asset file and no new app, Desktop icon, or Start_Menu entry.
// **Validates: Requirements 3.15, 3.18, 12.1, 12.2, 12.3, 12.4, 13.7, 15.2**
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mountDesktop, DESKTOP_ICONS } from "../src/os/desktop.js";
import { PINNED_APPS, recommendedFiles } from "../src/os/startMenu.js";
import { defaultProgress } from "../src/game/progress.js";
import { THOUGHT_IDS } from "../src/game/thoughts.js";
import { applyCalmMode } from "../src/os/controls.js";
import { makeDoc } from "./fakeDom.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

const MAIN = "src/main.js";
const BUBBLE = "src/os/thoughtBubble.js";
const ENGINE = "src/game/thoughtEngine.js";
const THOUGHTS = "src/game/thoughts.js";
const FILES = "src/game/files.js";
const PROGRESS = "src/game/progress.js";
const QUESTS = "src/game/quests.js";
const LIVE_REGION = "src/game/liveRegion.js";
const SCARES = "src/game/scares.js";

const read = (file) => readFileSync(path.join(ROOT, file), "utf8");

// --- Import parser (copy of tests/imports.test.js) ---

// Words after which a "/" starts a regex literal, not a division.
const REGEX_AFTER_WORDS = new Set([
  "return", "typeof", "case", "do", "else", "in", "of", "new", "delete",
  "void", "throw", "instanceof", "yield", "await",
]);
const REGEX_AFTER_CHARS = "(,=:[!&|?{};+-*%<>~^";

// Blanks comments and the contents of strings, templates and regex literals.
// Quotes and newlines stay, and the result has the same length as `src`, so
// match positions in the masked text point at the same places in `src`.
function maskSource(src) {
  const out = [];
  const n = src.length;
  let i = 0;
  let prevChar = "";
  let prevWord = "";
  const blank = (ch) => (ch === "\n" ? "\n" : " ");
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === "/" && d === "/") {
      while (i < n && src[i] !== "\n") { out.push(" "); i++; }
      continue;
    }
    if (c === "/" && d === "*") {
      const end = src.indexOf("*/", i + 2);
      const stop = end === -1 ? n : end + 2;
      for (; i < stop; i++) out.push(blank(src[i]));
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      out.push(c); i++;
      while (i < n && src[i] !== c) {
        if (src[i] === "\\" && i + 1 < n) { out.push(" ", blank(src[i + 1])); i += 2; continue; }
        out.push(blank(src[i])); i++;
      }
      if (i < n) { out.push(c); i++; }
      prevChar = c; prevWord = "";
      continue;
    }
    if (c === "/" && (prevChar === "" || REGEX_AFTER_CHARS.includes(prevChar) || REGEX_AFTER_WORDS.has(prevWord))) {
      out.push(" "); i++;
      let inClass = false;
      while (i < n && src[i] !== "\n") {
        const ch = src[i];
        if (ch === "\\" && i + 1 < n) { out.push(" ", " "); i += 2; continue; }
        if (ch === "[") inClass = true;
        else if (ch === "]") inClass = false;
        else if (ch === "/" && !inClass) break;
        out.push(" "); i++;
      }
      if (i < n && src[i] === "/") { out.push(" "); i++; }
      prevChar = ")"; prevWord = ""; // a regex is a value, so a following "/" divides
      continue;
    }
    out.push(c);
    if (/[\w$]/.test(c)) {
      prevWord = /[\w$]/.test(prevChar) ? prevWord + c : c;
      prevChar = c;
    } else if (!/\s/.test(c)) {
      prevChar = c; prevWord = "";
    }
    i++;
  }
  return out.join("");
}

// Reads the string literal whose opening quote is at `q` (positions from the masked text).
function readLiteral(src, masked, q) {
  const close = masked.indexOf(masked[q], q + 1);
  if (close === -1) return null;
  return { value: src.slice(q + 1, close), end: close + 1 };
}

// Lists every import in `src`: static imports, side-effect imports,
// `export ... from` re-exports and dynamic import(). Each entry is
// { kind, specifier } where specifier is null for a non-literal import().
function findImports(src) {
  const masked = maskSource(src);
  const found = [];

  // import x from '...', import { a,\n b } from '...', export * from '...', export { a } from '...'
  const staticRe = /(?<![\w$.])(import|export)(?![\w$])[^;=()'"`]*?(?<![\w$])from\s*(['"])/g;
  for (const m of masked.matchAll(staticRe)) {
    const lit = readLiteral(src, masked, m.index + m[0].length - 1);
    if (lit) found.push({ kind: m[1], specifier: lit.value });
  }

  // import '...'
  const sideEffectRe = /(?<![\w$.])import\s*(['"])/g;
  for (const m of masked.matchAll(sideEffectRe)) {
    const lit = readLiteral(src, masked, m.index + m[0].length - 1);
    if (lit) found.push({ kind: "import", specifier: lit.value });
  }

  // import('...') or import(expression)
  const dynamicRe = /(?<![\w$.])import\s*\(/g;
  for (const m of masked.matchAll(dynamicRe)) {
    let p = m.index + m[0].length;
    while (p < masked.length && /\s/.test(masked[p])) p++;
    const close = masked.indexOf(")", p);
    const expr = src.slice(p, close === -1 ? undefined : close).trim();
    let specifier = null;
    if (`'"\``.includes(masked[p])) {
      const lit = readLiteral(src, masked, p);
      let after = lit ? lit.end : p;
      while (after < masked.length && /\s/.test(masked[after])) after++;
      const plain = lit && !(masked[p] === "`" && lit.value.includes("${"));
      if (plain && masked[after] === ")") specifier = lit.value;
    }
    found.push({ kind: "dynamic", specifier, expr });
  }
  return found;
}

// Resolves a relative specifier to a repo-relative posix path. Bare and URL specifiers stay as they are.
function resolveSpecifier(fromFile, specifier) {
  if (specifier === null) return null;
  if (!specifier.startsWith(".") && !specifier.startsWith("/")) return specifier;
  return path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), specifier));
}

function importsOf(file) {
  return findImports(read(file)).map((entry) => ({ ...entry, resolved: resolveSpecifier(file, entry.specifier) }));
}

function resolvedSet(file) {
  return [...new Set(importsOf(file).map((e) => e.resolved))].sort();
}

// Every file under `dir` with one of the given extensions (all files when null), as repo-relative posix paths.
function listFilesUnder(dir, ext = null) {
  const files = [];
  for (const entry of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) files.push(...listFilesUnder(rel, ext));
    else if (entry.isFile() && (ext === null || entry.name.endsWith(ext))) files.push(rel);
  }
  return files.sort();
}

// --- Helpers for the static checks on src/main.js ---

// Returns the source text from the bracket at `open` to its matching bracket,
// matched on the masked text so brackets inside strings and comments are skipped.
function balancedFrom(src, masked, open) {
  const pairs = { "(": ")", "{": "}", "[": "]" };
  const stack = [];
  for (let i = open; i < masked.length; i++) {
    const c = masked[i];
    if (pairs[c]) stack.push(pairs[c]);
    else if (c === ")" || c === "}" || c === "]") {
      assert.equal(c, stack.pop(), `unbalanced bracket at ${i}`);
      if (stack.length === 0) return src.slice(open, i + 1);
    }
  }
  assert.fail(`no matching bracket for position ${open}`);
}

// Source text of the block or argument list that starts at the first `open` bracket after `marker`.
function blockAfter(src, marker, open = "{") {
  const masked = maskSource(src);
  const at = masked.indexOf(marker);
  assert.ok(at >= 0, `missing ${JSON.stringify(marker)}`);
  const start = masked.indexOf(open, at); // the marker may end with the bracket itself
  assert.ok(start >= 0, `no ${open} after ${JSON.stringify(marker)}`);
  return balancedFrom(src, masked, start);
}

// Source text of the value of a property `name:` in an object literal (up to the next top-level comma).
function propertyValue(objectSrc, name) {
  const masked = maskSource(objectSrc);
  const m = new RegExp(`(?<![\\w$.])${name}\\s*:`).exec(masked);
  assert.ok(m, `missing property ${name}`);
  let depth = 0;
  for (let i = m.index + m[0].length; i < masked.length; i++) {
    const c = masked[i];
    if (c === "(" || c === "{" || c === "[") depth++;
    else if (c === ")" || c === "}" || c === "]") {
      if (depth === 0) return objectSrc.slice(m.index + m[0].length, i).trim();
      depth--;
    } else if (c === "," && depth === 0) {
      return objectSrc.slice(m.index + m[0].length, i).trim();
    }
  }
  return objectSrc.slice(m.index + m[0].length).trim();
}

// Argument text of every `fn(...)` call in `src` (word-bounded, outside comments).
function callArgs(src, fn) {
  const masked = maskSource(src);
  const out = [];
  for (const m of masked.matchAll(new RegExp(`(?<![\\w$.])${fn}\\s*\\(`, "g"))) {
    const open = m.index + m[0].length - 1;
    out.push(balancedFrom(src, masked, open).slice(1, -1).trim());
  }
  return out;
}

const MAIN_SRC = read(MAIN);
const DESKTOP_OPTIONS = blockAfter(MAIN_SRC, "mountRealDesktop(parent,");
const BUBBLE_OPTIONS = blockAfter(MAIN_SRC, "installThoughtBubble(", "(");

const FORWARDED = [
  "onDesktopShown",
  "onDiaryOpenedAfterSolve",
  "onFileOpenedAfterSolve",
  "onDialogOpen",
  "onDialogClose",
  "onEndingChosen",
];

// --- src/main.js wiring (R12.1 to R12.4) ---

test("src/main.js installs the Thought_Bubble with isTyping, visibility, getProgress, and onShownChange", () => {
  assert.ok(findImports(MAIN_SRC).some((e) => e.specifier === "./os/thoughtBubble.js"));
  assert.match(propertyValue(BUBBLE_OPTIONS, "isTyping"), /^\(\)\s*=>\s*gate\.isTyping\(\)$/);
  assert.equal(propertyValue(BUBBLE_OPTIONS, "visibility"), "visibilitySource");
  assert.match(propertyValue(BUBBLE_OPTIONS, "getProgress"), /desktop\.getProgress\(\)/);
  assert.match(propertyValue(BUBBLE_OPTIONS, "onShownChange"), /desktop\.setShownThoughtIds\(/);
});

test("each of the six forwarded Desktop callbacks calls notify( and think( with the same event", () => {
  for (const name of FORWARDED) {
    const body = propertyValue(DESKTOP_OPTIONS, name);
    const notified = callArgs(body, "notify");
    const thought = callArgs(body, "think");
    assert.equal(notified.length, 1, `${name} calls notify( once`);
    assert.equal(thought.length, 1, `${name} calls think( once`);
    assert.equal(thought[0], notified[0], `${name} sends the same event to both`);
  }
  // onEndingChosen still cancels the Atmosphere before telling the listeners.
  const ending = propertyValue(DESKTOP_OPTIONS, "onEndingChosen");
  assert.ok(ending.indexOf("atmosphere.cancel()") < ending.indexOf("notify("));
  // The two quest-only callbacks stay quest-only.
  for (const name of ["onAppOpened", "onCountdownEnded"]) {
    const body = propertyValue(DESKTOP_OPTIONS, name);
    assert.equal(callArgs(body, "notify").length, 1, `${name} calls notify(`);
    assert.equal(callArgs(body, "think").length, 0, `${name} does not call think(`);
  }
});

test("the Visibility_Source reads document.visibilityState and listens for visibilitychange", () => {
  const source = blockAfter(MAIN_SRC, "const visibilitySource =", "(");
  assert.match(MAIN_SRC, /const visibilitySource = Object\.freeze\(/);
  assert.match(propertyValue(source, "isPageHidden"), /document\.visibilityState === ['"]hidden['"]/);
  const subscribe = blockAfter(source, "subscribe(fn)");
  assert.match(subscribe, /document\.visibilityState/);
  assert.match(subscribe, /document\.addEventListener\(\s*['"]visibilitychange['"]/);
  assert.match(subscribe, /document\.removeEventListener\(\s*['"]visibilitychange['"]/);
});

test("the Desktop destroy wrapper calls thoughts.destroy() before destroyDesktop()", () => {
  const wrapper = blockAfter(MAIN_SRC, "desktop.destroy = () =>");
  const order = ["thoughts.destroy()", "quests.destroy()", "atmosphere.destroy()", "destroyDesktop()"]
    .map((call) => wrapper.indexOf(call));
  for (const at of order) assert.ok(at >= 0);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

// --- Thought_Bubble and Thought_Engine never read the page or the scare API (R3.15, R3.18) ---

test("thoughtBubble.js and thoughtEngine.js contain neither visibilityState nor visibilitychange", () => {
  for (const file of [BUBBLE, ENGINE]) {
    const src = read(file);
    assert.ok(!src.includes("visibilityState"), `${file} mentions visibilityState`);
    assert.ok(!src.includes("visibilitychange"), `${file} mentions visibilitychange`);
  }
});

test("thoughtBubble.js names no Scare_Gate method other than isTyping and does not import scares.js", () => {
  const src = read(BUBBLE);
  for (const name of ["canFire", "fireScare", "registerScare", "noteKeystroke"]) {
    assert.ok(!src.includes(name), `thoughtBubble.js mentions ${name}`);
  }
  assert.ok(!resolvedSet(BUBBLE).includes(SCARES));
});

// --- Import rules of design.md "Architecture" ---

test("thoughts.js and files.js import nothing", () => {
  assert.deepEqual(importsOf(THOUGHTS), []);
  assert.deepEqual(importsOf(FILES), []);
});

test("thoughtEngine.js imports only ./thoughts.js", () => {
  assert.deepEqual(resolvedSet(ENGINE), [THOUGHTS]);
});

test("progress.js imports only ./quests.js and ./thoughts.js, with no cycle", () => {
  assert.deepEqual(resolvedSet(PROGRESS), [QUESTS, THOUGHTS].sort());
  assert.ok(!resolvedSet(THOUGHTS).includes(PROGRESS));
});

test("thoughtBubble.js imports only the engine, the catalog, progress.js, and liveRegion.js", () => {
  assert.deepEqual(resolvedSet(BUBBLE), [ENGINE, THOUGHTS, PROGRESS, LIVE_REGION].sort());
});

test("only src/main.js imports src/os/thoughtBubble.js", () => {
  const importers = [];
  for (const file of listFilesUnder("src", ".js")) {
    for (const entry of importsOf(file)) {
      // A non-literal import() cannot be resolved; it must not name the bubble.
      const hit = entry.resolved === BUBBLE || (entry.resolved === null && /thoughtBubble/.test(entry.expr));
      if (hit) { importers.push(file); break; }
    }
  }
  assert.deepEqual(importers, [MAIN]);
});

// --- No new asset, app, Desktop icon, or Start_Menu entry (R13.7) ---

// Every file under assets/ before this feature.
const EXISTING_ASSETS = [
  "assets/fonts/.gitkeep",
  "assets/images/.gitkeep",
  "assets/images/hallowin-logo.svg",
  "assets/images/mira-avatar.svg",
  "assets/images/team-blank.svg",
  "assets/images/team-daniel.svg",
  "assets/images/team-iris.svg",
  "assets/images/team-tomas.svg",
  "assets/images/wallpaper.svg",
  "assets/sounds/.gitkeep",
];

test("no new file under assets/", () => {
  const added = listFilesUnder("assets").filter((file) => !EXISTING_ASSETS.includes(file));
  assert.deepEqual(added, []);
});

const EXISTING_APP_IDS = ["explorer", "notes", "recycle", "pythonNotes"];
const EXISTING_START_FILES = ["note.txt", "mira_diary.txt", "messages.db", "contacts.zip"];

test("the pinned apps, Desktop icons, and Start_Menu files are the existing ones", () => {
  assert.deepEqual(PINNED_APPS.map((a) => a.id), EXISTING_APP_IDS);
  assert.equal(DESKTOP_ICONS, PINNED_APPS);
  assert.deepEqual(recommendedFiles([]).map((f) => f.id), EXISTING_START_FILES);
});

test("a Desktop with every Thought shown has no new icon, pinned app, or Start_Menu entry", () => {
  const doc = makeDoc();
  globalThis.document = doc;
  const root = doc.createElement("div");
  const progress = { ...defaultProgress(), endingChosen: "A", shownThoughtIds: [...THOUGHT_IDS] };
  for (let n = 1; n <= 6; n++) progress[`chapter${n}Complete`] = true;
  const desktop = mountDesktop(root, { doc, progress, screen: () => ({ width: 1280, height: 720 }) });
  try {
    desktop.setShownThoughtIds([...THOUGHT_IDS]);
    const el = desktop.element;
    assert.deepEqual(el.querySelectorAll(".desktop-icon").map((i) => i.dataset.appId), EXISTING_APP_IDS);
    assert.deepEqual(el.querySelectorAll(".taskbar__app").map((b) => b.dataset.appId), EXISTING_APP_IDS);
    assert.deepEqual(el.querySelectorAll(".start-menu__app").map((b) => b.dataset.appId), EXISTING_APP_IDS);
    assert.deepEqual(el.querySelectorAll(".start-menu__file").map((b) => b.dataset.fileId), EXISTING_START_FILES);
  } finally {
    desktop.destroy();
    applyCalmMode(false);
  }
});
