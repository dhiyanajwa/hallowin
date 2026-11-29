// Feature: hallowin-inner-thoughts, static checks on styles/thoughts.css.
// Reads the CSS (and windowManager.js) as text, like tests/late.static.test.js,
// and checks the Thought_Bubble layout, width rule, stacking, motion guards,
// and the Thought_Voice text style.
// **Validates: Requirements 4.9, 5.1, 5.2, 5.3, 5.4, 5.6, 5.9, 6.13, 15.2**
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");

// Splits CSS into top-level blocks: { selector, body }. Nested blocks
// (like @media) keep their inner text in `body`. Top-level statements
// ending in ";" (like @import) are dropped from the selector.
function parseBlocks(css) {
  const out = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf("{", i);
    if (open < 0) break;
    const head = css.slice(i, open);
    const selector = head.slice(head.lastIndexOf(";") + 1).trim();
    let depth = 1;
    let j = open + 1;
    while (j < css.length && depth > 0) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}") depth--;
      j++;
    }
    out.push({ selector, body: css.slice(open + 1, j - 1) });
    i = j;
  }
  return out;
}

// Declarations of a block body as a Map (property -> normalized value).
function declarations(body) {
  const map = new Map();
  for (const part of body.split(";")) {
    const colon = part.indexOf(":");
    if (colon < 0) continue;
    const prop = part.slice(0, colon).trim();
    const value = part.slice(colon + 1).trim().replace(/\s+/g, " ");
    if (prop) map.set(prop, value);
  }
  return map;
}

// Declarations of the first top-level block with exactly this selector.
function rule(css, selector) {
  const block = parseBlocks(stripComments(css)).find((b) => b.selector === selector);
  assert.ok(block, `no rule for ${selector}`);
  return declarations(block.body);
}

function toPx(value) {
  const m = /^([\d.]+)(rem|px)$/.exec(value.trim());
  if (!m) return NaN;
  return m[2] === "rem" ? Number(m[1]) * 16 : Number(m[1]);
}

// The bubble's largest width at viewport width vw, with 1rem = 16px:
// min(36rem, max(18rem, calc(100vw - 944px))).
function bubbleMaxWidth(vw) {
  return Math.min(576, Math.max(288, vw - 944));
}

const THOUGHTS_CSS = read("styles/thoughts.css");
const bubble = rule(THOUGHTS_CSS, ".thought-bubble");

// --- Parser self-check ---

test("block parser reads selectors, skips @import, and keeps nested bodies", () => {
  const blocks = parseBlocks('@import url("a.css");\n.a { color: red; }\n@media x { .b { top: 0; } }');
  assert.deepEqual(
    blocks.map((b) => b.selector),
    [".a", "@media x"],
  );
  assert.equal(declarations(blocks[0].body).get("color"), "red");
  assert.equal(parseBlocks(blocks[1].body)[0].selector, ".b");
});

// --- Text style (R5.6, R6.13) ---

test("the Thought_Bubble and the Thought_Voice use italics", () => {
  assert.equal(bubble.get("font-style"), "italic");
  assert.equal(rule(THOUGHTS_CSS, ".notes-article--thought").get("font-style"), "italic");
});

test("every font-size in styles/thoughts.css is at least 1rem", () => {
  const css = stripComments(THOUGHTS_CSS);
  const sizes = [...css.matchAll(/font-size\s*:\s*([^;}]+)[;}]/g)].map((m) => m[1].trim());
  assert.ok(sizes.length >= 2, "expected font-size on the bubble and the Thought_Voice");
  for (const size of sizes) {
    assert.ok(toPx(size) >= 16, `font-size ${size} is below 1rem`);
  }
});

test("the Thought_Bubble wraps long text", () => {
  assert.equal(bubble.get("white-space"), "normal");
  assert.equal(bubble.get("overflow-wrap"), "break-word");
});

// --- Position (R5.1, R5.2) ---

test("the Thought_Bubble sits at least 12px above the Taskbar", () => {
  const taskbarHeight = toPx(rule(read("styles/taskbar.css"), ".taskbar").get("height"));
  assert.equal(taskbarHeight, 48);
  assert.equal(bubble.get("bottom"), "64px");
  assert.ok(toPx(bubble.get("bottom")) >= taskbarHeight + 12);
});

test("the Thought_Bubble is horizontally centered", () => {
  assert.equal(bubble.get("position"), "absolute");
  assert.equal(bubble.get("left"), "50%");
  assert.equal(bubble.get("transform"), "translateX(-50%)");
});

// --- Width rule (R5.3, R5.9) ---

test("max-width is the exact width rule declaration", () => {
  assert.equal(bubble.get("max-width"), "min(36rem, max(18rem, calc(100vw - 944px)))");
});

test("the Thought_Bubble stays 16px clear of the Toast_Area from 1280 to 1920", () => {
  // Toast_Area left edge: vw - (Toast_Host right offset + Toast max width).
  const right = toPx(rule(read("styles/desktop.css"), ".desktop__toasts").get("right"));
  const toastMax = /^min\(\s*(\d+)px/.exec(rule(read("styles/desktop.css"), ".toast").get("max-width"));
  assert.ok(toastMax, "Toast max-width is not min(<n>px, ...)");
  const inset = right + Number(toastMax[1]);
  assert.equal(inset, 452);
  for (let vw = 1280; vw <= 1920; vw++) {
    const rightEdge = vw / 2 + bubbleMaxWidth(vw) / 2;
    assert.ok(rightEdge <= vw - inset - 16, `vw ${vw}: right edge ${rightEdge} too close to the Toast_Area`);
  }
});

test("the bubble width never drops below 18rem nor exceeds 36rem", () => {
  for (let vw = 1; vw <= 3840; vw++) {
    const w = bubbleMaxWidth(vw);
    assert.ok(w >= 288 && w <= 576, `vw ${vw}: width ${w}`);
  }
  for (let vw = 1; vw < 1232; vw++) {
    assert.equal(bubbleMaxWidth(vw), 288, `vw ${vw} should use the floor`);
  }
});

test("worked width values match the design table", () => {
  assert.equal(bubbleMaxWidth(1000), 288);
  assert.equal(bubbleMaxWidth(1231), 288);
  assert.equal(bubbleMaxWidth(1232), 288);
  assert.equal(bubbleMaxWidth(1280), 336);
  assert.equal(bubbleMaxWidth(1520), 576);
  assert.equal(bubbleMaxWidth(1920), 576);
});

// --- Stacking (R5.4) ---

test("z-index 800 is above 50 windows and below the Start_Menu, Toast_Host, and dialog layer", () => {
  const z = Number(bubble.get("z-index"));
  assert.equal(z, 800);
  // Window_Manager sets z-index = order index + offset; 50 windows top out at 49 + offset.
  const wm = read("src/os/windowManager.js");
  const m = /zIndex\s*=\s*String\(\s*index\s*\+\s*(\d+)\s*\)/.exec(wm);
  assert.ok(m, "windowManager.js z-index formula not found");
  const topWindow = 49 + Number(m[1]);
  assert.ok(z > topWindow, `bubble ${z} is not above window ${topWindow}`);
  assert.equal(rule(read("styles/windows.css"), ".window").has("z-index"), false);

  const startMenu = Number(rule(read("styles/startMenu.css"), ".start-menu").get("z-index"));
  const toastHost = Number(rule(read("styles/desktop.css"), ".desktop__toasts").get("z-index"));
  const dialogLayer = Number(rule(read("styles/desktop.css"), "#dialog-layer").get("z-index"));
  assert.deepEqual([startMenu, toastHost, dialogLayer], [900, 950, 2000]);
  assert.ok(z < startMenu && z < toastHost && z < dialogLayer);
});

// --- Motion guards (R4.9) ---

test("Calm Mode turns off the bubble animation", () => {
  assert.equal(rule(THOUGHTS_CSS, ".calm-mode .thought-bubble").get("animation"), "none");
});

test("reduced motion turns off the bubble animation", () => {
  const media = parseBlocks(stripComments(THOUGHTS_CSS)).find(
    (b) => b.selector.replace(/\s+/g, " ") === "@media (prefers-reduced-motion: reduce)",
  );
  assert.ok(media, "no prefers-reduced-motion block");
  assert.equal(rule(media.body, ".thought-bubble").get("animation"), "none");
});

// --- Import (R15.2) ---

test("styles/main.css imports thoughts.css", () => {
  assert.match(read("styles/main.css"), /@import\s+(?:url\(\s*)?["']thoughts\.css["']/);
});
