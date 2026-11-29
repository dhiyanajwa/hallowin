// Feature: hallowin-chapters-2-3, static checks on the Chapter 2 and 3 sources.
// Reads source files as text (like tests/fullscreen.static.test.js) and checks
// imports, wiring, assets, styles and brand words in the new visible strings.
// **Validates: Requirements 8.11, 11.1, 11.5, 11.6, 11.7, 13.1, 13.6**
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CHAPTER2_PUZZLE, MESSAGE_LINES } from "../src/chapters/chapter2.js";
import { CHAPTER3_PUZZLE, CONTACT_CARDS } from "../src/chapters/chapter3.js";
import { prerequisiteLine } from "../src/game/files.js";
import { getQuest } from "../src/game/quests.js";
import { CORVIN_SENDER, CORVIN_MESSAGE, CORVIN_ANNOUNCEMENT } from "../src/os/atmosphere.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

// Every file under assets/ known before Chapters 2-3 (recursive, dotfiles included).
// This feature adds no sound or image files (R11.7). Later features may add
// more files under assets/, so the folders are not checked against this list.
const KNOWN_BEFORE_CHAPTERS_2_3 = Object.freeze([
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
]);

// Files whose assets/ references must all be known (this feature's code and CSS).
const ASSET_SCAN_FILES = [
  "src/chapters/chapter2.js",
  "src/chapters/chapter3.js",
  "src/apps/contacts.js",
  "styles/contacts.css",
  "src/game/files.js",
  "src/os/atmosphere.js",
  "src/os/desktop.js",
  "src/apps/notes.js",
  "src/game/quests.js",
];

// Same Microsoft product name list as tests/quests.test.js.
const BRAND_WORDS = [
  "microsoft", "windows", "outlook", "edge", "cortana", "office",
  "teams", "bing", "xbox", "onedrive", "skype", "copilot", "msn",
];

// Quest_Definitions this feature adds or changes.
const NEW_QUEST_IDS = ["messages-db", "messages-unlocked", "contacts-zip", "contacts-unlocked", "private-folder"];

// Drops block comments and whole-line // comments.
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !/^\s*\/\//.test(line))
    .join("\n");
}

// Lists static imports, side-effect imports and `export ... from` re-exports.
function staticSpecifiers(src) {
  const code = stripComments(src);
  const specs = [];
  const fromRe = /(?:^|[;\n])\s*(?:import|export)\b[^;'"`]*?\bfrom\s*(['"])([^'"]+)\1/g;
  const sideEffectRe = /(?:^|[;\n])\s*import\s*(['"])([^'"]+)\1/g;
  for (const m of code.matchAll(fromRe)) specs.push(m[2]);
  for (const m of code.matchAll(sideEffectRe)) specs.push(m[2]);
  return specs;
}

// True when `word` appears as a whole word in `str`, ignoring case.
function hasWord(str, word) {
  return new RegExp(`\\b${word}\\b`, "i").test(str);
}

// Text between the "(" at `open` and its matching ")".
function balancedArgs(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "(") depth++;
    else if (src[i] === ")" && --depth === 0) return src.slice(open + 1, i);
  }
  return src.slice(open + 1);
}

// Converts a CSS length in rem or px to px (1rem = 16px). Other units give NaN.
function toPx(value) {
  const m = /^([\d.]+)(rem|px)$/.exec(value.trim());
  if (!m) return NaN;
  return m[2] === "rem" ? Number(m[1]) * 16 : Number(m[1]);
}

// The font-size declared in the rule for `selector`, or null.
function fontSizeOf(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rule = new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  if (!rule) return null;
  const decl = /font-size\s*:\s*([^;]+);/.exec(rule[1]);
  return decl ? decl[1].trim() : null;
}

// --- Parser self-check ---

test("import parser finds static, side-effect and re-export statements only", () => {
  const sample = [
    "// import fake from './comment.js';",
    "/* export { x } from './block.js'; */",
    "import a from './a.js';",
    "import './side.js';",
    "export { b } from './b.js';",
    "export const s = 'no imports here';",
  ].join("\n");
  assert.deepEqual(staticSpecifiers(sample).sort(), ["./a.js", "./b.js", "./side.js"]);
});

// --- Pure modules (R13.1, R13.6) ---

for (const file of ["src/chapters/chapter2.js", "src/chapters/chapter3.js", "src/game/files.js"]) {
  test(`${file} has no import or export ... from statements`, () => {
    assert.deepEqual(staticSpecifiers(read(file)), []);
  });
}

test("src/apps/contacts.js exists and does not reference localStorage", () => {
  assert.ok(existsSync(path.join(ROOT, "src/apps/contacts.js")));
  assert.doesNotMatch(read("src/apps/contacts.js"), /localStorage/);
});

// --- Wiring (R8.11) ---

test("src/main.js passes requestCorvinMessage and onFileOpenedAfterSolve to mountRealDesktop", () => {
  const code = stripComments(read("src/main.js"));
  const call = /(?<!as\s)\bmountRealDesktop\s*\(/.exec(code);
  assert.ok(call, "mountRealDesktop call not found");
  const args = balancedArgs(code, call.index + call[0].length - 1);
  assert.match(args, /\brequestCorvinMessage\s*:/);
  assert.match(args, /\bonFileOpenedAfterSolve\s*:/);
});

// --- Assets (R11.7) ---

test("the known before Chapters 2-3 list has ten unique assets/ paths", () => {
  assert.equal(KNOWN_BEFORE_CHAPTERS_2_3.length, 10);
  assert.equal(new Set(KNOWN_BEFORE_CHAPTERS_2_3).size, 10);
});

test("every assets/ path referenced by this feature is known before Chapters 2-3", () => {
  const known = new Set(KNOWN_BEFORE_CHAPTERS_2_3);
  for (const file of ASSET_SCAN_FILES) {
    for (const m of read(file).matchAll(/assets\/[\w./-]*[\w-]/g)) {
      assert.ok(known.has(m[0]), `${file} references unknown asset ${m[0]}`);
    }
  }
});

// --- Styles (R11.1) ---

test("styles/contacts.css card text is at least 1rem", () => {
  const css = read("styles/contacts.css").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const selector of [".contact-card__name", ".contact-card__detail"]) {
    const size = fontSizeOf(css, selector);
    assert.ok(size, `${selector} declares no font-size`);
    assert.ok(toPx(size) >= 16, `${selector} font-size ${size} is below 1rem`);
  }
  // No smaller font-size anywhere in the file.
  for (const m of css.matchAll(/font-size\s*:\s*([^;]+);/g)) {
    assert.ok(toPx(m[1]) >= 16, `font-size ${m[1]} is below 1rem`);
  }
});

test("styles/main.css imports contacts.css", () => {
  assert.match(read("styles/main.css"), /@import\s+(?:url\(\s*)?["']contacts\.css["']/);
});

// --- Brand words (R11.5) ---

// Every new visible string of this feature.
function newVisibleStrings() {
  const puzzleStrings = (p) => [...p.lesson, p.prompt, p.starterCode, ...p.hints, p.successText, p.wrongText];
  return [
    ...puzzleStrings(CHAPTER2_PUZZLE),
    ...puzzleStrings(CHAPTER3_PUZZLE),
    ...MESSAGE_LINES,
    ...CONTACT_CARDS.flatMap((c) => [c.name, c.detail]),
    CORVIN_SENDER,
    CORVIN_MESSAGE,
    CORVIN_ANNOUNCEMENT,
    prerequisiteLine("messages.db"),
    prerequisiteLine("contacts.zip"),
    ...NEW_QUEST_IDS.flatMap((id) => {
      const def = getQuest(id);
      assert.notEqual(def, null, id);
      return [def.title, def.text];
    }),
  ];
}

test("new user-facing strings contain no Microsoft product names", () => {
  const strings = newVisibleStrings();
  for (const str of strings) {
    assert.equal(typeof str, "string");
    for (const word of BRAND_WORDS) {
      assert.ok(!hasWord(str, word), `"${word}" in "${str}"`);
    }
  }
});
