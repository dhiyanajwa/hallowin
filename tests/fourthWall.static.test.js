// Feature: hallowin-fourth-wall, static checks (R12.2k).
// Reads source files as text (like tests/endingPolish.static.test.js) and checks
// the assets/ references of every file this feature adds or changes, the banned
// names in the new files, the new CSS partial (import, stacking, motion guards,
// no cursor property), and the content rules of the new player-visible texts.
// **Validates: Requirements 10.1, 10.2, 10.3, 10.4, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 12.2k**
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  COME_BACK_TITLE,
  GLITCH_NAME,
  LATE_NIGHT_MESSAGE,
} from "../src/game/fourthWallRules.js";
import { THOUGHT_CATALOG, getThought } from "../src/game/thoughts.js";
import { installAtmosphere, CORVIN_SENDER } from "../src/os/atmosphere.js";
import { createScareGate, setScareGate, clearScares } from "../src/game/scares.js";
import { CHAPTER1_PUZZLE } from "../src/chapters/chapter1.js";
import { CHAPTER2_PUZZLE } from "../src/chapters/chapter2.js";
import { CHAPTER3_PUZZLE } from "../src/chapters/chapter3.js";
import { CHAPTER4_PUZZLE } from "../src/chapters/chapter4.js";
import { CHAPTER5_PUZZLE } from "../src/chapters/chapter5.js";
import { CHAPTER6_PUZZLE } from "../src/chapters/chapter6.js";
import { makeDoc } from "./fakeDom.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

// Known_Assets: the ten files under assets/ when the spec was written (R11.5).
// Later features may add assets, so the assets/ folder itself is not compared.
const KNOWN_ASSETS = Object.freeze([
  "assets/fonts/.gitkeep",
  "assets/images/.gitkeep",
  "assets/sounds/.gitkeep",
  "assets/images/hallowin-logo.svg",
  "assets/images/mira-avatar.svg",
  "assets/images/team-blank.svg",
  "assets/images/team-daniel.svg",
  "assets/images/team-iris.svg",
  "assets/images/team-tomas.svg",
  "assets/images/wallpaper.svg",
]);

// The code and CSS files this feature adds or changes.
const CHANGED_FILES = [
  "src/game/fourthWallRules.js",
  "src/os/fourthWall.js",
  "src/os/desktop.js",
  "src/os/atmosphere.js",
  "src/main.js",
  "src/game/progress.js",
  "src/game/thoughts.js",
  "styles/fourthWall.css",
  "styles/main.css",
];

// The files this feature adds (R11.7).
const NEW_FILES = ["src/game/fourthWallRules.js", "src/os/fourthWall.js", "styles/fourthWall.css"];

// Banned names of R11.7, matched as written (case-sensitive API names).
const BANNED_NAMES = [
  "getUserMedia", "mediaDevices", "geolocation", "requestPointerLock",
  "setPointerCapture", "showOpenFilePicker", "FileReader", "clipboard",
  "Notification", "userAgent", "debugger", "outerWidth", "outerHeight",
];

// R11.1: the exact new player-visible texts, in a fixed order.
const EXPECTED_NEW_TEXTS = [
  "come back...",
  "n_corvin",
  "Up late again? So was she.",
  "n_corvin: Up late again? So was she.",
  "You came back. I knew you would.",
  "I didn't click that.",
];

// The two new Thoughts and their levels (R7.1).
const NEW_THOUGHTS = [
  { id: "t-cameback", level: 0 },
  { id: "t-ghostcursor", level: 4 },
];

// Puzzles in chapter order. Index + 1 is the chapter number.
const PUZZLES = [CHAPTER1_PUZZLE, CHAPTER2_PUZZLE, CHAPTER3_PUZZLE, CHAPTER4_PUZZLE, CHAPTER5_PUZZLE, CHAPTER6_PUZZLE];

// Brand_Words: copied from tests/thoughts.content.test.js (Glossary).
const BRAND_WORDS = [
  "microsoft", "windows", "outlook", "edge", "cortana", "office",
  "teams", "bing", "xbox", "onedrive", "skype", "copilot", "msn", "notepad",
];
// Dark_Words: DARK_WORDS of tests/quests.test.js, as copied in tests/thoughts.content.test.js.
const DARK_WORDS = [
  "kill", "killed", "murder", "murdered", "blood", "bloody", "dead", "die",
  "death", "gore", "stab", "stabbed", "corpse", "body", "knife", "weapon",
  "gun", "shoot", "strangle", "torture",
];
// Threat_Words: THREAT_WORDS of tests/quests.chapters.test.js (Glossary).
const THREAT_WORDS = ["threat", "hurt", "revenge", "punish", "warn", "watching", "hunt"];

// True when `word` appears as a whole word in `str`, ignoring case.
function hasWord(str, word) {
  return new RegExp(`\\b${word}\\b`, "i").test(str);
}

// Every assets/ path inside a string literal or a CSS url(...), with an
// optional leading /, ./, or ../ removed.
const ASSET_RE = /(?:['"`]|url\(\s*['"]?)\s*(?:\.{1,2}\/|\/)*(assets\/[^'"`)\s]+)/g;
function assetPaths(src) {
  return [...src.matchAll(ASSET_RE)].map((m) => m[1]);
}

// CSS text without comments.
function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

// Splits CSS into the bodies of the blocks whose header matches `headerRe`
// and the rest of the text with those blocks removed.
function splitBlocks(css, headerRe) {
  const bodies = [];
  let rest = "";
  let pos = 0;
  const re = new RegExp(headerRe.source, "g");
  for (const m of css.matchAll(re)) {
    if (m.index < pos) continue;
    const open = m.index + m[0].length - 1;
    let depth = 0;
    let close = css.length;
    for (let i = open; i < css.length; i++) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}" && --depth === 0) {
        close = i;
        break;
      }
    }
    bodies.push(css.slice(open + 1, close));
    rest += css.slice(pos, m.index);
    pos = close + 1;
  }
  rest += css.slice(pos);
  return { bodies, rest };
}

const REDUCED_MOTION_RE = /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)\s*\{/;
const KEYFRAMES_RE = /@keyframes\s+[\w-]+\s*\{/;

// Flat rules of a CSS text: { selectors: [..], body }.
function flatRules(css) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selectors: m[1].split(",").map((s) => s.trim().replace(/\s+/g, " ")),
    body: m[2],
  }));
}

// Animation and transition declarations of a rule body: [{ prop, value }].
function motionDecls(body) {
  return [...body.matchAll(/(?:^|[;\s])((?:animation|transition)(?:-[a-z-]+)?)\s*:\s*([^;]+)/g)].map((m) => ({
    prop: m[1],
    value: m[2].trim(),
  }));
}

// True when some rule lists `selector` and sets both animation and transition to none.
function guardsMotion(rules, selector) {
  return rules.some((r) => {
    if (!r.selectors.includes(selector)) return false;
    const decls = motionDecls(r.body);
    const none = (prop) => decls.some((d) => d.prop === prop && d.value === "none");
    return none("animation") && none("transition");
  });
}

// The integer z-index of the top-level rule that lists exactly `selector`.
function zIndexOf(css, selector) {
  const { rest } = splitBlocks(stripCssComments(css), /@media[^{]*\{/);
  const rule = flatRules(rest).find((r) => r.selectors.includes(selector));
  assert.ok(rule, `rule ${selector} not found`);
  const m = /(?:^|[;\s])z-index\s*:\s*(-?\d+)\s*(?:;|$)/.exec(rule.body);
  assert.ok(m, `${selector} declares no z-index`);
  return Number(m[1]);
}

// The new CSS partial: top-level rules (outside @media and @keyframes) and the
// rules inside its reduced-motion blocks.
function fourthWallCss() {
  const css = stripCssComments(read("styles/fourthWall.css"));
  const reduced = splitBlocks(css, REDUCED_MOTION_RE);
  const topLevel = splitBlocks(reduced.rest, KEYFRAMES_RE).rest;
  return {
    css,
    topRules: flatRules(topLevel),
    reducedRules: reduced.bodies.flatMap(flatRules),
  };
}

// --- Parser self-checks ---

test("asset parser finds string and url() references, with or without /, ./ and ../", () => {
  const sample = [
    "const a = 'assets/images/a.svg';",
    'const b = "./assets/sounds/b.wav";',
    "const c = `../assets/fonts/c.woff2`;",
    "const d = '/assets/images/d.png';",
    ".x { background: url(../assets/images/e.png); }",
    '.y { background: url( "assets/images/f.png" ); }',
  ].join("\n");
  assert.deepEqual(assetPaths(sample), [
    "assets/images/a.svg",
    "assets/sounds/b.wav",
    "assets/fonts/c.woff2",
    "assets/images/d.png",
    "assets/images/e.png",
    "assets/images/f.png",
  ]);
});

test("CSS helpers keep reduced-motion and keyframes rules apart from top-level rules", () => {
  const css =
    ".a { transition: none; animation: none; } @keyframes k { 0% { opacity: 1; } }" +
    " @media (prefers-reduced-motion: reduce) { .b, .c { animation: none; transition: none; } }";
  const reduced = splitBlocks(css, REDUCED_MOTION_RE);
  const top = flatRules(splitBlocks(reduced.rest, KEYFRAMES_RE).rest);
  const inner = reduced.bodies.flatMap(flatRules);
  assert.deepEqual(top.map((r) => r.selectors), [[".a"]]);
  assert.equal(guardsMotion(inner, ".c"), true);
  assert.equal(guardsMotion(inner, ".a"), false);
  assert.equal(guardsMotion(top, ".a"), true);
});

// --- Assets (R11.5, R11.6) ---

test("the Known_Assets list has ten unique assets/ paths", () => {
  assert.equal(KNOWN_ASSETS.length, 10);
  assert.equal(new Set(KNOWN_ASSETS).size, 10);
});

test("every assets/ path referenced by the added or changed files is a Known_Asset", () => {
  const known = new Set(KNOWN_ASSETS);
  for (const file of CHANGED_FILES) {
    for (const asset of assetPaths(read(file))) {
      assert.ok(known.has(asset), `${file} references unknown asset ${asset}`);
    }
  }
});

// --- Banned names (R11.7) ---

test("the files this feature adds contain none of the banned names", () => {
  for (const file of NEW_FILES) {
    const src = read(file);
    for (const name of BANNED_NAMES) {
      assert.ok(!src.includes(name), `${file} contains ${name}`);
    }
  }
});

// --- CSS partial (R10.1 to R10.4) ---

test("styles/main.css imports fourthWall.css once, after pythonNotes.css and before the first style rule", () => {
  const css = stripCssComments(read("styles/main.css"));
  const imports = [...css.matchAll(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?[^;]*;/g)].map((m) => ({
    href: m[1],
    index: m.index,
  }));
  const fourth = imports.filter((i) => i.href === "fourthWall.css");
  const notes = imports.filter((i) => i.href === "pythonNotes.css");
  assert.equal(fourth.length, 1, "fourthWall.css imported once");
  assert.equal(notes.length, 1, "pythonNotes.css imported once");
  assert.ok(fourth[0].index > notes[0].index, "fourthWall.css after pythonNotes.css");
  const firstRule = css.indexOf("{");
  assert.ok(firstRule > fourth[0].index, "fourthWall.css before the first style rule");
});

test("styles/fourthWall.css declares no cursor property", () => {
  const { css } = fourthWallCss();
  assert.doesNotMatch(css, /(?:^|[{;\s])cursor\s*:/i);
});

test(".fourth-wall__ghost declares z-index 9500, above the Taskbar and below the Title_Card and Ending_B_Screen", () => {
  const ghost = zIndexOf(read("styles/fourthWall.css"), ".fourth-wall__ghost");
  const taskbar = zIndexOf(read("styles/taskbar.css"), ".taskbar");
  const titleCard = zIndexOf(read("styles/endings.css"), ".title-card");
  const endingB = zIndexOf(read("styles/endings.css"), ".ending-b");
  assert.equal(ghost, 9500);
  assert.ok(ghost > taskbar, `ghost ${ghost} not above taskbar ${taskbar}`);
  assert.ok(ghost < titleCard, `ghost ${ghost} not below title-card ${titleCard}`);
  assert.ok(ghost < endingB, `ghost ${ghost} not below ending-b ${endingB}`);
});

test("every animated or transitioned selector has a .calm-mode guard and a reduced-motion guard", () => {
  const { topRules, reducedRules } = fourthWallCss();
  const moving = topRules
    .filter((r) => motionDecls(r.body).some((d) => d.value !== "none"))
    .flatMap((r) => r.selectors);
  // Both new classes animate or transition.
  assert.ok(moving.includes(".fourth-wall__ghost"), "ghost transition");
  assert.ok(moving.includes(".explorer__name--glitch"), "glitch animation");
  for (const sel of moving) {
    assert.ok(!sel.startsWith(".calm-mode"), `${sel} moves under .calm-mode`);
    assert.ok(guardsMotion(topRules, `.calm-mode ${sel}`), `no .calm-mode guard for ${sel}`);
    assert.ok(guardsMotion(reducedRules, sel), `no reduced-motion guard for ${sel}`);
  }
});

test("no animation or transition is declared under .calm-mode or reduced motion (R10.3)", () => {
  const { topRules, reducedRules } = fourthWallCss();
  assert.ok(reducedRules.length > 0, "a reduced-motion block exists");
  const calmRules = topRules.filter((r) => r.selectors.some((s) => s.startsWith(".calm-mode")));
  assert.ok(calmRules.length > 0, "a .calm-mode rule exists");
  for (const rule of [...calmRules, ...reducedRules]) {
    for (const d of motionDecls(rule.body)) {
      assert.equal(d.value, "none", `${rule.selectors.join(", ")} sets ${d.prop}: ${d.value}`);
    }
  }
});

// --- Content (R11.1 to R11.4) ---

// The new texts, read from the modules: the Fourth_Wall_Rules constants, the
// Late_Night_Message toast and announcement of a real Atmosphere, and the two
// new Thoughts.
function newTexts() {
  const doc = makeDoc();
  const toastHost = doc.createElement("div");
  const announced = [];
  setScareGate(createScareGate({ now: () => 0, isCalmMode: () => false }));
  const atm = installAtmosphere({
    dimEl: doc.createElement("div"),
    toastHost,
    doc,
    announce: (text) => announced.push(text),
    setTimer: () => 1,
    clearTimer: () => {},
    onCalmModeChange: () => () => {},
    playSound: () => {},
  });
  try {
    atm.requestLateNightMessage();
    assert.equal(atm.visibleToastKind(), "lateNight");
    const toast = toastHost.children[0];
    const sender = toast.find((el) => el.className === "toast__sender");
    const message = toast.find((el) => el.className === "toast__text");
    assert.equal(sender.textContent, CORVIN_SENDER);
    assert.equal(announced.length, 1);
    return [
      COME_BACK_TITLE,
      GLITCH_NAME,
      message.textContent,
      announced[0],
      ...NEW_THOUGHTS.map(({ id }) => getThought(id).text),
    ];
  } finally {
    atm.destroy();
    clearScares();
  }
}

test("the new texts are exactly those of R11.1", () => {
  assert.deepEqual(newTexts(), EXPECTED_NEW_TEXTS);
  assert.equal(LATE_NIGHT_MESSAGE, "Up late again? So was she.");
});

test("src/os/fourthWall.js shows the Come_Back_Title and Glitch_Name from fourthWallRules.js", () => {
  const src = read("src/os/fourthWall.js");
  const imp = /import\s*\{([^}]*)\}\s*from\s*['"]\.\.\/game\/fourthWallRules\.js['"]/.exec(src);
  assert.ok(imp, "fourthWallRules.js import not found");
  const names = imp[1].split(",").map((s) => s.trim());
  assert.ok(names.includes("COME_BACK_TITLE"));
  assert.ok(names.includes("GLITCH_NAME"));
});

test("the new Thoughts are t-cameback at level 0 and t-ghostcursor at level 4, after t-choice", () => {
  const ids = THOUGHT_CATALOG.map((t) => t.id);
  assert.deepEqual(ids.slice(-3), ["t-choice", "t-cameback", "t-ghostcursor"]);
  for (const { id, level } of NEW_THOUGHTS) {
    assert.equal(getThought(id).level, level, id);
  }
});

test("the new texts contain no Brand_Words, Dark_Words, or Threat_Words as whole words", () => {
  for (const str of newTexts()) {
    for (const word of [...BRAND_WORDS, ...DARK_WORDS, ...THREAT_WORDS]) {
      assert.ok(!hasWord(str, word), `"${word}" in "${str}"`);
    }
  }
});

test('the new texts contain no "F12" and no "console" in any letter case', () => {
  for (const str of newTexts()) {
    assert.doesNotMatch(str, /f12/i, `"F12" in "${str}"`);
    assert.doesNotMatch(str, /console/i, `"console" in "${str}"`);
  }
});

test("the new Thought texts contain no Answer_Code and no Answer_Text of a later puzzle", () => {
  for (const { id } of NEW_THOUGHTS) {
    const thought = getThought(id);
    const text = thought.text.toLowerCase();
    PUZZLES.forEach((p, i) => {
      const code = p.hints.at(-1);
      assert.equal(typeof code, "string", p.id);
      assert.ok(!text.includes(code.toLowerCase()), `${id} contains the ${p.id} answer code "${code}"`);
      if (i + 1 <= thought.level) return;
      assert.ok(!text.includes(p.expectedOutput.toLowerCase()), `${id} contains the ${p.id} answer "${p.expectedOutput}"`);
    });
  }
});

test("the new texts are printable ASCII with ASCII apostrophes and full stops", () => {
  for (const str of newTexts()) {
    assert.match(str, /^[\x20-\x7e]+$/, `non-printable or non-ASCII character in "${str}"`);
  }
  // The apostrophe and the three full stops are ASCII, not typographic forms.
  assert.ok(getThought("t-ghostcursor").text.includes("didn't"));
  assert.ok(COME_BACK_TITLE.endsWith("..."));
});
