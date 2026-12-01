// Feature: hallowin-ending-polish, static checks on the ending polish sources.
// Reads source files as text (like tests/late.static.test.js) and checks the
// pure ending module, the main.js wiring, the endings.css rules, and the
// assets/ references of every file this feature changes.
// **Validates: Requirements 2.13, 3.7, 9.4, 11.4, 12.4, 12.8, 15.7**
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

// Every file under assets/ known before this feature (R12.8, R15.7). Later
// features may add assets, so the assets/ folder itself is not compared.
const KNOWN_BEFORE_ENDING_POLISH = Object.freeze([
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

// The code and CSS files this feature changes.
const CHANGED_FILES = [
  "src/game/ending.js",
  "src/os/desktop.js",
  "src/os/atmosphere.js",
  "src/main.js",
  "styles/endings.css",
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

// Every assets/ path inside a string literal or a CSS url(...), with an
// optional leading ./ or ../ removed.
const ASSET_RE = /(?:['"`]|url\(\s*['"]?)\s*(?:\.{1,2}\/)*(assets\/[^'"`)\s]+)/g;
function assetPaths(src) {
  return [...src.matchAll(ASSET_RE)].map((m) => m[1]);
}

// endings.css without comments.
function endingsCss() {
  return read("styles/endings.css").replace(/\/\*[\s\S]*?\*\//g, "");
}

// Bodies of every `@media (prefers-reduced-motion: reduce)` block.
function reducedMotionBlocks(css) {
  const blocks = [];
  const re = /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)\s*\{/g;
  for (const m of css.matchAll(re)) {
    const open = m.index + m[0].length - 1;
    let depth = 0;
    for (let i = open; i < css.length; i++) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}" && --depth === 0) {
        blocks.push(css.slice(open + 1, i));
        break;
      }
    }
  }
  return blocks;
}

// Flat rules of a CSS text: { selectors: [..], body }. A nested block header
// (such as @media) is never part of a selector list.
function flatRules(css) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selectors: m[1].split(",").map((s) => s.trim().replace(/\s+/g, " ")),
    body: m[2],
  }));
}

// True when some rule lists `selector` and sets `animation: none`.
function setsAnimationNone(rules, selector) {
  return rules.some((r) => r.selectors.includes(selector) && /(?:^|[;\s])animation\s*:\s*none\s*(?:;|$)/.test(r.body));
}

// --- Parser self-checks ---

test("asset parser finds string and url() references, with or without ./ and ../", () => {
  const sample = [
    "const a = 'assets/images/a.svg';",
    'const b = "./assets/sounds/b.wav";',
    "const c = `../assets/fonts/c.woff2`;",
    ".x { background: url(../assets/images/d.png); }",
    ".y { background: url('./assets/images/e.png'); }",
    '.z { background: url( "assets/images/f.png" ); }',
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

test("CSS rule parser keeps rules inside a reduced-motion block apart", () => {
  const css = ".a { animation: none; } @media (prefers-reduced-motion: reduce) { .b, .c { animation: none; } }";
  const blocks = reducedMotionBlocks(css);
  assert.equal(blocks.length, 1);
  assert.equal(setsAnimationNone(flatRules(blocks[0]), ".b"), true);
  assert.equal(setsAnimationNone(flatRules(blocks[0]), ".a"), false);
});

// --- Pure ending module (R9.4) ---

test("src/game/ending.js has no import or export ... from statements", () => {
  const src = read("src/game/ending.js");
  assert.deepEqual(staticSpecifiers(src), []);
  assert.doesNotMatch(stripComments(src), /\bimport\s*\(/);
});

// --- Wiring (R2.13) ---

test("src/main.js passes showMiraToast to mountRealDesktop", () => {
  const code = stripComments(read("src/main.js"));
  const call = /(?<!as\s)\bmountRealDesktop\s*\(/.exec(code);
  assert.ok(call, "mountRealDesktop call not found");
  const args = balancedArgs(code, call.index + call[0].length - 1);
  assert.match(args, /\bshowMiraToast\s*:/, "showMiraToast not passed");
});

// --- Styles (R3.7, R12.4) ---

test("every font-size in styles/endings.css is at least 1rem", () => {
  const sizes = [...endingsCss().matchAll(/font-size\s*:\s*([^;}]+)[;}]/g)].map((m) => m[1].trim());
  assert.ok(sizes.length > 0, "no font-size found");
  for (const size of sizes) {
    assert.ok(toPx(size) >= 16, `font-size ${size} is below 1rem`);
  }
});

test("the .calm-mode guard sets animation: none for .title-card--fade", () => {
  const css = endingsCss();
  const blocks = reducedMotionBlocks(css);
  let topLevel = css;
  for (const b of blocks) topLevel = topLevel.replace(b, "");
  const rules = flatRules(topLevel);
  assert.ok(setsAnimationNone(rules, ".calm-mode .title-card--fade"), "calm-mode guard for .title-card--fade");
  assert.ok(
    setsAnimationNone(rules, ".calm-mode .title-card--fade .title-card__second"),
    "calm-mode guard for the second line",
  );
});

test("the prefers-reduced-motion guard sets animation: none for .title-card--fade", () => {
  const rules = reducedMotionBlocks(endingsCss()).flatMap(flatRules);
  assert.ok(setsAnimationNone(rules, ".title-card--fade"), "reduced-motion guard for .title-card--fade");
  assert.ok(
    setsAnimationNone(rules, ".title-card--fade .title-card__second"),
    "reduced-motion guard for the second line",
  );
});

test("the blank-line :empty::before rule exists for typed Notes windows", () => {
  const rule = flatRules(endingsCss()).find((r) =>
    r.selectors.includes(".notes-article--typed .notes-article__line:empty::before"),
  );
  assert.ok(rule, "blank-line rule not found");
  assert.match(rule.body, /content\s*:\s*(['"])\\200B\1/i);
});

// --- Assets (R12.8, R15.7) ---

test("the known before ending polish list has ten unique assets/ paths", () => {
  assert.equal(KNOWN_BEFORE_ENDING_POLISH.length, 10);
  assert.equal(new Set(KNOWN_BEFORE_ENDING_POLISH).size, 10);
});

test("every assets/ path referenced by the changed files existed before this feature", () => {
  const known = new Set(KNOWN_BEFORE_ENDING_POLISH);
  for (const file of CHANGED_FILES) {
    for (const asset of assetPaths(read(file))) {
      assert.ok(known.has(asset), `${file} references unknown asset ${asset}`);
    }
  }
});
