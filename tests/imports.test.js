// Feature: hallowin-phase3-quest-notifications, import graph rules
// (design.md "Dependency direction between progress.js and the quest catalog").
// Reads the source files and checks their import statements. This also rules
// out a progress.js <-> quests.js cycle, because quests.js imports nothing.
// **Validates: Requirements 12.1, 12.5**
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

const QUESTS = "src/game/quests.js";
const ENGINE = "src/game/questEngine.js";
const PROGRESS = "src/game/progress.js";
const LIVE_REGION = "src/game/liveRegion.js";
const NOTIFIER = "src/os/questNotifier.js";
const MAIN = "src/main.js";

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
  const src = readFileSync(path.join(ROOT, file), "utf8");
  return findImports(src).map((entry) => ({ ...entry, resolved: resolveSpecifier(file, entry.specifier) }));
}

function resolvedSet(file) {
  return [...new Set(importsOf(file).map((e) => e.resolved))].sort();
}

// Every .js file under src/, as repo-relative posix paths.
function listSourceFiles(dir = "src") {
  const files = [];
  for (const entry of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) files.push(...listSourceFiles(rel));
    else if (entry.isFile() && entry.name.endsWith(".js")) files.push(rel);
  }
  return files.sort();
}

// --- Parser self-checks on small samples ---

test("parser finds multi-line imports, re-exports and dynamic imports", () => {
  const sample = [
    "// import fake from './comment.js';",
    "/* export { x } from './block.js'; */",
    "import {",
    "  a,",
    "  b as c,",
    "} from './multi.js';",
    "import d from \"./default.js\"",
    "import './side.js';",
    "export * from './star.js';",
    "export {",
    "  e,",
    "} from './reexport.js';",
    "export const s = \"import z from './inString.js'\";",
    "const r = text.match(/File \"<exec>\", line (\\d+)/);",
    "const url = 'https://example.test/x.js';",
    "const m = await import('./lazy.js');",
    "const n = await import(BASE + 'x.mjs');",
    "const meta = import.meta.url;",
  ].join("\n");
  const found = findImports(sample);
  assert.deepEqual(
    found.filter((e) => e.kind !== "dynamic").map((e) => e.specifier).sort(),
    ["./default.js", "./multi.js", "./reexport.js", "./side.js", "./star.js"],
  );
  const dynamic = found.filter((e) => e.kind === "dynamic");
  assert.deepEqual(dynamic.map((e) => e.specifier), ["./lazy.js", null]);
  assert.equal(dynamic[1].expr, "BASE + 'x.mjs'");
});

// --- Import graph rules ---

test("src/game/quests.js has no imports", () => {
  assert.deepEqual(importsOf(QUESTS), []);
});

test("src/game/questEngine.js imports only ./quests.js", () => {
  assert.deepEqual(resolvedSet(ENGINE), [QUESTS]);
});

test("src/game/progress.js imports only ./quests.js and ./thoughts.js", () => {
  assert.deepEqual(resolvedSet(PROGRESS), [QUESTS, "src/game/thoughts.js"]);
});

test("progress.js and quests.js do not form a cycle", () => {
  assert.ok(!resolvedSet(QUESTS).includes(PROGRESS));
  assert.ok(resolvedSet(PROGRESS).includes(QUESTS));
});

test("src/os/questNotifier.js imports only the engine, catalog, progress and live region", () => {
  const allowed = new Set([ENGINE, QUESTS, PROGRESS, LIVE_REGION]);
  const resolved = resolvedSet(NOTIFIER);
  assert.ok(resolved.length > 0);
  for (const target of resolved) {
    assert.ok(allowed.has(target), `questNotifier.js must not import ${target}`);
  }
});

test("only src/main.js imports src/os/questNotifier.js", () => {
  const importers = [];
  for (const file of listSourceFiles()) {
    for (const entry of importsOf(file)) {
      // A non-literal import() cannot be resolved; it must not name the notifier.
      const hit = entry.resolved === NOTIFIER || (entry.resolved === null && /questNotifier/.test(entry.expr));
      if (hit) { importers.push(file); break; }
    }
  }
  assert.deepEqual(importers, [MAIN]);
});
