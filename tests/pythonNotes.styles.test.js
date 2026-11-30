// Feature: hallowin-python-notes, static checks on styles/pythonNotes.css.
// Reads the CSS as text, like tests/thoughts.styles.test.js, and checks font
// sizes, system font stacks, colour contrast (WCAG relative luminance), the
// focus indicator, the motion guards, and the import from styles/main.css.
// **Validates: Requirements 7.6, 8.1, 8.5, 8.6, 8.7, 12.2m**
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");

// ---- CSS helpers (copied from tests/thoughts.styles.test.js) -------------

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

// Comma-separated selector list, whitespace-normalized.
const selectorList = (selector) => selector.split(",").map((s) => s.trim().replace(/\s+/g, " "));

// Every style rule, flattened: { selectors, decls, media } (media is "" at top level).
function allRules(css) {
  const out = [];
  for (const block of parseBlocks(stripComments(css))) {
    if (block.selector.startsWith("@media")) {
      const media = block.selector.replace(/\s+/g, " ");
      for (const inner of parseBlocks(block.body)) {
        out.push({ selectors: selectorList(inner.selector), decls: declarations(inner.body), media });
      }
    } else {
      out.push({ selectors: selectorList(block.selector), decls: declarations(block.body), media: "" });
    }
  }
  return out;
}

// ---- Colour helpers (WCAG 2.x relative luminance and contrast ratio) -----

// "#rgb" or "#rrggbb" -> [r, g, b] in 0..255; null for anything else.
function parseHex(value) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!m) return null;
  const hex = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return [0, 2, 4].map((k) => parseInt(hex.slice(k, k + 2), 16));
}

function luminance([r, g, b]) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a, b) {
  const [hi, lo] = [luminance(parseHex(a)), luminance(parseHex(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// The single hex colour inside a background value (shorthand or longhand).
function hexIn(value) {
  const found = value.match(/#[0-9a-f]{3,8}\b/gi) ?? [];
  assert.equal(found.length, 1, `expected one hex colour in "${value}"`);
  assert.ok(parseHex(found[0]), `"${found[0]}" is not #rgb or #rrggbb`);
  return found[0].toLowerCase();
}

// ---- The partial under test ---------------------------------------------

const CSS = read("styles/pythonNotes.css");
const CLEAN = stripComments(CSS);
const RULES = allRules(CSS);
const TOP = RULES.filter((r) => r.media === "");

// Last top-level value of `prop` for a rule whose selector list holds `selector`.
function valueOf(selector, prop) {
  let found;
  for (const r of TOP) {
    if (r.selectors.includes(selector) && r.decls.has(prop)) found = r.decls.get(prop);
  }
  return found;
}

// First declared value of `prop` along a cascade chain (element first, then ancestors).
function resolve(chain, prop) {
  for (const selector of chain) {
    const v = valueOf(selector, prop);
    if (v !== undefined) return { selector, value: v };
  }
  assert.fail(`no ${prop} along ${chain.join(" < ")}`);
}

const textColor = (chain) => {
  const { value } = resolve(chain, "color");
  assert.ok(parseHex(value), `color "${value}" on ${chain[0]} is not a hex literal`);
  return value.toLowerCase();
};
// The nearest declared background along the chain (shorthand or longhand).
const bgColor = (chain) => {
  for (const selector of chain) {
    const v = valueOf(selector, "background") ?? valueOf(selector, "background-color");
    if (v !== undefined) return hexIn(v);
  }
  assert.fail(`no background along ${chain.join(" < ")}`);
};

// Cascade chains (element, then its ancestors) for each container.
const FOLDER = [".python-notes"];
const ROW = [".python-notes__item", ...FOLDER];
const ROW_HOVER = [".python-notes__item:hover", ...ROW];
const ROW_SELECTED = [".python-notes__item.is-selected", ...ROW];
const NOTE = [".python-note"];
const ARTICLE = [".python-note__article", ...NOTE];
const PRE = [".python-note__pre", ...ARTICLE];
const PAD = [".scratchpad"];
const BUTTON = [".python-note__try"];
const BUTTON_HOVER = [".python-note__try:hover", ...BUTTON];

// Every text and background pair the player can see. `text` is the chain for
// the colour, `bg` the chain for the background behind it.
const PAIRS = [
  { name: "folder text", text: FOLDER, bg: FOLDER },
  { name: "row text", text: ROW, bg: ROW },
  { name: "row text, hover", text: ROW, bg: ROW_HOVER },
  { name: "row text, selected", text: ROW, bg: ROW_SELECTED },
  { name: "locked row text", text: [".python-notes__item--locked", ...ROW], bg: ROW },
  { name: "locked row text, hover", text: [".python-notes__item--locked", ...ROW], bg: ROW_HOVER },
  { name: "locked row text, selected", text: [".python-notes__item--locked", ...ROW], bg: ROW_SELECTED },
  { name: "padlock", text: [".python-notes__padlock", ...ROW], bg: ROW },
  { name: "padlock, hover", text: [".python-notes__padlock", ...ROW], bg: ROW_HOVER },
  { name: "padlock, selected", text: [".python-notes__padlock", ...ROW], bg: ROW_SELECTED },
  { name: "row status", text: [".python-notes__status", ...ROW], bg: ROW },
  { name: "row status, hover", text: [".python-notes__status", ...ROW], bg: ROW_HOVER },
  { name: "row status, selected", text: [".python-notes__status", ...ROW], bg: ROW_SELECTED },
  { name: "file name", text: [".python-notes__name", ...ROW], bg: ROW },
  { name: "row title", text: [".python-notes__title", ...ROW], bg: ROW },
  { name: "note window text", text: NOTE, bg: NOTE },
  { name: "note article text", text: ARTICLE, bg: ARTICLE },
  { name: "note title", text: [".python-note__title", ...ARTICLE], bg: ARTICLE },
  { name: "note label", text: [".python-note__label", ...ARTICLE], bg: ARTICLE },
  { name: "code block", text: PRE, bg: PRE },
  { name: "example code", text: [".python-note__code", ...PRE], bg: [".python-note__code", ...PRE] },
  { name: "example output", text: [".python-note__output", ...PRE], bg: [".python-note__output", ...PRE] },
  { name: "scratchpad text", text: PAD, bg: PAD },
  { name: "Code_Box", text: [".scratchpad__code-box", ...PAD], bg: [".scratchpad__code-box", ...PAD] },
  { name: "scratchpad status", text: [".scratchpad__status", ...PAD], bg: PAD },
  { name: "Output_Area", text: [".scratchpad__output", ...PAD], bg: [".scratchpad__output", ...PAD] },
  ...[".python-note__try", ".scratchpad__run", ".scratchpad__retry"].flatMap((b) => [
    { name: `${b} button`, text: [b], bg: [b] },
    { name: `${b} button, hover`, text: [`${b}:hover`, b], bg: [`${b}:hover`, b] },
  ]),
  { name: "Run_Button, disabled", text: [".scratchpad__run:disabled", ".scratchpad__run"], bg: [".scratchpad__run:disabled", ".scratchpad__run"] },
];

// Focusable elements, with the backgrounds the ring sits on: the element's
// own background (ring overlap) and the container behind the 2px offset.
const FOCUSABLE = [
  { selector: ".python-notes__item", backgrounds: [ROW, ROW_HOVER, ROW_SELECTED, FOLDER] },
  { selector: ".python-note__article", backgrounds: [ARTICLE, NOTE] },
  { selector: ".python-note__try", backgrounds: [BUTTON, BUTTON_HOVER, NOTE] },
  { selector: ".scratchpad__code-box", backgrounds: [[".scratchpad__code-box", ...PAD], PAD] },
  { selector: ".scratchpad__run", backgrounds: [[".scratchpad__run"], [".scratchpad__run:hover", ".scratchpad__run"], PAD] },
  { selector: ".scratchpad__retry", backgrounds: [[".scratchpad__retry"], [".scratchpad__retry:hover", ".scratchpad__retry"], PAD] },
  { selector: ".scratchpad__output", backgrounds: [[".scratchpad__output", ...PAD], PAD] },
];

const MONO_FAMILIES = new Set(["ui-monospace", "menlo", "consolas", "liberation mono", "courier new", "monospace"]);
const SANS_FAMILIES = new Set(["system-ui", "-apple-system", "roboto", "helvetica neue", "arial", "sans-serif"]);
const families = (value) => value.split(",").map((f) => f.trim().replace(/^["']|["']$/g, "").toLowerCase());

// Font size in px with 1rem = 1em = 16px and 100% = 16px; NaN if unknown.
function toPx(value) {
  const m = /^([\d.]+)(rem|em|px|%)$/.exec(value.trim());
  if (!m) return NaN;
  const n = Number(m[1]);
  return { rem: n * 16, em: n * 16, px: n, "%": (n / 100) * 16 }[m[2]];
}

// ---- Helper self-checks --------------------------------------------------

test("contrast helper matches known WCAG values", () => {
  assert.equal(Math.round(contrast("#000000", "#ffffff") * 100) / 100, 21);
  assert.equal(contrast("#777", "#777"), 1);
  // #767676 on white is the classic 4.54:1 grey.
  assert.equal(Math.round(contrast("#767676", "#ffffff") * 100) / 100, 4.54);
  assert.equal(contrast("#151b2e", "#f2f5fa"), contrast("#f2f5fa", "#151b2e"));
});

test("rule parser flattens @media and splits selector lists", () => {
  const rules = allRules(".a, .b { color: #fff; }\n@media (x) { .c { top: 0; } }");
  assert.deepEqual(rules.map((r) => r.selectors), [[".a", ".b"], [".c"]]);
  assert.equal(rules[1].media, "@media (x)");
});

// ---- Font sizes (R8.5) ---------------------------------------------------

test("every font-size in styles/pythonNotes.css is at least 1rem (16px)", () => {
  const sizes = [...CLEAN.matchAll(/font-size\s*:\s*([^;}]+)[;}]/g)].map((m) => m[1].trim());
  assert.ok(sizes.length >= 15, `expected font sizes on all text, found ${sizes.length}`);
  for (const size of sizes) {
    const px = toPx(size);
    assert.ok(Number.isFinite(px), `font-size ${size} is not rem, em, px, or %`);
    assert.ok(px >= 16, `font-size ${size} is below 1rem`);
  }
  assert.equal(/\bfont\s*:/.test(CLEAN), false, "the font shorthand hides sizes from this check");
});

test("row, button, code, output, and Code_Box text each declare a size of at least 1rem", () => {
  for (const selector of [
    ".python-notes__item", ".python-notes__name", ".python-notes__status", ".python-note__label",
    ".python-note__pre", ".python-note__code", ".python-note__output", ".python-note__try",
    ".scratchpad__code-box", ".scratchpad__status", ".scratchpad__output", ".scratchpad__run",
  ]) {
    const size = valueOf(selector, "font-size");
    assert.ok(size, `${selector} declares no font-size`);
    assert.ok(toPx(size) >= 16, `${selector} font-size ${size}`);
  }
  assert.equal(valueOf(".python-note__title", "font-size"), "1.25rem");
});

// ---- Font stacks and no web font (R8.7) ----------------------------------

test("code, output, Code_Box, and file names use a system monospace stack", () => {
  for (const selector of [
    ".python-notes__name", ".python-note__pre", ".python-note__code", ".python-note__output",
    ".scratchpad__code-box", ".scratchpad__output",
  ]) {
    const value = valueOf(selector, "font-family");
    assert.ok(value, `${selector} declares no font-family`);
    const list = families(value);
    assert.equal(list[0], "ui-monospace", `${selector} should start with ui-monospace`);
    assert.equal(list.at(-1), "monospace", `${selector} should end with monospace`);
    for (const f of list) assert.ok(MONO_FAMILIES.has(f), `${selector}: ${f} is not a system monospace font`);
  }
});

test("prose and buttons use a system sans-serif stack", () => {
  for (const selector of [".python-notes", ".python-note", ".python-note__article", ".scratchpad", ".python-note__try"]) {
    const list = families(valueOf(selector, "font-family") ?? "");
    assert.equal(list[0], "system-ui", `${selector} should start with system-ui`);
    assert.equal(list.at(-1), "sans-serif", `${selector} should end with sans-serif`);
  }
});

test("every font-family is a system stack ending in a generic family", () => {
  const values = [...CLEAN.matchAll(/font-family\s*:\s*([^;}]+)[;}]/g)].map((m) => m[1].trim());
  assert.ok(values.length >= 8);
  for (const value of values) {
    const list = families(value);
    assert.ok(["monospace", "sans-serif"].includes(list.at(-1)), `"${value}" has no generic fallback`);
    for (const f of list) {
      assert.ok(MONO_FAMILIES.has(f) || SANS_FAMILIES.has(f), `${f} is not a system font`);
    }
  }
});

test("no web font: no @font-face, no @import, and no url() in the partial", () => {
  assert.equal(/@font-face/i.test(CLEAN), false);
  assert.equal(/@import/i.test(CLEAN), false);
  assert.equal(/url\s*\(/i.test(CLEAN), false);
  assert.equal(/\.(woff2?|ttf|otf|eot)\b/i.test(CLEAN), false);
});

// ---- Contrast (R8.6) -----------------------------------------------------

test("every listed text and background pair has contrast of at least 4.5:1", () => {
  for (const pair of PAIRS) {
    const fg = textColor(pair.text);
    const bg = bgColor(pair.bg);
    const ratio = contrast(fg, bg);
    assert.ok(ratio >= 4.5, `${pair.name}: ${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
  }
});

test("every rule that declares both color and background passes 4.5:1", () => {
  let checked = 0;
  for (const r of RULES) {
    const bg = r.decls.get("background") ?? r.decls.get("background-color");
    if (!r.decls.has("color") || !bg) continue;
    const ratio = contrast(r.decls.get("color"), hexIn(bg));
    assert.ok(ratio >= 4.5, `${r.selectors.join(", ")}: ${ratio.toFixed(2)}:1`);
    checked++;
  }
  assert.ok(checked >= 10, `only ${checked} rules declare both`);
});

test("every rule that declares a colour or background is covered by the pair list", () => {
  const covered = new Set(PAIRS.flatMap((p) => [resolve(p.text, "color").selector, ...p.bg]));
  for (const r of TOP) {
    if (!["color", "background", "background-color"].some((p) => r.decls.has(p))) continue;
    assert.ok(
      r.selectors.some((s) => covered.has(s)),
      `${r.selectors.join(", ")} sets a colour but no listed pair checks it`,
    );
  }
  assert.equal(RULES.some((r) => r.media && (r.decls.has("color") || r.decls.has("background"))), false,
    "media blocks change colours that the pair list does not check");
});

test("colours are hex literals, with no opacity fade on text", () => {
  for (const r of RULES) {
    if (r.decls.has("color")) assert.ok(parseHex(r.decls.get("color")), `${r.selectors[0]} color`);
    assert.equal(r.decls.has("opacity"), false, `${r.selectors[0]} uses opacity`);
  }
});

// ---- Focus indicator (R8.1, R8.6) ----------------------------------------

// The outline declared for `selector` under :focus-visible (or :focus).
function focusOutline(selector) {
  return valueOf(`${selector}:focus-visible`, "outline") ?? valueOf(`${selector}:focus`, "outline");
}

test("every focusable element has a visible outline of at least 2px", () => {
  for (const { selector } of FOCUSABLE) {
    const outline = focusOutline(selector);
    assert.ok(outline, `${selector} has no focus outline`);
    const m = /^(\d+(?:\.\d+)?)px (solid|double) (#[0-9a-f]{3,6})$/i.exec(outline);
    assert.ok(m, `${selector} outline "${outline}" is not "<n>px solid #hex"`);
    assert.ok(Number(m[1]) >= 2, `${selector} outline is thinner than 2px`);
  }
  assert.equal(/outline\s*:\s*(none|0)\b/i.test(CLEAN), false, "an outline is turned off");
});

test("the focus ring has contrast of at least 4.5:1 on every surrounding background", () => {
  for (const { selector, backgrounds } of FOCUSABLE) {
    const ring = /#[0-9a-f]{3,6}/i.exec(focusOutline(selector))[0];
    for (const chain of backgrounds) {
      const bg = bgColor(chain);
      const ratio = contrast(ring, bg);
      assert.ok(ratio >= 4.5, `${selector} ring ${ring} on ${bg} is ${ratio.toFixed(2)}:1`);
    }
  }
});

test("the focus ring passes 4.5:1 against every background in the partial", () => {
  const rings = new Set(FOCUSABLE.map(({ selector }) => /#[0-9a-f]{3,6}/i.exec(focusOutline(selector))[0].toLowerCase()));
  const backgrounds = new Set(
    RULES.flatMap((r) => ["background", "background-color"].filter((p) => r.decls.has(p)).map((p) => hexIn(r.decls.get(p)))),
  );
  assert.ok(backgrounds.size >= 6);
  for (const ring of rings) {
    for (const bg of backgrounds) {
      assert.ok(contrast(ring, bg) >= 4.5, `ring ${ring} on ${bg} is ${contrast(ring, bg).toFixed(2)}:1`);
    }
  }
});

// ---- Motion (R7.6) -------------------------------------------------------

const ROOTS = [".python-notes", ".python-note", ".scratchpad"];

// Checks that `rules` turn off animation and transition for each root and its descendants.
function assertMotionOff(rules, prefix, where) {
  for (const root of ROOTS) {
    for (const selector of [`${prefix}${root}`, `${prefix}${root} *`]) {
      const r = rules.find((x) => x.selectors.includes(selector));
      assert.ok(r, `${where}: no rule for ${selector}`);
      assert.equal(r.decls.get("animation"), "none", `${where}: ${selector} animation`);
      assert.equal(r.decls.get("transition"), "none", `${where}: ${selector} transition`);
    }
  }
}

test("Calm Mode turns off animation and transition on every Python Notes element", () => {
  assertMotionOff(TOP, ".calm-mode ", ".calm-mode");
});

test("reduced motion turns off animation and transition on every Python Notes element", () => {
  const media = RULES.filter((r) => r.media === "@media (prefers-reduced-motion: reduce)");
  assert.ok(media.length > 0, "no prefers-reduced-motion block");
  assertMotionOff(media, "", "prefers-reduced-motion");
});

test("the partial declares no animation, transition, or keyframes anywhere", () => {
  assert.equal(/@keyframes/i.test(CLEAN), false);
  for (const r of RULES) {
    for (const [prop, value] of r.decls) {
      if (/^(animation|transition)(-|$)/.test(prop)) {
        assert.equal(value, "none", `${r.selectors.join(", ")}: ${prop}: ${value}`);
      }
    }
  }
});

// ---- Import (R11.9, R12.2m) ----------------------------------------------

test("styles/main.css imports pythonNotes.css once, after thoughts.css", () => {
  const main = stripComments(read("styles/main.css"));
  const imports = [...main.matchAll(/@import\s+(?:url\(\s*)?["']([^"']+)["']/g)].map((m) => m[1]);
  assert.equal(imports.filter((f) => f === "pythonNotes.css").length, 1);
  assert.ok(imports.indexOf("pythonNotes.css") > imports.indexOf("thoughts.css"));
  assert.ok(imports.indexOf("thoughts.css") >= 0);
  // @import only works before the first style rule.
  const firstRule = main.search(/[^;]*\{/);
  assert.ok(main.indexOf("pythonNotes.css") < firstRule);
});
