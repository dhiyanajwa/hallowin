// Feature: hallowin-chapters-4-6-ending, static checks on the Chapter 4 to 6
// and ending sources. Reads source files as text (like
// tests/chapters.static.test.js) and checks imports, wiring, assets, styles,
// visible strings, the app lists, and the team page HTML.
// **Validates: Requirements 11.13, 17.9, 18.1, 18.5, 18.6, 18.7, 18.8, 20.1**
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CHAPTER4_PUZZLE, DESIGN_FILE_LINES } from "../src/chapters/chapter4.js";
import { CHAPTER5_PUZZLE, DOOR_LOG_LINES } from "../src/chapters/chapter5.js";
import { CHAPTER6_PUZZLE, buildTraceLines } from "../src/chapters/chapter6.js";
import { LATE_FILES, prerequisiteLine } from "../src/game/files.js";
import { getQuest } from "../src/game/quests.js";
import { defaultProgress } from "../src/game/progress.js";
import { countdownLabel, COUNTDOWN_MS } from "../src/game/countdown.js";
import * as ending from "../src/game/ending.js";
import { GAME_TITLE } from "../src/os/boot.js";
import { CORVIN_SECOND_MESSAGE, CORVIN_SECOND_ANNOUNCEMENT, SIGN_IN_TEXT } from "../src/os/atmosphere.js";
import { createCountdownClock } from "../src/os/countdownClock.js";
import { mountDesktop, DESKTOP_ICONS } from "../src/os/desktop.js";
import { PINNED_APPS, recommendedFiles } from "../src/os/startMenu.js";
import { applyCalmMode } from "../src/os/controls.js";
import { makeDoc } from "./fakeDom.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

// Every file under assets/ known before Chapters 4-6 (from `git ls-files assets/`
// at the start of this spec, dotfiles included). This feature adds no sound,
// image, or font file (R18.7). Later features may add more files under
// assets/, so the folders are not checked against this list.
const KNOWN_BEFORE_CHAPTERS_4_6 = Object.freeze([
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

// New files of this feature that must import nothing (R18.8, R20.1).
const PURE_NEW_FILES = [
  "src/chapters/chapter4.js",
  "src/chapters/chapter5.js",
  "src/chapters/chapter6.js",
  "src/game/countdown.js",
  "src/game/ending.js",
];

// New and changed files whose assets/ references must all be known.
const ASSET_SCAN_FILES = [
  ...PURE_NEW_FILES,
  "src/os/countdownClock.js",
  "styles/endings.css",
  "styles/main.css",
  "src/game/files.js",
  "src/game/quests.js",
  "src/game/questEngine.js",
  "src/game/progress.js",
  "src/game/teamRestore.js",
  "src/os/atmosphere.js",
  "src/os/desktop.js",
  "src/os/taskbar.js",
  "src/main.js",
  "vellum-labs/team.js",
];

// Same Microsoft product name list as tests/quests.test.js, plus "notepad" (R18.5).
const BRAND_WORDS = [
  "microsoft", "windows", "outlook", "edge", "cortana", "office",
  "teams", "bing", "xbox", "onedrive", "skype", "copilot", "msn", "notepad",
];
// Same gore and threat lists as tests/quests.test.js and tests/quests.chapters.test.js (R18.6).
const DARK_WORDS = [
  "kill", "killed", "murder", "murdered", "blood", "bloody", "dead", "die",
  "death", "gore", "stab", "stabbed", "corpse", "body", "knife", "weapon",
  "gun", "shoot", "strangle", "torture",
];
const THREAT_WORDS = ["threat", "hurt", "revenge", "punish", "warn", "watching", "hunt"];

// Quest_Definitions this feature adds or changes.
const NEW_QUEST_IDS = [
  "private-folder", "private-unlocked", "door-log", "door-log-unlocked",
  "trace-exe", "countdown-ended", "trace-unlocked", "send-evidence",
];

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

// --- Pure modules (R18.8, R20.1) ---

for (const file of PURE_NEW_FILES) {
  test(`${file} has no import or export ... from statements`, () => {
    const src = read(file);
    assert.deepEqual(staticSpecifiers(src), []);
    // No dynamic import either.
    assert.doesNotMatch(stripComments(src), /\bimport\s*\(/);
  });
}

// --- Wiring (R11.13) ---

test("src/main.js passes the new callbacks to mountRealDesktop", () => {
  const code = stripComments(read("src/main.js"));
  const call = /(?<!as\s)\bmountRealDesktop\s*\(/.exec(code);
  assert.ok(call, "mountRealDesktop call not found");
  const args = balancedArgs(code, call.index + call[0].length - 1);
  for (const name of ["requestCorvinSecond", "showSignInToast", "onCountdownEnded", "onEndingChosen"]) {
    assert.match(args, new RegExp(`\\b${name}\\s*:`), `${name} not passed`);
  }
});

// --- Assets (R18.7) ---

test("the known before Chapters 4-6 list has ten unique assets/ paths", () => {
  assert.equal(KNOWN_BEFORE_CHAPTERS_4_6.length, 10);
  assert.equal(new Set(KNOWN_BEFORE_CHAPTERS_4_6).size, 10);
});

test("every assets/ path referenced by this feature is known before Chapters 4-6", () => {
  const known = new Set(KNOWN_BEFORE_CHAPTERS_4_6);
  for (const file of ASSET_SCAN_FILES) {
    for (const m of read(file).matchAll(/assets\/[\w./-]*[\w-]/g)) {
      assert.ok(known.has(m[0]), `${file} references unknown asset ${m[0]}`);
    }
  }
});

// --- Styles (R18.1) ---

test("every font-size in styles/endings.css is at least 1rem", () => {
  const css = read("styles/endings.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const sizes = [...css.matchAll(/font-size\s*:\s*([^;}]+)[;}]/g)].map((m) => m[1].trim());
  assert.ok(sizes.length > 0, "no font-size found");
  for (const size of sizes) {
    assert.ok(toPx(size) >= 16, `font-size ${size} is below 1rem`);
  }
});

test("styles/main.css imports endings.css", () => {
  assert.match(read("styles/main.css"), /@import\s+(?:url\(\s*)?["']endings\.css["']/);
});

// --- Visible strings (R18.5, R18.6) ---

// Countdown_Display texts and the two Countdown announcements, from the real controller.
function countdownStrings() {
  const announced = [];
  let tick = null;
  let t = 0;
  const clock = createCountdownClock({
    announce: (text) => announced.push(text),
    now: () => t,
    setTimer: (fn) => ((tick = fn), 1),
    clearTimer: () => {},
  });
  t = COUNTDOWN_MS;
  tick();
  clock.destroy();
  assert.equal(announced.length, 2, "start and end announcements");
  return [...announced, countdownLabel(COUNTDOWN_MS), countdownLabel(0)];
}

// Every new visible string of this feature.
function newVisibleStrings() {
  const puzzleStrings = (p) => [...p.lesson, p.prompt, p.starterCode, ...p.hints, p.successText, p.wrongText];
  const desktopSrc = read("src/os/desktop.js");
  const atmosphereSrc = read("src/os/atmosphere.js");
  assert.ok(desktopSrc.includes("'Try again'"), "Try again label");
  assert.ok(atmosphereSrc.includes("'Sign-in notice'"), "Sign_In_Toast label");
  return [
    ...puzzleStrings(CHAPTER4_PUZZLE),
    ...puzzleStrings(CHAPTER5_PUZZLE),
    ...puzzleStrings(CHAPTER6_PUZZLE),
    ...DESIGN_FILE_LINES,
    ...DOOR_LOG_LINES,
    ...buildTraceLines(new Date(2026, 0, 15, 0, 7)), // every fixed login kept
    ...buildTraceLines(new Date(2025, 2, 2, 14, 5)),
    ...buildTraceLines(new Date(NaN)),
    CORVIN_SECOND_MESSAGE,
    CORVIN_SECOND_ANNOUNCEMENT,
    SIGN_IN_TEXT,
    "Sign-in notice",
    ...LATE_FILES.map((f) => f.name),
    ...LATE_FILES.map((f) => prerequisiteLine(f.id)),
    ending.MIRA_MESSAGE,
    ending.MIRA_TITLE,
    ending.CREDITS_TITLE,
    ...ending.creditsLines(GAME_TITLE),
    ending.ENDING_B_TIME,
    ending.ENDING_B_DATE,
    ending.CHOICE_TITLE,
    ending.CHOICE_MESSAGE,
    ending.CHOICE_SEND,
    ending.CHOICE_CLOSE,
    "Try again",
    ...countdownStrings(),
    ...NEW_QUEST_IDS.flatMap((id) => {
      const def = getQuest(id);
      assert.notEqual(def, null, id);
      return [def.title, def.text];
    }),
  ];
}

test("new user-facing strings contain no Microsoft product names and no Notepad", () => {
  for (const str of newVisibleStrings()) {
    assert.equal(typeof str, "string");
    for (const word of BRAND_WORDS) {
      assert.ok(!hasWord(str, word), `"${word}" in "${str}"`);
    }
  }
});

test("new user-facing strings contain no gore or threat words", () => {
  for (const str of newVisibleStrings()) {
    for (const word of [...DARK_WORDS, ...THREAT_WORDS]) {
      assert.ok(!hasWord(str, word), `"${word}" in "${str}"`);
    }
  }
});

// --- No new apps (R18.7) ---

test("the pinned app list is File Explorer, Notes, Recycle Bin, and Python Notes", () => {
  assert.deepEqual(PINNED_APPS.map((a) => a.id), ["explorer", "notes", "recycle", "pythonNotes"]);
  assert.equal(DESKTOP_ICONS, PINNED_APPS);
  assert.deepEqual(recommendedFiles([]).map((f) => f.id), ["note.txt", "mira_diary.txt", "messages.db", "contacts.zip"]);
});

test("a Desktop at Chapter_Level 6 after Ending_A has no new icon, pinned app, or Start_Menu entry", () => {
  const doc = makeDoc();
  globalThis.document = doc;
  const root = doc.createElement("div");
  const progress = { ...defaultProgress(), endingChosen: "A" };
  for (let n = 1; n <= 6; n++) progress[`chapter${n}Complete`] = true;
  const desktop = mountDesktop(root, { doc, progress, screen: () => ({ width: 1280, height: 720 }) });
  try {
    const el = desktop.element;
    const ids = PINNED_APPS.map((a) => a.id);
    assert.deepEqual(el.querySelectorAll(".desktop-icon").map((i) => i.dataset.appId), ids);
    assert.deepEqual(el.querySelectorAll(".taskbar__app").map((b) => b.dataset.appId), ids);
    assert.equal(el.querySelectorAll(".start-menu__app").length, PINNED_APPS.length);
    assert.equal(el.querySelectorAll(".start-menu__file").length, 4);
  } finally {
    desktop.destroy();
    applyCalmMode(false);
  }
});

// --- Team page HTML (R17.9) ---

test("vellum-labs/team.html keeps Daniel's static role text and both removal comments", () => {
  const html = read("vellum-labs/team.html");
  assert.ok(html.includes("<!-- removed 2025-11-01: Mira Hale, Lead Developer, creator of HalloWin -->"));
  assert.ok(html.includes("<!-- she still exists. -->"));
  const daniel = /<li class="[^"]*team-card[^"]*" data-card="daniel">([\s\S]*?)<\/li>/.exec(html);
  assert.ok(daniel, "Daniel card not found");
  const text = daniel[1].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  assert.equal(text, "Daniel Corvin Senior Developer, creator of HalloWin");
});
