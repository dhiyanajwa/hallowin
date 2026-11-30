// Feature: hallowin-python-notes, Scratchpad and Python Notes static rules.
// Reads the sources of src/apps/pythonEditor.js (Scratchpad) and
// src/apps/pythonNotes.js (Notes_Folder_Window and Note_Window) and checks
// that they check no answer, request no scare, use no storage, create no
// worker, and import only the modules design.md allows.
// **Validates: Requirements 6.14, 6.16, 7.3, 7.4, 12.2g**
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

const EDITOR = "src/apps/pythonEditor.js";
const NOTES_APP = "src/apps/pythonNotes.js";

// Imports allowed by design.md "Modules" table.
const ALLOWED_IMPORTS = {
  [EDITOR]: ["src/chapters/tutorial.js"],
  [NOTES_APP]: ["src/apps/notes.js", "src/game/pythonNotesCatalog.js", "src/os/iconGrid.js"],
};

const FORBIDDEN_IMPORTS = [
  "src/game/scares.js",
  "src/game/puzzle.js",
  "src/game/answerChecker.js",
  "src/game/progress.js",
];
const ANSWER_NAMES = ["checkOutput", "checkAnswer"];
const SCARE_NAMES = ["canFire", "fireScare", "registerScare"];
const WORKER_NAMES = ["Worker", "SharedWorker"];

// Words after which a "/" starts a regex literal, not a division.
const REGEX_AFTER_WORDS = new Set([
  "return", "typeof", "case", "do", "else", "in", "of", "new", "delete",
  "void", "throw", "instanceof", "yield", "await",
]);
const REGEX_AFTER_CHARS = "(,=:[!&|?{};+-*%<>~^";

// Scans `src` once. Returns `masked` (same length as `src`, with comments and
// the contents of strings, templates and regex literals blanked; quotes and
// newlines kept) and `strings` (the raw contents of every string and template).
function scanSource(src) {
  const out = [];
  const strings = [];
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
      const start = i + 1;
      out.push(c); i++;
      while (i < n && src[i] !== c) {
        if (src[i] === "\\" && i + 1 < n) { out.push(" ", blank(src[i + 1])); i += 2; continue; }
        out.push(blank(src[i])); i++;
      }
      strings.push(src.slice(start, i));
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
  return { masked: out.join(""), strings };
}

// Reads the string literal whose opening quote is at `q` (positions from the masked text).
function readLiteral(src, masked, q) {
  const close = masked.indexOf(masked[q], q + 1);
  if (close === -1) return null;
  return { value: src.slice(q + 1, close), end: close + 1 };
}

// Lists every import: static, side-effect, `export ... from`, and dynamic
// import(). Each entry is { kind, specifier }; specifier is null for a
// non-literal import().
function findImports(src) {
  const { masked } = scanSource(src);
  const found = [];
  const staticRe = /(?<![\w$.])(import|export)(?![\w$])[^;=()'"`]*?(?<![\w$])from\s*(['"])/g;
  for (const m of masked.matchAll(staticRe)) {
    const lit = readLiteral(src, masked, m.index + m[0].length - 1);
    if (lit) found.push({ kind: m[1], specifier: lit.value });
  }
  const sideEffectRe = /(?<![\w$.])import\s*(['"])/g;
  for (const m of masked.matchAll(sideEffectRe)) {
    const lit = readLiteral(src, masked, m.index + m[0].length - 1);
    if (lit) found.push({ kind: "import", specifier: lit.value });
  }
  const dynamicRe = /(?<![\w$.])import\s*\(/g;
  for (const m of masked.matchAll(dynamicRe)) {
    let p = m.index + m[0].length;
    while (p < masked.length && /\s/.test(masked[p])) p++;
    let specifier = null;
    if (`'"`.includes(masked[p])) {
      const lit = readLiteral(src, masked, p);
      if (lit) specifier = lit.value;
    }
    found.push({ kind: "dynamic", specifier });
  }
  return found;
}

// Resolves a relative specifier against the module's directory, as a
// repo-relative posix path. Bare and URL specifiers stay as they are.
function resolveSpecifier(fromFile, specifier) {
  if (specifier === null) return null;
  if (!specifier.startsWith(".") && !specifier.startsWith("/")) return specifier;
  return path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), specifier));
}

function readSource(file) {
  return readFileSync(path.join(ROOT, file), "utf8");
}

function resolvedImports(file, src = readSource(file)) {
  return findImports(src).map((e) => ({ ...e, resolved: resolveSpecifier(file, e.specifier) }));
}

// Names used in code (comments and string contents excluded).
function codeMentions(src, names) {
  const { masked } = scanSource(src);
  return names.filter((name) => new RegExp(`(?<![\\w$])${name}(?![\\w$])`).test(masked));
}

// Names that appear inside a string or template, e.g. globalThis['localStorage'].
function stringMentions(src, names) {
  const { strings } = scanSource(src);
  return names.filter((name) => strings.some((s) => s.includes(name)));
}

// --- Scanner self-checks on small samples ---

test("scanner resolves relative imports against the module directory", () => {
  const sample = [
    "import { fireScare } from '../game/scares.js';",
    "import {",
    "  checkOutput,",
    "} from \"../game/puzzle.js\";",
    "export * from './x.js';",
    "const m = await import('../game/progress.js');",
  ].join("\n");
  assert.deepEqual(
    resolvedImports(EDITOR, sample).map((e) => e.resolved).sort(),
    ["src/apps/x.js", "src/game/progress.js", "src/game/puzzle.js", "src/game/scares.js"],
  );
});

test("scanner ignores names in comments and finds names in code and strings", () => {
  const sample = [
    "// fireScare() and localStorage are mentioned only here",
    "/* new Worker('w.js') */",
    "const a = canFire(1);",
    "const b = globalThis['localStorage'];",
    "const c = text.replace(/x/g, 'checkAnswer');",
  ].join("\n");
  assert.deepEqual(codeMentions(sample, [...SCARE_NAMES, "localStorage", ...WORKER_NAMES]), ["canFire"]);
  assert.deepEqual(stringMentions(sample, [...ANSWER_NAMES, "localStorage", "fireScare"]), ["checkAnswer", "localStorage"]);
});

// --- Rules for both app modules ---

for (const file of [EDITOR, NOTES_APP]) {
  test(`${file} imports exactly its allowed modules and no dynamic import`, () => {
    const entries = resolvedImports(file);
    assert.deepEqual(entries.filter((e) => e.kind === "dynamic"), []);
    assert.deepEqual([...new Set(entries.map((e) => e.resolved))].sort(), ALLOWED_IMPORTS[file]);
  });

  test(`${file} never imports scares.js, puzzle.js, answerChecker.js, or progress.js`, () => {
    const resolved = resolvedImports(file).map((e) => e.resolved);
    for (const target of FORBIDDEN_IMPORTS) {
      assert.ok(!resolved.includes(target), `${file} must not import ${target}`);
    }
  });

  test(`${file} never calls or names checkOutput, checkAnswer, canFire, fireScare, or registerScare`, () => {
    const src = readSource(file);
    const names = [...ANSWER_NAMES, ...SCARE_NAMES];
    assert.deepEqual(codeMentions(src, names), []);
    assert.deepEqual(stringMentions(src, names), []);
  });

  test(`${file} never references localStorage`, () => {
    const src = readSource(file);
    assert.deepEqual(codeMentions(src, ["localStorage"]), []);
    assert.deepEqual(stringMentions(src, ["localStorage"]), []);
  });
}

// --- Scratchpad only ---

test("src/apps/pythonEditor.js creates no Worker", () => {
  const src = readSource(EDITOR);
  assert.deepEqual(codeMentions(src, WORKER_NAMES), []);
  assert.deepEqual(stringMentions(src, [...WORKER_NAMES, "pythonWorker"]), []);
});
