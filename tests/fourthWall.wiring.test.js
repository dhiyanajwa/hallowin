// Feature: hallowin-fourth-wall, installation and wiring (task 7.10).
// Runtime: the real mountDesktop on tests/fakeDom.js with mocked timers and
// Date. Without `fourthWall: true` the Desktop adds no listener, timer,
// element, title change, save, hook call, or request, compared with a Desktop
// that gets none of the new options; a `fourthWall: true` control proves each
// probe can see the Fourth_Wall.
// Static: the src/main.js options and hooks, its unchanged imports and
// bindings, the import rules of design.md "Import rules preserved", the
// unchanged src/game/scares.js exports, and no new app, Desktop icon, Taskbar
// pin, Start_Menu entry, Story_File, quest, or Note.
// **Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5, 9.11, 11.8, 12.2j**
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mountDesktop, DESKTOP_ICONS } from "../src/os/desktop.js";
import { PINNED_APPS, recommendedFiles } from "../src/os/startMenu.js";
import { defaultProgress } from "../src/game/progress.js";
import { createScareGate, setScareGate, clearScares } from "../src/game/scares.js";
import { FILES, LATE_FILES, THOUGHTS_FILE, listExplorerFiles, listStoryFiles } from "../src/game/files.js";
import { QUEST_IDS } from "../src/game/quests.js";
import { PYTHON_NOTES, NOTE_FILE_NAMES } from "../src/game/pythonNotesCatalog.js";
import { makeDoc } from "./fakeDom.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (file) => readFileSync(path.join(ROOT, file), "utf8");

const MAIN = "src/main.js";
const DESKTOP = "src/os/desktop.js";
const FOURTH_WALL = "src/os/fourthWall.js";
const RULES = "src/game/fourthWallRules.js";
const PROGRESS = "src/game/progress.js";
const SCARES = "src/game/scares.js";
const BUBBLE = "src/os/thoughtBubble.js";
const NOTIFIER = "src/os/questNotifier.js";

// ---- Runtime: no Fourth_Wall without the opt-in (R9.1, R9.2) -----------------

// Player_Input event types of R1.7, plus the visibility event.
const PLAYER_INPUT = ["keydown", "pointerdown", "pointermove", "mousedown", "mousemove", "wheel", "touchstart"];
const WATCHED_TYPES = [...PLAYER_INPUT, "visibilitychange"];
const GHOST_CLASS = "fourth-wall__ghost";
const COME_BACK_TITLE = "come back...";
const START = new Date(2024, 9, 31, 1, 0, 0).getTime(); // 01:00 local: inside the Late_Night_Window
const TWO_DAYS = 2 * 24 * 60 * 60 * 1000; // longer than the Absence_Threshold
const SCREEN = Object.freeze({ width: 1280, height: 720 });
const RUNNER = Object.freeze({
  status: "ready",
  run: () => Promise.resolve({ stdout: "" }),
  restart: () => Promise.resolve(),
});

// Every existing callback option the Desktop may call in the scenario.
const HOOKS = [
  "onDesktopShown", "onAppOpened", "onDiaryOpenedAfterSolve", "onFileOpenedAfterSolve",
  "onDialogOpen", "onDialogClose", "onCountdownEnded", "onEndingChosen",
  "requestWallpaperScare", "requestCorvinMessage", "requestCorvinSecond",
];

// Chapter_Level 4 (every Fourth_Wall_Scare may start) with a Previous_Seen_At
// two days back (the Came_Back hook would fire).
function progressAt4() {
  const p = { ...defaultProgress(), tutorialComplete: true, lastSeenAt: START - TWO_DAYS };
  for (let n = 1; n <= 4; n++) p[`chapter${n}Complete`] = true;
  return p;
}

// The new options of this feature, except the opt-in itself. Each logs its call.
function newOptions(log) {
  return {
    requestLateNightMessage: () => log.push(["requestLateNightMessage"]),
    onCameBack: () => log.push(["onCameBack"]),
    onGhostCursorOpened: () => log.push(["onGhostCursorOpened"]),
    isTyping: () => false,
    isCalmMode: () => false,
  };
}

// A plain copy of an element tree: tag, classes, attributes, text, and state.
function treeOf(el) {
  return {
    tag: el.tagName,
    cls: el.className,
    attrs: { ...el.attributes },
    data: { ...el.dataset },
    text: el.children.length === 0 ? el.textContent : null,
    hidden: el.hidden,
    children: el.children.map(treeOf),
  };
}

const hasClass = (name) => (e) => String(e.className || "").split(/\s+/).includes(name);

// Advances the mocked clock in 100 ms steps, so timers that a timer callback
// schedules inside the advanced span also run.
function advance(ms) {
  for (let left = ms; left > 0; left -= 100) mock.timers.tick(Math.min(100, left));
}

// Mounts a real Desktop with `extra` options and runs one fixed scenario:
// Desktop_Shown_Event, Explorer open, idle past the Glitch_Idle_Time and the
// Ghost_Idle_Time, a hidden and a visible transition, Player_Input, and the
// two public Fourth_Wall methods. Returns everything observable.
function observe(makeExtra) {
  mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: START });
  const timerCalls = [];
  const mockedTimeout = globalThis.setTimeout;
  const mockedInterval = globalThis.setInterval;
  globalThis.setTimeout = (fn, ms, ...rest) => {
    timerCalls.push(["setTimeout", ms]);
    return mockedTimeout(fn, ms, ...rest);
  };
  globalThis.setInterval = (fn, ms, ...rest) => {
    timerCalls.push(["setInterval", ms]);
    return mockedInterval(fn, ms, ...rest);
  };
  const prevDocument = globalThis.document;
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  doc.visibilityState = "visible";
  let title = "HalloWin";
  const titleWrites = [];
  Object.defineProperty(doc, "title", {
    configurable: true,
    get: () => title,
    set(value) {
      title = String(value);
      titleWrites.push(title);
    },
  });
  const docListeners = [];
  const addListener = doc.addEventListener;
  doc.addEventListener = function (type, fn, options) {
    docListeners.push(type);
    return addListener.call(this, type, fn, options);
  };
  globalThis.document = doc;
  setScareGate(createScareGate({ isCalmMode: () => false }));

  const root = doc.createElement("div");
  doc.body.appendChild(root);
  const log = [];
  const saves = [];
  const hooks = {};
  for (const name of HOOKS) hooks[name] = (...args) => log.push([name, ...args]);
  const progress = progressAt4();
  let stored = structuredClone(progress);
  const checkpoints = [];
  let desktop = null;

  const checkpoint = (label) => {
    checkpoints.push({
      label,
      tree: treeOf(root),
      ghost: root.descendants().some(hasClass(GHOST_CLASS)),
      title: doc.title,
      windows: Object.keys(desktop.wm.getState().windows),
      listeners: WATCHED_TYPES.map((type) => [type, doc.listenerCount(type)]),
    });
  };
  const setHidden = (hidden) => {
    doc.visibilityState = hidden ? "hidden" : "visible";
    doc.dispatch("visibilitychange", { type: "visibilitychange" });
  };

  try {
    desktop = mountDesktop(root, {
      doc,
      progress: structuredClone(progress),
      runner: RUNNER,
      screen: () => SCREEN,
      loadProgress: () => structuredClone(stored),
      saveProgress: (p) => {
        saves.push(structuredClone(p));
        stored = structuredClone(p);
      },
      announce: () => {},
      playSuccessChime: () => {},
      noteKeystroke: () => {},
      onReset: () => {},
      now: () => new Date(Date.now()),
      ...hooks,
      ...makeExtra(log),
    });
    // A usable box for the Explorer_Icon, so a Ghost_Cursor could find its target.
    const icon = desktop.element.querySelector('div.desktop-icon[data-app-id="explorer"]');
    assert.ok(icon, "the Explorer_Icon exists");
    icon.getBoundingClientRect = () => ({ left: 16, top: 16, width: 72, height: 80 });
    checkpoint("mounted");
    desktop.markShown();
    checkpoint("shown");
    desktop.openApp("explorer");
    advance(3000); // Glitch_Idle_Time
    checkpoint("glitch idle");
    advance(17000); // Ghost_Idle_Time
    checkpoint("ghost idle");
    advance(2600); // past the Drift_Time + Ghost_Pause
    checkpoint("ghost done");
    setHidden(true);
    checkpoint("hidden");
    setHidden(false);
    checkpoint("visible");
    for (const type of ["pointermove", "keydown", "wheel"]) doc.dispatch(type, { type, key: "a" });
    desktop.recordLateNightShown();
    const lateNightBlocked = desktop.isLateNightBlocked();
    advance(30000);
    checkpoint("later");
    desktop.destroy();
    return {
      docListeners,
      timerCalls,
      titleWrites,
      saves,
      log,
      checkpoints,
      lateNightBlocked,
      finalTitle: doc.title,
      rootChildren: root.children.length,
    };
  } finally {
    if (desktop) desktop.destroy();
    clearScares();
    globalThis.setTimeout = mockedTimeout;
    globalThis.setInterval = mockedInterval;
    mock.timers.reset();
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
  }
}

test("a Desktop without the opt-in behaves exactly like one with none of the new options", () => {
  const baseline = observe(() => ({}));
  const variants = {
    "fourthWall absent": (log) => newOptions(log),
    "fourthWall: undefined": (log) => ({ ...newOptions(log), fourthWall: undefined }),
    "fourthWall: false": (log) => ({ ...newOptions(log), fourthWall: false }),
    'fourthWall: "true"': (log) => ({ ...newOptions(log), fourthWall: "true" }),
    "fourthWall: 1": (log) => ({ ...newOptions(log), fourthWall: 1 }),
    "fourthWall: {}": (log) => ({ ...newOptions(log), fourthWall: {} }),
  };
  for (const [label, makeExtra] of Object.entries(variants)) {
    assert.deepEqual(observe(makeExtra), baseline, label);
  }
});

test("without the opt-in: no listener, timer, element, title change, save, hook call, or request", () => {
  const out = observe((log) => newOptions(log));
  // No Player_Input or visibility listener on the document.
  assert.deepEqual(out.docListeners.filter((type) => WATCHED_TYPES.includes(type)), []);
  for (const cp of out.checkpoints) {
    assert.deepEqual(cp.listeners, WATCHED_TYPES.map((type) => [type, 0]), cp.label);
    assert.equal(cp.ghost, false, `no Ghost_Cursor_Element at ${cp.label}`);
    assert.equal(cp.title, "HalloWin", `title unchanged at ${cp.label}`);
  }
  // No idle timer of the Fourth_Wall.
  assert.ok(!out.timerCalls.some(([, ms]) => ms === 3000 || ms === 20000), JSON.stringify(out.timerCalls));
  assert.deepEqual(out.titleWrites, []);
  assert.equal(out.finalTitle, "HalloWin");
  assert.deepEqual(out.saves, []);
  // Only the existing hooks fire; no request and no new hook.
  assert.deepEqual(out.log, [["onDesktopShown"], ["onAppOpened", "explorer"]]);
  // The Explorer rows keep their real names; note.txt was never opened.
  const later = out.checkpoints.find((cp) => cp.label === "later");
  assert.deepEqual(later.windows, ["app:explorer"]);
  assert.equal(out.lateNightBlocked, false);
  assert.equal(out.rootChildren, 0);
});

test("control: with fourthWall: true the same probes see the Fourth_Wall", () => {
  const out = observe((log) => ({ ...newOptions(log), fourthWall: true }));
  for (const type of WATCHED_TYPES) assert.ok(out.docListeners.includes(type), `${type} listener`);
  const ms = out.timerCalls.map(([, d]) => d);
  assert.ok(ms.includes(3000) && ms.includes(20000), "idle timers");
  assert.ok(out.titleWrites.includes(COME_BACK_TITLE), "title change while hidden");
  assert.ok(out.saves.length > 0, "the install-time save");
  const names = out.log.map(([name]) => name);
  for (const name of ["onCameBack", "requestLateNightMessage", "onGhostCursorOpened"]) {
    assert.ok(names.includes(name), `${name} called`);
  }
  assert.ok(out.checkpoints.find((cp) => cp.label === "ghost idle").ghost, "the Ghost_Cursor_Element");
  assert.equal(out.finalTitle, "HalloWin");
  for (const [type, count] of out.checkpoints.at(-1).listeners) assert.ok(count > 0, type);
});

// ---- Import parser (copy of tests/thoughts.wiring.test.js) ---------------------

const REGEX_AFTER_WORDS = new Set([
  "return", "typeof", "case", "do", "else", "in", "of", "new", "delete",
  "void", "throw", "instanceof", "yield", "await",
]);
const REGEX_AFTER_CHARS = "(,=:[!&|?{};+-*%<>~^";

// Blanks comments and the contents of strings, templates and regex literals,
// keeping quotes, newlines, and the length of `src`.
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
      prevChar = ")"; prevWord = "";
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

function readLiteral(src, masked, q) {
  const close = masked.indexOf(masked[q], q + 1);
  if (close === -1) return null;
  return { value: src.slice(q + 1, close), end: close + 1 };
}

// Every static import, side-effect import, `export ... from`, and dynamic import().
function findImports(src) {
  const masked = maskSource(src);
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

function resolveSpecifier(fromFile, specifier) {
  if (specifier === null) return null;
  if (!specifier.startsWith(".") && !specifier.startsWith("/")) return specifier;
  return path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), specifier));
}

function importsOf(file) {
  return findImports(read(file)).map((entry) => ({ ...entry, resolved: resolveSpecifier(file, entry.specifier) }));
}

function resolvedSet(file) {
  return [...new Set(importsOf(file).map((e) => e.resolved))].sort();
}

// Every file under `dir` with the extension (all files when null), repo-relative posix paths.
function listFilesUnder(dir, ext = null) {
  const files = [];
  for (const entry of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) files.push(...listFilesUnder(rel, ext));
    else if (entry.isFile() && (ext === null || entry.name.endsWith(ext))) files.push(rel);
  }
  return files.sort();
}

// Source from the bracket at `open` to its match, matched on the masked text.
function balancedFrom(src, masked, open) {
  const pairs = { "(": ")", "{": "}", "[": "]" };
  const stack = [];
  for (let i = open; i < masked.length; i++) {
    const c = masked[i];
    if (pairs[c]) stack.push(pairs[c]);
    else if (c === ")" || c === "}" || c === "]") {
      assert.equal(c, stack.pop(), `unbalanced bracket at ${i}`);
      if (stack.length === 0) return src.slice(open, i + 1);
    }
  }
  assert.fail(`no matching bracket for position ${open}`);
}

// Source of the block that starts at the first `open` bracket after `marker`.
function blockAfter(src, marker, open = "{") {
  const masked = maskSource(src);
  const at = masked.indexOf(marker);
  assert.ok(at >= 0, `missing ${JSON.stringify(marker)}`);
  const start = masked.indexOf(open, at);
  assert.ok(start >= 0, `no ${open} after ${JSON.stringify(marker)}`);
  return balancedFrom(src, masked, start);
}

// Source of the value of property `name:` in an object literal; asserts it occurs once.
function propertyValue(objectSrc, name) {
  const masked = maskSource(objectSrc);
  const re = new RegExp(`(?<![\\w$.])${name}\\s*:`, "g");
  const hits = [...masked.matchAll(re)];
  assert.equal(hits.length, 1, `property ${name} occurs once`);
  const m = hits[0];
  let depth = 0;
  for (let i = m.index + m[0].length; i < masked.length; i++) {
    const c = masked[i];
    if (c === "(" || c === "{" || c === "[") depth++;
    else if (c === ")" || c === "}" || c === "]") {
      if (depth === 0) return objectSrc.slice(m.index + m[0].length, i).trim();
      depth--;
    } else if (c === "," && depth === 0) {
      return objectSrc.slice(m.index + m[0].length, i).trim();
    }
  }
  return objectSrc.slice(m.index + m[0].length).trim();
}

// Argument text of every `fn(...)` call in `src` (word-bounded, outside comments).
function callArgs(src, fn) {
  const masked = maskSource(src);
  const out = [];
  for (const m of masked.matchAll(new RegExp(`(?<![\\w$.])${fn}\\s*\\(`, "g"))) {
    const open = m.index + m[0].length - 1;
    out.push(balancedFrom(src, masked, open).slice(1, -1).trim());
  }
  return out;
}

// Imports as [specifier, sorted bindings], exported names, and dynamic import count
// (the approach of tests/pythonNotes.wiring.test.js).
function moduleShape(file) {
  const src = read(file);
  const imports = [];
  for (const m of src.matchAll(/^\s*import\s+([^'"]*?)\s*from\s*['"]([^'"]+)['"]/gm)) {
    const bindings = m[1].replace(/[{}]/g, " ").split(",").map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
    imports.push([m[2], bindings.sort()]);
  }
  for (const m of src.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)) imports.push([m[1], []]);
  const exports = [];
  for (const m of src.matchAll(/^\s*export\s+(?:async\s+)?(?:const|let|var|class|function\*?)\s*([\w$]+)/gm)) exports.push(m[1]);
  for (const m of src.matchAll(/^\s*export\s*\{([^}]*)\}/gm)) {
    exports.push(...m[1].split(",").map((s) => s.trim()).filter(Boolean));
  }
  if (/^\s*export\s+default\b/m.test(src)) exports.push("default");
  if (/^\s*export\s*\*/m.test(src)) exports.push("*");
  const dynamic = (src.match(/(?<![\w$.])import\s*\(/g) || []).length;
  return { imports, exports: exports.sort(), dynamic };
}

// ---- src/main.js wiring (R9.3, R9.4, R9.11, R12.2j) ----------------------------

const MAIN_SRC = read(MAIN);
const DESKTOP_OPTIONS = blockAfter(MAIN_SRC, "mountRealDesktop(parent,");
const ATMOSPHERE_OPTIONS = blockAfter(MAIN_SRC, "installAtmosphere(", "(");

test("src/main.js passes fourthWall: true and requestLateNightMessage to the Desktop", () => {
  assert.equal(propertyValue(DESKTOP_OPTIONS, "fourthWall"), "true");
  assert.match(
    propertyValue(DESKTOP_OPTIONS, "requestLateNightMessage"),
    /^\(\)\s*=>\s*atmosphere\s*&&\s*atmosphere\.requestLateNightMessage\(\)$/
  );
});

test("src/main.js passes onLateNightShown and isLateNightBlocked to the Atmosphere", () => {
  assert.match(propertyValue(ATMOSPHERE_OPTIONS, "onLateNightShown"), /^\(\)\s*=>\s*desktop\.recordLateNightShown\(\)$/);
  assert.match(propertyValue(ATMOSPHERE_OPTIONS, "isLateNightBlocked"), /^\(\)\s*=>\s*desktop\.isLateNightBlocked\(\)$/);
});

test("onCameBack and onGhostCursorOpened forward only to think(", () => {
  for (const [name, type] of [["onCameBack", "cameBack"], ["onGhostCursorOpened", "ghostCursorOpened"]]) {
    const body = propertyValue(DESKTOP_OPTIONS, name);
    assert.match(body, new RegExp(`^\\(\\)\\s*=>\\s*think\\(\\{\\s*type:\\s*'${type}'\\s*\\}\\)$`), name);
    assert.equal(callArgs(body, "think").length, 1, `${name} calls think( once`);
    assert.equal(callArgs(body, "notify").length, 0, `${name} does not call notify(`);
  }
});

test("the desktop.destroy wrapper keeps its call order (R9.11)", () => {
  const wrapper = blockAfter(MAIN_SRC, "desktop.destroy = () =>");
  const order = ["thoughts.destroy()", "quests.destroy()", "atmosphere.destroy()", "destroyDesktop()"]
    .map((call) => wrapper.indexOf(call));
  for (const at of order) assert.ok(at >= 0);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

test("src/main.js keeps its import statements", () => {
  assert.deepEqual(moduleShape(MAIN), {
    imports: [
      ["./os/controls.js", ["initCalmMode", "isCalmMode", "mountControls", "onCalmModeChange", "unmountControls"]],
      ["./game/scares.js", ["createScareGate", "setScareGate"]],
      ["./game/pythonRunner.js", ["PythonRunner"]],
      ["./game/liveRegion.js", ["getSharedLiveRegion"]],
      ["./game/progress.js", ["loadProgress"]],
      ["./os/boot.js", ["showBootScreen"]],
      ["./os/lockscreen.js", ["mountLockScreen"]],
      ["./apps/notes.js", ["showStickyNote"]],
      ["./chapters/tutorial.js", ["connectHints", "connectRunner", "showTutorialProblem"]],
      ["./os/successTransition.js", ["runSuccessTransition"]],
      ["./os/desktop.js", ["mountDesktop as mountRealDesktop"]],
      ["./os/atmosphere.js", ["installAtmosphere"]],
      ["./os/questNotifier.js", ["installQuestNotifier"]],
      ["./os/thoughtBubble.js", ["installThoughtBubble"]],
      ["./game/devConsole.js", ["logConsoleMessage"]],
    ],
    exports: [],
    dynamic: 0,
  });
  // The full parser agrees: fifteen static imports, nothing else.
  const found = findImports(MAIN_SRC);
  assert.equal(found.length, 15);
  assert.ok(found.every((e) => e.kind === "import"));
  const resolved = resolvedSet(MAIN);
  assert.ok(!resolved.includes(FOURTH_WALL) && !resolved.includes(RULES));
});

test("src/main.js keeps its bindings", () => {
  const masked = maskSource(MAIN_SRC);
  const decl = /^(?:const|let|var|function\*?|class|async\s+function)\s+([\w$]+)/gm;
  assert.deepEqual([...masked.matchAll(decl)].map((m) => m[1]), [
    "root", "live", "announce", "gate", "runner", "visibilitySource", "teardown",
    "resetToBoot", "mountDesktop", "mountScreenControls", "showDesktop", "showBoot",
    "showLock", "start",
  ]);
  const body = maskSource(blockAfter(MAIN_SRC, "function mountDesktop(parent)"));
  const inner = /^ {2}(?:const|let|var|function)\s+([\w$]+)/gm;
  assert.deepEqual([...body.matchAll(inner)].map((m) => m[1]), [
    "atmosphere", "quests", "thoughts", "notify", "think", "desktop", "destroyDesktop",
  ]);
});

// ---- Import rules (R9.5, design.md "Import rules preserved") ----------------------

test("src/os/fourthWall.js is imported only by src/os/desktop.js, once", () => {
  const importers = [];
  for (const file of listFilesUnder("src", ".js")) {
    for (const entry of importsOf(file)) {
      const hit = entry.resolved === FOURTH_WALL || (entry.resolved === null && /fourthWall/.test(entry.expr));
      if (hit) { importers.push(file); break; }
    }
  }
  assert.deepEqual(importers, [DESKTOP]);
  assert.equal(importsOf(DESKTOP).filter((e) => e.resolved === FOURTH_WALL).length, 1);
  assert.ok(!read("index.html").includes("fourthWall"), "index.html loads no Fourth_Wall module");
});

test("src/os/fourthWall.js imports neither thoughtBubble.js nor questNotifier.js", () => {
  const resolved = resolvedSet(FOURTH_WALL);
  assert.ok(!resolved.includes(BUBBLE));
  assert.ok(!resolved.includes(NOTIFIER));
  assert.deepEqual(resolved, [RULES, PROGRESS, SCARES].sort());
});

test("src/game/fourthWallRules.js imports only ./progress.js", () => {
  const entries = importsOf(RULES);
  assert.ok(entries.length > 0);
  for (const e of entries) assert.equal(e.specifier, "./progress.js");
  assert.deepEqual(resolvedSet(RULES), [PROGRESS]);
});

test("src/game/scares.js keeps its exports and imports nothing", async () => {
  const expected = ["TYPING_WINDOW_MS", "clearScares", "createScareGate", "fireScare", "registerScare", "setScareGate"];
  assert.deepEqual(moduleShape(SCARES), { imports: [], exports: expected, dynamic: 0 });
  assert.deepEqual(importsOf(SCARES), []);
  const mod = await import("../src/game/scares.js");
  assert.deepEqual(Object.keys(mod).sort(), expected);
});

// ---- No new app, icon, pin, Start_Menu entry, Story_File, quest, or Note (R11.8) ----

const EXISTING_APP_IDS = ["explorer", "notes", "recycle", "pythonNotes"];
const EXISTING_START_FILES = ["note.txt", "mira_diary.txt", "messages.db", "contacts.zip"];
const EXISTING_STORY_FILES = [
  "mira_diary.txt", "messages.db", "contacts.zip", "note.txt",
  "Private/", "door_log.csv", "trace.exe", "send_evidence.exe",
];
const EXISTING_EXPLORER_FILES = [
  "mira_diary.txt", "messages.db", "contacts.zip", "note.txt", "thoughts.txt",
  "Private/", "door_log.csv", "trace.exe", "send_evidence.exe",
];
const EXISTING_QUEST_IDS = [
  "find-diary", "learn-print", "diary-unlocked", "messages-db", "find-diary-reminder",
  "messages-unlocked", "contacts-zip", "contacts-unlocked", "private-folder", "private-unlocked",
  "door-log", "door-log-unlocked", "trace-exe", "countdown-ended", "trace-unlocked", "send-evidence",
  "note-print", "note-variables", "note-slicing", "note-lists", "note-loops", "note-if-else", "note-functions",
];
const EXISTING_NOTE_IDS = ["print", "variables", "slicing", "lists", "loops", "if-else", "functions"];
const EXISTING_NOTE_FILES = [
  "01_print.txt", "02_variables.txt", "03_slicing.txt", "04_lists.txt",
  "05_loops.txt", "06_if_else.txt", "07_functions.txt",
];
const EXISTING_APP_MODULES = [
  "src/apps/.gitkeep", "src/apps/contacts.js", "src/apps/explorer.js",
  "src/apps/notes.js", "src/apps/pythonEditor.js", "src/apps/pythonNotes.js",
];

// Progress at Chapter_Level 6 after Ending_A: every Story_File is listed.
function progressAt6() {
  const p = { ...defaultProgress(), tutorialComplete: true, endingChosen: "A" };
  for (let n = 1; n <= 6; n++) p[`chapter${n}Complete`] = true;
  return p;
}

test("the app, Story_File, quest, and Note catalogs are the existing ones", () => {
  assert.deepEqual(PINNED_APPS.map((a) => a.id), EXISTING_APP_IDS);
  assert.equal(DESKTOP_ICONS, PINNED_APPS);
  assert.deepEqual(recommendedFiles([]).map((f) => f.id), EXISTING_START_FILES);
  assert.deepEqual([...FILES, ...LATE_FILES].map((f) => f.id), EXISTING_STORY_FILES);
  assert.equal(THOUGHTS_FILE.id, "thoughts.txt");
  assert.deepEqual(listStoryFiles(progressAt6()).map((f) => f.id), EXISTING_STORY_FILES);
  assert.deepEqual(listExplorerFiles(progressAt6()).map((f) => f.id), EXISTING_EXPLORER_FILES);
  assert.deepEqual([...QUEST_IDS], EXISTING_QUEST_IDS);
  assert.deepEqual(PYTHON_NOTES.map((n) => n.id), EXISTING_NOTE_IDS);
  assert.deepEqual([...NOTE_FILE_NAMES], EXISTING_NOTE_FILES);
  assert.deepEqual(listFilesUnder("src/apps"), EXISTING_APP_MODULES);
});

test("a Desktop with fourthWall: true shows only the existing icons, pins, Start_Menu entries, and Explorer rows", () => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: START });
  const prevDocument = globalThis.document;
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;
  setScareGate(createScareGate({ isCalmMode: () => false }));
  const root = doc.createElement("div");
  const progress = progressAt6();
  let stored = structuredClone(progress);
  const desktop = mountDesktop(root, {
    doc,
    progress: structuredClone(progress),
    runner: RUNNER,
    screen: () => SCREEN,
    loadProgress: () => structuredClone(stored),
    saveProgress: (p) => {
      stored = structuredClone(p);
    },
    now: () => new Date(Date.now()),
    fourthWall: true,
    requestLateNightMessage: () => {},
  });
  try {
    desktop.markShown();
    const el = desktop.element;
    assert.deepEqual(el.querySelectorAll(".desktop-icon").map((i) => i.dataset.appId), EXISTING_APP_IDS);
    assert.deepEqual(el.querySelectorAll(".taskbar__app").map((b) => b.dataset.appId), EXISTING_APP_IDS);
    assert.deepEqual(el.querySelectorAll(".start-menu__app").map((b) => b.dataset.appId), EXISTING_APP_IDS);
    assert.deepEqual(el.querySelectorAll(".start-menu__file").map((b) => b.dataset.fileId), EXISTING_START_FILES);
    desktop.openApp("explorer");
    const rows = el.querySelectorAll(".explorer__item").map((r) => r.dataset.fileId);
    assert.deepEqual(rows, EXISTING_EXPLORER_FILES);
    mock.timers.tick(60000); // idle past every Fourth_Wall timer
    assert.deepEqual(el.querySelectorAll(".desktop-icon").map((i) => i.dataset.appId), EXISTING_APP_IDS);
    assert.deepEqual(el.querySelectorAll(".taskbar__app").map((b) => b.dataset.appId), EXISTING_APP_IDS);
  } finally {
    desktop.destroy();
    clearScares();
    mock.timers.reset();
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
  }
});
