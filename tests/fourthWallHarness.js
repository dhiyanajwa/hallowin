// Shared test harness for the Fourth_Wall (src/os/fourthWall.js).
// Not a test file (no .test.js suffix), so `node --test` does not run it.
//
// createFourthWallHarness(options) installs the real installFourthWall on
// tests/fakeDom.js with:
//   - a virtual clock (fake timers and a controllable Clock, ms numbers),
//   - a fake Progress_Store driven through the real updateProgress (real
//     mergeProgress semantics), with failing saves on demand,
//   - a fake visibility source, Calm_Mode, Reduced_Motion, and the
//     Fourth_Wall_Block (Desktop_Dialog open or Ending_Sequence active),
//   - a real Scare_Gate (createScareGate) installed with setScareGate, so
//     isTyping and canFire follow TYPING_WINDOW_MS on the virtual clock,
//   - a fake Explorer_Window rendered with the real renderExplorer, plus an
//     Explorer_Icon (button.desktop-icon[data-app-id="explorer"]).
//
// Options (all optional):
//   start          clock start in ms (default START_MS, 20:00 local-agnostic UTC)
//   level          initial Chapter_Level 0..6 in the stored Progress (default 0)
//   stored         extra fields of the initial stored Progress (spread last)
//   storedRaw      raw stored JSON string instead of level/stored (or null)
//   failSaves      every save throws from the start (default false)
//   hidden         initial Page_Hidden (default false)
//   calm           initial Calm_Mode (default false)
//   reducedMotion  initial Reduced_Motion (default false)
//   random         Random_Source (default () => 0)
//   explorer       true or a file list: open the Explorer before install
//   explorerIcon   add the Explorer_Icon (default true)
//   title          initial document title (default "HalloWin")
//   viewport       { width, height } of doc.defaultView (default 1280 x 800)
//   install        extra installFourthWall options, spread last
//
// Records (h.records). `seq` is one counter over every record, so it orders
// records that share a millisecond. `shell` is the index of the Fourth_Wall
// (0 at install, +1 per reload or resetGame).
//   starts   { name, t, seq, shell, state, ... } one per effect start:
//            tabTitle    the document title set to COME_BACK_TITLE
//            fileGlitch  a Row_Name text set to GLITCH_NAME (+ fileId, row, nameEl)
//            ghostCursor a .fourth-wall__ghost element appended to root (+ el, at)
//            `state` is the harness's blocking state at that moment:
//            { calm, typing, dialogOpen, endingActive, blocked, hidden, level,
//              reducedMotion }
//   ends     { name, t, seq, shell, ... } title restored from COME_BACK_TITLE,
//            Row_Name set back from GLITCH_NAME, ghost element removed
//   titles   { value, t, seq } every document title write
//   opens    { fileId, t, seq, shell, ghostPresent } every openFile call
//   saves    { patch, ok, t, seq, shell } every updateProgress call of the
//            Fourth_Wall (ok false when the store threw)
//   hooks    { name, t, seq, shell } onCameBack / onGhostCursorOpened calls
//   inputs   { type, t, seq, defaultPrevented, propagationStopped }
//   keystrokes [t]   gate.noteKeystroke() calls
//   reloads  { t, seq, from, to, reset }
//
// Clean up with h.cleanup() (destroys the Fourth_Wall, clears the Scare_Registry
// and the gate, and drops every pending timer), for example t.after(h.cleanup).

import { installFourthWall } from "../src/os/fourthWall.js";
import { createScareGate, setScareGate, clearScares } from "../src/game/scares.js";
import {
  defaultProgress,
  serializeProgress,
  resetProgressObject,
  updateProgress as realUpdateProgress,
} from "../src/game/progress.js";
import { COME_BACK_TITLE, GLITCH_NAME } from "../src/game/fourthWallRules.js";
import { listExplorerFiles, chapterLevel } from "../src/game/files.js";
import { renderExplorer } from "../src/apps/explorer.js";
import { makeDoc, keyEvent, FakeElement } from "./fakeDom.js";
import { createVirtualClock, createFakeStore, createFakeVisibility } from "./thoughtSim.js";

// 2024-10-31 20:00 UTC. Tests that care about the hour pass their own start.
export const START_MS = Date.UTC(2024, 9, 31, 20, 0, 0);

// Effect names recorded in `starts` and `ends`.
export const EFFECT_NAMES = Object.freeze(["tabTitle", "fileGlitch", "ghostCursor"]);

const GHOST_CLASS = "fourth-wall__ghost";
const CHAPTER_FLAGS = Object.freeze([
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
]);

// Fixed boxes for the fake layout (getBoundingClientRect).
const ROW_BOX = Object.freeze({ left: 300, top: 200, width: 240, height: 24, gap: 28 });
const ICON_BOX = Object.freeze({ left: 16, top: 16, width: 72, height: 80 });

function box(left, top, width, height) {
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top };
}

// Chapter flags for Chapter_Level n (chapter1..n true, the rest false).
export function levelFlags(n) {
  const out = {};
  CHAPTER_FLAGS.forEach((key, i) => {
    out[key] = i < n;
  });
  return out;
}

// Center { x, y } of an element's fake box, or null.
export function centerOf(el) {
  if (!el || typeof el.getBoundingClientRect !== "function") return null;
  const b = el.getBoundingClientRect();
  return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
}

// Copy of a save patch (arrays copied) so later changes do not leak in.
function copyPatch(patch) {
  if (patch === null || typeof patch !== "object") return patch;
  const out = {};
  for (const [k, v] of Object.entries(patch)) out[k] = Array.isArray(v) ? [...v] : v;
  return out;
}

export function createFourthWallHarness(options = {}) {
  const {
    start = START_MS,
    level = 0,
    stored = {},
    storedRaw,
    failSaves = false,
    hidden = false,
    calm = false,
    reducedMotion = false,
    random = () => 0,
    explorer: openAtStart = false,
    explorerIcon: withIcon = true,
    title = "HalloWin",
    viewport = { width: 1280, height: 800 },
    install: extraInstall = {},
  } = options;

  const clock = createVirtualClock(start);
  const initial = storedRaw !== undefined
    ? storedRaw
    : { ...defaultProgress(calm === true), ...levelFlags(level), ...stored };
  const store = createFakeStore({ initial, failing: failSaves });
  const visibility = createFakeVisibility({ hidden });

  const flags = {
    calm: calm === true,
    reducedMotion: reducedMotion === true,
    dialogOpen: false,
    endingActive: false,
  };
  let randomSource = random;
  const calmSubs = new Set();

  const records = {
    starts: [],
    ends: [],
    titles: [],
    opens: [],
    saves: [],
    hooks: [],
    inputs: [],
    keystrokes: [],
    reloads: [],
  };
  let seq = 0;
  const nextSeq = () => seq++;

  // Per-Fourth_Wall state, replaced on reload.
  let shell = -1;
  let fw = null;
  let gate = null;
  let session = null;

  // ---- fake DOM ------------------------------------------------------------

  const doc = makeDoc();
  doc.defaultView = { innerWidth: viewport.width, innerHeight: viewport.height };
  if (flags.calm) doc.documentElement.classList.add("calm-mode");
  const root = doc.createElement("div");
  root.className = "desktop-root";
  doc.body.append(root);

  // Blocking state seen by the harness at this moment.
  function blockState() {
    return {
      calm: flags.calm,
      typing: gate ? gate.isTyping() : false,
      dialogOpen: flags.dialogOpen,
      endingActive: flags.endingActive,
      blocked: flags.dialogOpen || flags.endingActive,
      hidden: visibility.isHidden(),
      level: chapterLevel(session),
      reducedMotion: flags.reducedMotion,
    };
  }

  const stamp = () => ({ t: clock.now(), seq: nextSeq(), shell });

  // Document title: every write is logged; COME_BACK_TITLE is a tabTitle start.
  let titleValue = String(title);
  Object.defineProperty(doc, "title", {
    configurable: true,
    get: () => titleValue,
    set(value) {
      const prev = titleValue;
      titleValue = String(value);
      records.titles.push({ value: titleValue, t: clock.now(), seq: nextSeq() });
      if (titleValue === COME_BACK_TITLE) {
        records.starts.push({ name: "tabTitle", ...stamp(), state: blockState() });
      } else if (prev === COME_BACK_TITLE) {
        records.ends.push({ name: "tabTitle", ...stamp(), title: titleValue });
      }
    },
  });

  // Ghost_Cursor_Element appends are ghostCursor starts; its remove is an end.
  root.appendChild = (child) => {
    const out = FakeElement.prototype.appendChild.call(root, child);
    if (child && child.classList && child.classList.contains(GHOST_CLASS)) {
      records.starts.push({
        name: "ghostCursor",
        ...stamp(),
        state: blockState(),
        el: child,
        at: ghostPositionOf(child),
      });
      child.remove = () => {
        if (child.parentNode) records.ends.push({ name: "ghostCursor", ...stamp(), el: child });
        FakeElement.prototype.remove.call(child);
      };
    }
    return out;
  };

  // ---- Explorer_Icon ---------------------------------------------------------

  let iconEl = null;
  function addExplorerIcon() {
    if (iconEl) return iconEl;
    iconEl = doc.createElement("button");
    iconEl.className = "desktop-icon";
    iconEl.dataset.appId = "explorer";
    iconEl.getBoundingClientRect = () => box(ICON_BOX.left, ICON_BOX.top, ICON_BOX.width, ICON_BOX.height);
    root.append(iconEl);
    return iconEl;
  }
  function removeExplorerIcon() {
    if (iconEl) iconEl.remove();
    iconEl = null;
  }
  if (withIcon !== false) addExplorerIcon();

  // ---- fake Explorer_Window (real renderExplorer) ----------------------------

  let explorer = null; // { winEl, api, minimized }

  // Gives each row a fake box and logs Row_Name writes (glitch start / end).
  function instrumentRows() {
    if (!explorer) return;
    rowElements().forEach((row, i) => {
      row.getBoundingClientRect = () =>
        box(ROW_BOX.left, ROW_BOX.top + i * ROW_BOX.gap, ROW_BOX.width, ROW_BOX.height);
      const nameEl = row.querySelector(".explorer__name");
      if (!nameEl || nameEl.__fwInstrumented) return;
      nameEl.__fwInstrumented = true;
      let text = nameEl.textContent;
      Object.defineProperty(nameEl, "textContent", {
        configurable: true,
        get: () => text,
        set(value) {
          const prev = text;
          text = String(value);
          const fileId = row.dataset.fileId;
          if (text === GLITCH_NAME && prev !== GLITCH_NAME) {
            records.starts.push({ name: "fileGlitch", ...stamp(), state: blockState(), fileId, row, nameEl });
          } else if (prev === GLITCH_NAME && text !== GLITCH_NAME) {
            records.ends.push({ name: "fileGlitch", ...stamp(), fileId, row, nameEl, text });
          }
        },
      });
    });
  }

  function listEl() {
    return explorer ? explorer.api.element.querySelector(".explorer__list") : null;
  }

  function rowElements() {
    const list = listEl();
    return list ? list.querySelectorAll(".explorer__item") : [];
  }

  // Opens the Explorer_Window (default files: listExplorerFiles of the session).
  function openExplorer(files) {
    if (explorer) closeExplorer();
    const winEl = doc.createElement("div");
    winEl.className = "window";
    winEl.dataset.windowId = "app:explorer";
    const content = doc.createElement("div");
    content.className = "window__content";
    winEl.append(content);
    root.append(winEl);
    const list = Array.isArray(files) ? files : listExplorerFiles(session);
    explorer = { winEl, api: renderExplorer(content, { files: list, doc }), minimized: false };
    instrumentRows();
    return explorer.api.element;
  }

  function closeExplorer() {
    if (!explorer) return;
    explorer.api.destroy();
    explorer.winEl.remove();
    explorer = null;
  }

  // Renders the rows again (new elements), as the Desktop does on a change.
  function rerenderExplorer(files) {
    if (!explorer) return;
    explorer.api.update(Array.isArray(files) ? files : listExplorerFiles(session));
    instrumentRows();
  }

  function minimizeExplorer() {
    if (explorer) explorer.minimized = true;
  }

  function restoreExplorer() {
    if (explorer) explorer.minimized = false;
  }

  // getExplorer contract of src/os/fourthWall.js: { rows, listEl } or null.
  function getExplorer() {
    if (!explorer || explorer.minimized) return null;
    const list = listEl();
    if (!list) return null;
    return { rows: rowElements(), listEl: list };
  }

  function rowOf(fileId) {
    return rowElements().find((row) => row.dataset.fileId === fileId) || null;
  }

  function rowName(fileId) {
    const row = rowOf(fileId);
    const nameEl = row ? row.querySelector(".explorer__name") : null;
    return nameEl ? nameEl.textContent : null;
  }

  // ---- Ghost_Cursor_Element ----------------------------------------------------

  function ghostPositionOf(el) {
    const value = el && el.style ? el.style.getPropertyValue("transform") : undefined;
    const m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(value || "");
    return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
  }

  function ghostElement() {
    return root.children.find((el) => el.classList.contains(GHOST_CLASS)) || null;
  }

  // ---- install / reload ----------------------------------------------------

  function install() {
    shell += 1;
    session = store.load();
    gate = createScareGate({ now: clock.now, isCalmMode: () => flags.calm });
    setScareGate(gate);
    const own = { shell };
    fw = installFourthWall({
      doc,
      root,
      getExplorer,
      openFile: (fileId) => {
        records.opens.push({ fileId, ...stamp(), ghostPresent: ghostElement() !== null });
      },
      getProgress: () => session,
      clock: clock.now,
      isHidden: visibility.isPageHidden,
      onVisibilityChange: visibility.subscribe,
      isCalmMode: () => flags.calm,
      onCalmModeChange: (fn) => {
        calmSubs.add(fn);
        return () => calmSubs.delete(fn);
      },
      isTyping: () => gate.isTyping(),
      isBlocked: () => flags.dialogOpen || flags.endingActive,
      prefersReducedMotion: () => flags.reducedMotion,
      random: () => randomSource(),
      setTimer: clock.setTimer,
      clearTimer: clock.clearTimer,
      updateProgress: (patch) => {
        const before = store.saves.length;
        const result = realUpdateProgress(patch, { load: store.load, save: store.saverFor("fourthWall") });
        const rec = store.saves[before];
        records.saves.push({ patch: copyPatch(patch), ok: Boolean(rec && rec.ok), ...stamp(), shell: own.shell });
        return result;
      },
      onCameBack: () => records.hooks.push({ name: "onCameBack", ...stamp(), shell: own.shell }),
      onGhostCursorOpened: () => records.hooks.push({ name: "onGhostCursorOpened", ...stamp(), shell: own.shell }),
      ...extraInstall,
    });
    return fw;
  }

  // Destroys the current Fourth_Wall and installs a new one from the saved
  // Progress, with a new Scare_Gate (a page reload). The fake DOM, the Explorer,
  // and the harness flags stay as they are.
  function reload({ reset = false } = {}) {
    const from = shell;
    if (fw) fw.destroy();
    if (reset) store.setRaw(resetProgressObject(store.peek()));
    install();
    records.reloads.push({ t: clock.now(), seq: nextSeq(), from, to: shell, reset });
    return fw;
  }

  // "Reset game": keep only Calm_Mode, then a new Fourth_Wall.
  function resetGame() {
    return reload({ reset: true });
  }

  // ---- controls ------------------------------------------------------------

  // Player_Input on the document. Returns the dispatched event.
  function input(type = "pointermove", props = {}) {
    const e = doc.dispatch(type, {
      type,
      propagationStopped: false,
      stopPropagation() {
        this.propagationStopped = true;
      },
      stopImmediatePropagation() {
        this.propagationStopped = true;
      },
      ...props,
    });
    records.inputs.push({
      type,
      t: clock.now(),
      seq: nextSeq(),
      defaultPrevented: e.defaultPrevented,
      propagationStopped: e.propagationStopped,
    });
    return e;
  }

  // A Code_Box keystroke: noteKeystroke on the real gate, then (by default)
  // the keydown that reaches the document as Player_Input.
  function keystroke({ dispatch = true, key = "a" } = {}) {
    gate.noteKeystroke();
    records.keystrokes.push(clock.now());
    if (dispatch) return input("keydown", keyEvent(key));
    return null;
  }

  function setCalm(on) {
    flags.calm = on === true;
    doc.documentElement.classList.toggle("calm-mode", flags.calm);
    for (const fn of [...calmSubs]) fn(flags.calm);
  }

  // Each block source change is reported to the Fourth_Wall like the Desktop
  // does, unless notify is false (a missed notification).
  function setDialogOpen(on, { notify = true } = {}) {
    flags.dialogOpen = on === true;
    if (notify && fw) fw.notifyBlockChange();
  }

  function setEndingActive(on, { notify = true } = {}) {
    flags.endingActive = on === true;
    if (notify && fw) fw.notifyBlockChange();
  }

  // Chapter_Level n in the session Progress and in the store (bypasses the
  // Fourth_Wall's save log and failing saves).
  function setLevel(n) {
    session = { ...session, ...levelFlags(n) };
    store.setRaw({ ...store.peek(), ...levelFlags(n) });
  }

  function cleanup() {
    if (fw) fw.destroy();
    clearScares();
    clock.clearAll();
    calmSubs.clear();
  }

  install();
  if (openAtStart) openExplorer(Array.isArray(openAtStart) ? openAtStart : undefined);

  return {
    doc,
    root,
    clock,
    store,
    visibility,
    records,
    get fw() {
      return fw;
    },
    get gate() {
      return gate;
    },
    get session() {
      return session;
    },
    get explorerIcon() {
      return iconEl;
    },
    now: clock.now,
    advance: (ms) => clock.advanceBy(ms),
    advanceTo: (t) => clock.advanceTo(t),
    pendingTimers: () => clock.pending(),
    input,
    keystroke,
    hide: () => visibility.set(true),
    show: () => visibility.set(false),
    setCalm,
    setReducedMotion: (on) => {
      flags.reducedMotion = on === true;
    },
    setRandom: (fn) => {
      randomSource = fn;
    },
    setDialogOpen,
    setEndingActive,
    isBlocked: () => flags.dialogOpen || flags.endingActive,
    blockState,
    setLevel,
    failSaves: (on = true) => store.setFailing(on),
    failNextSaves: (n = 1) => store.failNext(n),
    savedProgress: () => store.peek(),
    openExplorer,
    closeExplorer,
    rerenderExplorer,
    minimizeExplorer,
    restoreExplorer,
    getExplorer,
    rowOf,
    rowName,
    rowElements,
    addExplorerIcon,
    removeExplorerIcon,
    ghostElement,
    ghostPosition: () => ghostPositionOf(ghostElement()),
    startsOf: (name) => records.starts.filter((s) => s.name === name),
    endsOf: (name) => records.ends.filter((e) => e.name === name),
    savesWith: (key) => records.saves.filter((s) => s.patch && Object.prototype.hasOwnProperty.call(s.patch, key)),
    hooksOf: (name) => records.hooks.filter((h) => h.name === name),
    reload,
    resetGame,
    cleanup,
  };
}

// serializeProgress is re-exported for tests that build a stored JSON string.
export { serializeProgress };
