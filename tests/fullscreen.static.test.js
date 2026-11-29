// Feature: hallowin-fullscreen-toggle, static checks on src/os/fullscreen.js.
// Reads the module as text (like tests/imports.test.js) and checks its imports
// and banned words, then imports it once with recording document/window
// getters to prove the module reads no browser globals at load time.
// **Validates: Requirements 6.1, 7.1, 7.3, 8.1**
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const FILE = "src/os/fullscreen.js";
const LIVE_REGION = "src/game/liveRegion.js";
const SRC = readFileSync(path.join(ROOT, FILE), "utf8");

// Words the module must never contain, in code or comments (R6.1, R7.1, R7.3).
const BANNED = ["keydown", "fireScare", "scares", "progress", "localStorage"];

// Drops block comments and whole-line // comments, so a comment that quotes
// an import statement is not counted as one.
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !/^\s*\/\//.test(line))
    .join("\n");
}

// Lists the specifiers of static imports, side-effect imports and
// `export ... from` re-exports.
function staticSpecifiers(src) {
  const code = stripComments(src);
  const specs = [];
  const fromRe = /(?:^|[;\n])\s*(?:import|export)\b[^;'"`]*?\bfrom\s*(['"])([^'"]+)\1/g;
  const sideEffectRe = /(?:^|[;\n])\s*import\s*(['"])([^'"]+)\1/g;
  for (const m of code.matchAll(fromRe)) specs.push(m[2]);
  for (const m of code.matchAll(sideEffectRe)) specs.push(m[2]);
  return specs;
}

// Resolves a relative specifier against the module's folder (posix paths).
function resolve(specifier) {
  return path.posix.normalize(path.posix.join(path.posix.dirname(FILE), specifier));
}

test("src/os/fullscreen.js imports only ../game/liveRegion.js", () => {
  const specs = staticSpecifiers(SRC);
  assert.deepEqual(specs, ["../game/liveRegion.js"]);
  assert.deepEqual(specs.map(resolve), [LIVE_REGION]);
});

test("src/os/fullscreen.js has no dynamic import() or require()", () => {
  const code = stripComments(SRC);
  assert.doesNotMatch(code, /(?<![\w$.])import\s*\(/);
  assert.doesNotMatch(code, /(?<![\w$.])require\s*\(/);
});

for (const word of BANNED) {
  test(`src/os/fullscreen.js does not contain "${word}"`, () => {
    assert.ok(
      !SRC.toLowerCase().includes(word.toLowerCase()),
      `fullscreen.js must not contain "${word}"`,
    );
  });
}

test("importing src/os/fullscreen.js reads no document or window global", async () => {
  const reads = [];
  const saved = {};
  for (const name of ["document", "window"]) {
    saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {
      configurable: true,
      get() {
        reads.push(name);
        return undefined;
      },
    });
  }
  try {
    // The query string forces a fresh module evaluation for this check.
    const mod = await import("../src/os/fullscreen.js?static-check");
    assert.equal(typeof mod.createFullscreenToggle, "function");
    assert.deepEqual(reads, []);
  } finally {
    for (const name of ["document", "window"]) {
      if (saved[name]) Object.defineProperty(globalThis, name, saved[name]);
      else delete globalThis[name];
    }
  }
});
