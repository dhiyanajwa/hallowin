// Feature: hallowin-python-notes, layout of the Python Notes windows (task 13.3).
// Opens the Notes_Folder_Window, the Note_Windows, and the Scratchpad through
// the real mountDesktop and Window_Manager on tests/fakeDom.js, with the
// viewport given as doc.defaultView.innerWidth/innerHeight, and checks each
// window lies inside the Work_Area (viewport minus the 48px Taskbar).
// The fake DOM has no layout engine, so the 1280x720 fit check computes the
// Scratchpad's needed height from values parsed out of the real CSS files
// (styles/pythonNotes.css, styles/windows.css, styles/main.css, styles/a11y.css).
// **Validates: Requirements 8.8, 8.9, 12.2n**
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mountDesktop, PYTHON_NOTES_WINDOW_SIZES } from "../src/os/desktop.js";
import { TASKBAR_HEIGHT } from "../src/os/windowModel.js";
import { defaultProgress } from "../src/game/progress.js";
import { PYTHON_NOTES } from "../src/game/pythonNotesCatalog.js";
import { makeDoc } from "./fakeDom.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (file) => readFileSync(path.join(ROOT, file), "utf8");

const VIEWPORTS = [
  [1280, 720],
  [1366, 768],
  [1600, 900],
  [1920, 1080],
];
const FOLDER_ID = "app:pythonNotes";
const SCRATCHPAD_ID = "app:scratchpad";
const NOTE1 = "01_print.txt";
const NOTE_IDS = PYTHON_NOTES.map((n) => `note:${n.fileName}`);
const OUTPUT_LINES = 4; // Requirement 8.9

// ---- Desktop fixture ---------------------------------------------------------

// Progress with the tutorial done and all six chapters solved: every Note unlocked.
function allUnlocked() {
  const p = { ...defaultProgress(), tutorialComplete: true };
  for (let n = 1; n <= 6; n++) p[`chapter${n}Complete`] = true;
  return p;
}

// Runner stub: the Scratchpad only needs a status and run().
function makeRunner() {
  return {
    status: "ready",
    onStatusChange: null,
    run: () => Promise.resolve({ stdout: "" }),
    restart: () => Promise.resolve(),
  };
}

// Mounts the real Desktop with the viewport set on doc.defaultView, so the
// Desktop's own screen reader (innerWidth/innerHeight) feeds the Window_Manager.
function mountAt(width, height) {
  const doc = makeDoc();
  doc.defaultView = {
    innerWidth: width,
    innerHeight: height,
    addEventListener() {},
    removeEventListener() {},
  };
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;
  const root = doc.createElement("div");
  let stored = allUnlocked();
  const desktop = mountDesktop(root, {
    doc,
    progress: structuredClone(stored),
    runner: makeRunner(),
    loadProgress: () => structuredClone(stored),
    saveProgress: (p) => {
      stored = structuredClone(p);
    },
    announce: () => {},
    noteKeystroke: () => {},
  });
  return { doc, desktop };
}

// Runs `fn` on a Desktop at width x height with mocked timers, then tears down.
function withDesktop(width, height, fn) {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const f = mountAt(width, height);
  try {
    fn(f);
  } finally {
    f.desktop.destroy();
    mock.timers.reset();
  }
}

const windowEl = (f, id) => f.desktop.element.querySelector(`div.window[data-window-id="${id}"]`);

// Clicks "Try it" in an open Note_Window, which opens the Scratchpad.
function tryIt(f, fileName = NOTE1) {
  const win = windowEl(f, `note:${fileName}`);
  assert.ok(win, `the Note_Window of ${fileName} is open`);
  win.querySelector("button.python-note__try").dispatch("click");
}

// Each window kind, opened on its own through its real entry point.
const KINDS = [
  { name: "Notes_Folder_Window", id: FOLDER_ID, size: PYTHON_NOTES_WINDOW_SIZES.folder, open: (f) => f.desktop.openApp("pythonNotes") },
  { name: "Note_Window", id: `note:${NOTE1}`, size: PYTHON_NOTES_WINDOW_SIZES.note, open: (f) => f.desktop.openFile(NOTE1) },
  {
    name: "Scratchpad",
    id: SCRATCHPAD_ID,
    size: PYTHON_NOTES_WINDOW_SIZES.scratchpad,
    open: (f) => {
      f.desktop.openFile(NOTE1);
      tryIt(f);
    },
  },
];

// The window's rect from the Window_Manager, checked against its inline style.
function rectOf(f, id) {
  const w = f.desktop.wm.getState().windows[id];
  assert.ok(w, `${id} is open in the Window_Manager`);
  const el = windowEl(f, id);
  assert.ok(el, `${id} has a window element`);
  assert.equal(el.style.left, `${w.x}px`, `${id} left`);
  assert.equal(el.style.top, `${w.y}px`, `${id} top`);
  assert.equal(el.style.width, `${w.w}px`, `${id} width`);
  assert.equal(el.style.height, `${w.h}px`, `${id} height`);
  assert.equal(w.minimized, false, `${id} is not minimized`);
  assert.equal(w.maximized, false, `${id} is not maximized`);
  return w;
}

// The whole window inside the Work_Area: full width, height minus the Taskbar.
function assertInWorkArea(rect, width, height, label) {
  const areaH = height - TASKBAR_HEIGHT;
  const where = `${label} at ${width}x${height}: ${JSON.stringify({ x: rect.x, y: rect.y, w: rect.w, h: rect.h })}`;
  assert.ok(rect.x >= 0 && rect.y >= 0, `${where} starts inside the Work_Area`);
  assert.ok(rect.x + rect.w <= width, `${where} right edge <= ${width}`);
  assert.ok(rect.y + rect.h <= areaH, `${where} bottom edge <= ${areaH}`);
}

// ---- Minimal CSS reader ------------------------------------------------------

const ROOT_FONT_PX = 16;

// Every `selector { declarations }` rule of a file, comments removed. Rules
// inside @media blocks are read too; the selectors used here are not in any.
function parseRules(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [];
  for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = m[1].split(",").map((s) => s.trim().replace(/\s+/g, " "));
    const decls = {};
    for (const part of m[2].split(";")) {
      const i = part.indexOf(":");
      if (i < 0) continue;
      decls[part.slice(0, i).trim()] = part.slice(i + 1).trim();
    }
    rules.push({ selectors, decls });
  }
  return rules;
}

// Merged declarations of every rule listing `selector` exactly (later wins).
function declsOf(rules, selector) {
  const out = {};
  let found = false;
  for (const r of rules) {
    if (r.selectors.includes(selector)) {
      Object.assign(out, r.decls);
      found = true;
    }
  }
  assert.ok(found, `a CSS rule for "${selector}" exists`);
  return out;
}

// A length in px: px, rem (root 16px), em (element font size), or 0.
function px(value, fontPx) {
  const v = String(value).trim();
  if (v === "0") return 0;
  const m = /^(-?[\d.]+)(px|rem|em)$/.exec(v);
  assert.ok(m, `"${v}" is a px, rem, or em length`);
  const n = Number(m[1]);
  if (m[2] === "px") return n;
  if (m[2] === "rem") return n * ROOT_FONT_PX;
  return n * fontPx;
}

// Top plus bottom of a 1 to 4 value box shorthand (padding or margin).
function vertical(shorthand, fontPx) {
  if (shorthand === undefined) return 0;
  const parts = shorthand.split(/\s+/);
  const top = px(parts[0], fontPx);
  const bottom = px(parts.length >= 3 ? parts[2] : parts[0], fontPx);
  return top + bottom;
}

// Top plus bottom border width of a `border` shorthand ("1px solid #...").
function borderVertical(border, fontPx) {
  if (border === undefined || border === "none" || border === "0") return 0;
  return 2 * px(border.split(/\s+/)[0], fontPx);
}

// Font size in px, from the first of `chain` that declares it (inheritance).
function fontOf(chain) {
  for (const d of chain) if (d["font-size"] !== undefined) return px(d["font-size"], ROOT_FONT_PX);
  return ROOT_FONT_PX;
}

// Line height in px: a unitless factor or a length, inherited along `chain`.
function lineHeightOf(chain, fontPx) {
  for (const d of chain) {
    const v = d["line-height"];
    if (v === undefined) continue;
    return /^[\d.]+$/.test(v) ? Number(v) * fontPx : px(v, fontPx);
  }
  assert.fail("a line-height is declared");
}

// Border-box height of a box: its fixed `height` when declared, otherwise
// padding + border + `contentPx`; never below `min-height`. Margins added.
function outerHeight(d, fontPx, contentPx) {
  const pad = vertical(d.padding, fontPx);
  const border = borderVertical(d.border, fontPx);
  const natural = d.height !== undefined ? px(d.height, fontPx) : pad + border + contentPx;
  const min = d["min-height"] !== undefined ? px(d["min-height"], fontPx) : 0;
  return Math.max(natural, min) + vertical(d.margin, fontPx);
}

function loadRules() {
  return {
    main: parseRules(read("styles/main.css")),
    a11y: parseRules(read("styles/a11y.css")),
    windows: parseRules(read("styles/windows.css")),
    notes: parseRules(read("styles/pythonNotes.css")),
  };
}

// ---- Work_Area: each window kind alone, every viewport (R8.8) ----------------

for (const [width, height] of VIEWPORTS) {
  for (const kind of KINDS) {
    test(`the ${kind.name} opens inside the Work_Area at ${width}x${height}`, () => {
      withDesktop(width, height, (f) => {
        kind.open(f);
        const rect = rectOf(f, kind.id);
        assertInWorkArea(rect, width, height, kind.name);
        // The default size fits, so the Window_Manager keeps it unclamped.
        assert.deepEqual({ w: rect.w, h: rect.h }, { ...kind.size }, `${kind.name} keeps its default size`);
        // Maximize fills exactly the Work_Area the Window_Manager sees, which
        // proves it reads this viewport and not the 1280x720 fallback.
        f.desktop.wm.toggleMaximize(kind.id);
        const max = f.desktop.wm.getState().windows[kind.id];
        assert.deepEqual(
          { x: max.x, y: max.y, w: max.w, h: max.h },
          { x: 0, y: 0, w: width, h: height - TASKBAR_HEIGHT },
          `${kind.name} maximizes to the Work_Area`
        );
      });
    });
  }
}

// ---- Work_Area: all windows at once, with cascade offsets (R8.8) -------------

test("the Notes_Folder_Window, a Note_Window, and the Scratchpad open together inside the Work_Area at 1280x720", () => {
  withDesktop(1280, 720, (f) => {
    f.desktop.openApp("pythonNotes");
    f.desktop.openFile(NOTE1);
    tryIt(f);
    const ids = [FOLDER_ID, `note:${NOTE1}`, SCRATCHPAD_ID];
    const rects = ids.map((id) => rectOf(f, id));
    rects.forEach((rect, i) => assertInWorkArea(rect, 1280, 720, ids[i]));
    // Cascade: each later window is offset from the earlier ones.
    const corners = new Set(rects.map((r) => `${r.x},${r.y}`));
    assert.equal(corners.size, ids.length, "each window has its own cascade position");
  });
});

for (const [width, height] of VIEWPORTS) {
  test(`the folder, all seven Note_Windows, and the Scratchpad stay inside the Work_Area at ${width}x${height}`, () => {
    withDesktop(width, height, (f) => {
      f.desktop.openApp("pythonNotes");
      for (const note of PYTHON_NOTES) f.desktop.openFile(note.fileName);
      tryIt(f, PYTHON_NOTES[PYTHON_NOTES.length - 1].fileName);
      const ids = [FOLDER_ID, ...NOTE_IDS, SCRATCHPAD_ID];
      assert.deepEqual(Object.keys(f.desktop.wm.getState().windows).sort(), [...ids].sort());
      for (const id of ids) assertInWorkArea(rectOf(f, id), width, height, id);
    });
  });
}

// ---- The Scratchpad content fits at 1280x720 (R8.9) --------------------------

test("the window CSS makes the inline window rect the whole border box, and the windows layer stops above the Taskbar", () => {
  const { main, windows } = loadRules();
  const desktop = parseRules(read("styles/desktop.css"));
  assert.equal(declsOf(main, "*")["box-sizing"], "border-box", "every element uses border-box sizing");
  for (const sel of [".window", ".window__titlebar", ".window__content"]) {
    assert.equal(declsOf(windows, sel)["box-sizing"], undefined, `${sel} keeps border-box sizing`);
  }
  const layer = declsOf(desktop, ".desktop__windows");
  assert.equal(px(layer.top, ROOT_FONT_PX), 0);
  assert.equal(px(layer.left, ROOT_FONT_PX), 0);
  assert.equal(px(layer.bottom, ROOT_FONT_PX), TASKBAR_HEIGHT, "the windows layer ends at the Taskbar");
});

test("at 1280x720 the Scratchpad shows the Code_Box, Run_Button, status line, and four Output_Area lines without scrolling", () => {
  withDesktop(1280, 720, (f) => {
    KINDS[2].open(f);
    const rect = rectOf(f, SCRATCHPAD_ID);
    assertInWorkArea(rect, 1280, 720, "Scratchpad");

    // The real Scratchpad DOM: these four parts, in this order, in one column.
    const win = windowEl(f, SCRATCHPAD_ID);
    const content = win.querySelector("div.window__content");
    const pad = content.children[0];
    assert.equal(content.children.length, 1);
    assert.equal(pad.className, "scratchpad");
    assert.deepEqual(
      pad.children.map((c) => `${c.tagName.toLowerCase()}.${c.className}`),
      ["textarea.scratchpad__code-box", "div.scratchpad__controls", "p.scratchpad__status", "pre.scratchpad__output"]
    );
    const buttons = pad.children[1].children;
    assert.deepEqual(buttons.map((b) => b.className), ["scratchpad__run"], "the controls row holds the Run_Button");

    const { main, a11y, windows, notes } = loadRules();
    assert.equal(declsOf(a11y, "html")["font-size"], "100%", "the root font size is 16px");
    const body = declsOf(main, "body");

    // Window chrome: border, title bar, content padding (styles/windows.css).
    const winD = declsOf(windows, ".window");
    const titleD = declsOf(windows, ".window__titlebar");
    const titleTextD = declsOf(windows, ".window__title");
    const btnD = declsOf(windows, ".window__btn");
    const contentD = declsOf(windows, ".window__content");
    const winFont = fontOf([winD]);
    const btnFont = fontOf([btnD, titleD, winD]);
    const btnH = outerHeight(btnD, btnFont, lineHeightOf([btnD, body], btnFont));
    const titleFont = fontOf([titleTextD, titleD, winD]);
    const titleLine = lineHeightOf([titleTextD, titleD, winD, body], titleFont);
    const titlebarH = outerHeight(titleD, fontOf([titleD, winD]), Math.max(btnH, titleLine));
    const chrome = borderVertical(winD.border, winFont) + titlebarH + vertical(contentD.padding, fontOf([contentD, winD]));
    const available = rect.h - chrome;

    // Scratchpad column (styles/pythonNotes.css).
    const padD = declsOf(notes, ".scratchpad");
    assert.equal(padD.display, "flex");
    assert.equal(padD["flex-direction"], "column");
    assert.equal(padD.height, "100%", "the Scratchpad fills the window content");
    const padFont = fontOf([padD]);
    const gap = px(padD.gap, padFont);

    const codeD = declsOf(notes, ".scratchpad__code-box");
    const codeFont = fontOf([codeD, padD]);
    const codeH = outerHeight(codeD, codeFont, 0);

    const controlsD = declsOf(notes, ".scratchpad__controls");
    const runD = declsOf(notes, ".scratchpad__run");
    const runFont = fontOf([runD, controlsD, padD]);
    const runH = outerHeight(runD, runFont, lineHeightOf([runD, controlsD, padD], runFont));
    const controlsH = outerHeight(controlsD, fontOf([controlsD, padD]), runH);

    const statusD = declsOf(notes, ".scratchpad__status");
    const statusFont = fontOf([statusD, padD]);
    const statusH = outerHeight(statusD, statusFont, lineHeightOf([statusD, padD], statusFont));

    const outD = declsOf(notes, ".scratchpad__output");
    const outFont = fontOf([outD, padD]);
    const outH = outerHeight(outD, outFont, OUTPUT_LINES * lineHeightOf([outD, padD], outFont));

    const parts = [codeH, controlsH, statusH, outH];
    const needed = parts.reduce((a, b) => a + b, 0) + gap * (parts.length - 1) + vertical(padD.padding, padFont);
    const detail = JSON.stringify({ windowH: rect.h, chrome, available, codeH, controlsH, statusH, outH, gap, needed });
    assert.ok(codeH > 0 && runH > 0 && statusH > 0 && outH > 0, `every part has a height: ${detail}`);
    assert.ok(needed <= available, `the Scratchpad parts fit inside the window: ${detail}`);

    // Long content scrolls inside the window, never the page (R8.9).
    assert.equal(outD.overflow, "auto", "the Output_Area scrolls long output");
    assert.equal(codeD.overflow, "auto", "the Code_Box scrolls long code");
    assert.equal(contentD.overflow, "auto", "the window content scrolls inside the window");
    assert.equal(winD.overflow, "hidden", "nothing spills out of the window");
  });
});
