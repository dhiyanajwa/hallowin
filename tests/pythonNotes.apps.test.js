// App list tests for the Python Notes app (task 9.5, R3.1 to R3.5, R3.14, R12.2h):
// the four Pinned_Apps, the fourth Desktop icon, Taskbar button, and Start_Menu
// button with the inline SVG icon, the unchanged Recommended list and
// File_Explorer files, and the Notes_Folder_Window open-and-focus behavior.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { PINNED_APPS, createPythonNotesIcon } from "../src/os/startMenu.js";
import { mountDesktop, DESKTOP_ICONS } from "../src/os/desktop.js";
import { listExplorerFiles } from "../src/game/files.js";
import { NOTE_FILE_NAMES } from "../src/game/pythonNotesCatalog.js";
import { renderPythonNotes } from "../src/apps/pythonNotes.js";
import { defaultProgress } from "../src/game/progress.js";
import { applyCalmMode } from "../src/os/controls.js";
import { makeDoc, keyEvent } from "./fakeDom.js";

const FLAGS = [
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
];

// Progress at Chapter_Level 0 to 6, with the tutorial done.
function progressAt(level) {
  const p = { ...defaultProgress(), tutorialComplete: true };
  FLAGS.forEach((key, i) => (p[key] = level >= i + 1));
  return p;
}

const WINDOW_ID = "app:pythonNotes";
const RECOMMENDED = ["note.txt", "mira_diary.txt", "messages.db", "contacts.zip"];
// The nine Explorer_Files in order (as in tests/thoughts.file.test.js).
const EXPLORER_IDS = [
  "mira_diary.txt", "messages.db", "contacts.zip", "note.txt", "thoughts.txt",
  "Private/", "door_log.csv", "trace.exe", "send_evidence.exe",
];

// Mounts a Desktop with a logged onAppOpened hook, a spy around the real
// Notes_Folder_Window renderer, and a runner that is never used.
function fixture({ progress = progressAt(0) } = {}) {
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;
  const root = doc.createElement("div");
  const opened = [];
  const folderRenders = [];
  const desktop = mountDesktop(root, {
    doc,
    progress: structuredClone(progress),
    runner: { run: async () => ({ kind: "not-ready" }), restart() {}, preload() {} },
    loadProgress: () => structuredClone(progress),
    saveProgress: () => {},
    screen: () => ({ width: 1280, height: 720 }),
    renderers: {
      pythonNotes: (el, ctx) => {
        folderRenders.push(ctx);
        return renderPythonNotes(el, ctx);
      },
    },
    onAppOpened: (id) => opened.push(id),
  });
  const el = desktop.element;
  return { doc, desktop, el, opened, folderRenders };
}

const withDesktop = (opts, fn) => () => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const f = fixture(opts);
  try {
    fn(f);
  } finally {
    f.desktop.destroy();
    applyCalmMode(false);
    mock.timers.reset();
  }
};

const state = (f) => f.desktop.wm.getState();
const windowIds = (f) => Object.keys(state(f).windows);
const windowEl = (f, id) => f.el.querySelector(`div.window[data-window-id="${id}"]`);
const desktopIcons = (f) => f.el.querySelectorAll(".desktop-icon");
const taskbarApps = (f) => f.el.querySelectorAll("button.taskbar__app");
const startApps = (f) => f.el.querySelectorAll("button.start-menu__app");
const startFiles = (f) => f.el.querySelectorAll("button.start-menu__file").map((b) => b.dataset.fileId);
const explorerRows = (f) => f.el.querySelectorAll("div.explorer__item");

// Accessible name: aria-label, else the text of the parts not hidden from assistive tech.
function textOf(el) {
  if (el.getAttribute("aria-hidden") === "true") return "";
  if (el.children.length === 0) return el.textContent;
  return el.children.map(textOf).join("");
}
function accName(el) {
  return el.getAttribute("aria-label") ?? textOf(el).trim();
}

const isSvg = (e) => e.tagName.toLowerCase() === "svg";

// One inline SVG marked aria-hidden="true", built from shapes, with no image
// element and no file reference (R3.3).
function assertInlineSvgIcon(el, where) {
  const all = el.descendants();
  const svgs = all.filter(isSvg);
  assert.equal(svgs.length, 1, `${where}: one inline SVG`);
  assert.equal(svgs[0].getAttribute("aria-hidden"), "true", `${where}: SVG is aria-hidden`);
  assert.ok(svgs[0].children.length > 0, `${where}: SVG has shapes`);
  for (const e of all) {
    assert.notEqual(e.tagName, "IMG", `${where}: no img`);
    assert.notEqual(e.tagName.toLowerCase(), "image", `${where}: no SVG image`);
    assert.equal(e.getAttribute("src"), null, `${where}: no src`);
    assert.equal(e.getAttribute("href"), null, `${where}: no href`);
  }
}

// ---- Pinned_Apps -------------------------------------------------------------

test("PINNED_APPS lists File Explorer, Notes, Recycle Bin, Python Notes with the three existing entries unchanged", () => {
  assert.deepEqual(PINNED_APPS.map((a) => a.id), ["explorer", "notes", "recycle", "pythonNotes"]);
  assert.deepEqual(PINNED_APPS.slice(0, 3).map((a) => ({ ...a })), [
    { id: "explorer", label: "File Explorer", glyph: "\u{1F4C1}" },
    { id: "notes", label: "Notes", glyph: "\u{1F4DD}" },
    { id: "recycle", label: "Recycle Bin", glyph: "\u{1F5D1}" },
  ]);
  const app = PINNED_APPS[3];
  assert.equal(app.label, "Python Notes");
  assert.equal(app.svgIcon, createPythonNotesIcon);
  assert.ok(Object.isFrozen(PINNED_APPS));
  for (const entry of PINNED_APPS) assert.ok(Object.isFrozen(entry), entry.id);
  assert.equal(DESKTOP_ICONS, PINNED_APPS);
});

test("createPythonNotesIcon builds an aria-hidden inline SVG with no image or file reference", () => {
  const doc = makeDoc();
  const host = doc.createElement("span");
  host.append(createPythonNotesIcon(doc));
  assertInlineSvgIcon(host, "icon");
  // A fresh element on every call, so each slot owns its icon.
  assert.notEqual(createPythonNotesIcon(doc), createPythonNotesIcon(doc));
});

// ---- The three entry points render the fourth entry ------------------------------

test(
  "the fourth Desktop icon is Python Notes with the inline SVG; the other three keep their glyphs",
  withDesktop({}, (f) => {
    const icons = desktopIcons(f);
    assert.deepEqual(icons.map((i) => i.dataset.appId), ["explorer", "notes", "recycle", "pythonNotes"]);
    const icon = icons[3];
    assert.equal(accName(icon), "Python Notes");
    assert.equal(icon.querySelector(".desktop-icon__label").textContent, "Python Notes");
    const glyph = icon.querySelector(".desktop-icon__glyph");
    assert.equal(glyph.getAttribute("aria-hidden"), "true");
    assertInlineSvgIcon(icon, "Desktop icon");
    icons.slice(0, 3).forEach((other, i) => {
      assert.equal(other.descendants().filter(isSvg).length, 0, other.dataset.appId);
      assert.equal(other.querySelector(".desktop-icon__glyph").textContent, PINNED_APPS[i].glyph);
    });
  })
);

test(
  "the fourth Taskbar app button is named Python Notes with the inline SVG; the other three keep their glyphs",
  withDesktop({}, (f) => {
    const buttons = taskbarApps(f);
    assert.deepEqual(buttons.map((b) => b.dataset.appId), ["explorer", "notes", "recycle", "pythonNotes"]);
    assert.equal(accName(buttons[3]), "Python Notes");
    assertInlineSvgIcon(buttons[3], "Taskbar button");
    buttons.slice(0, 3).forEach((other, i) => {
      assert.equal(other.descendants().filter(isSvg).length, 0, other.dataset.appId);
      assert.equal(other.textContent, PINNED_APPS[i].glyph);
      assert.equal(accName(other), PINNED_APPS[i].label);
    });
  })
);

test(
  "the fourth Start_Menu Pinned_Apps button is named Python Notes with the inline SVG; the other three keep their glyphs",
  withDesktop({}, (f) => {
    const buttons = startApps(f);
    assert.deepEqual(buttons.map((b) => b.dataset.appId), ["explorer", "notes", "recycle", "pythonNotes"]);
    assert.equal(accName(buttons[3]), "Python Notes");
    assert.equal(buttons[3].querySelector(".start-menu__glyph").getAttribute("aria-hidden"), "true");
    assertInlineSvgIcon(buttons[3], "Start_Menu button");
    buttons.slice(0, 3).forEach((other, i) => {
      assert.equal(other.descendants().filter(isSvg).length, 0, other.dataset.appId);
      assert.equal(other.querySelector(".start-menu__glyph").textContent, PINNED_APPS[i].glyph);
      assert.equal(accName(other), PINNED_APPS[i].label);
    });
  })
);

// ---- Unchanged lists ---------------------------------------------------------------

for (const level of [0, 3, 6]) {
  test(
    `the Start_Menu Recommended list stays note.txt, mira_diary.txt, messages.db, contacts.zip at Chapter_Level ${level}`,
    withDesktop({ progress: progressAt(level) }, (f) => {
      assert.deepEqual(startFiles(f), RECOMMENDED);
      f.desktop.openApp("pythonNotes");
      f.desktop.refreshFileStates(progressAt(6));
      assert.deepEqual(startFiles(f), RECOMMENDED);
    })
  );
}

const isPythonNotesEntry = (id) => id === "pythonNotes" || NOTE_FILE_NAMES.includes(id);

test("listExplorerFiles keeps its nine files and lists no Python Notes entry at every Chapter_Level", () => {
  for (let level = 0; level <= 6; level++) {
    const files = listExplorerFiles(progressAt(level));
    assert.deepEqual(files.map((x) => x.id), EXPLORER_IDS, `level ${level}`);
    for (const file of files) {
      assert.ok(!isPythonNotesEntry(file.id), file.id);
      assert.notEqual(file.name, "Python Notes");
    }
  }
});

test(
  "the File_Explorer and Recycle Bin windows list no Python Notes entry, also with the Notes_Folder_Window open",
  withDesktop({ progress: progressAt(6) }, (f) => {
    f.desktop.openApp("pythonNotes");
    f.desktop.openApp("explorer");
    const rows = explorerRows(f);
    assert.deepEqual(rows.map((r) => r.dataset.fileId), EXPLORER_IDS);
    for (const row of rows) {
      assert.ok(!isPythonNotesEntry(row.dataset.fileId), row.dataset.fileId);
      assert.ok(!row.descendants().some((e) => /Python Notes/.test(e.textContent)), row.dataset.fileId);
    }
    f.desktop.refreshFileStates(progressAt(6));
    assert.deepEqual(explorerRows(f).map((r) => r.dataset.fileId), EXPLORER_IDS);

    f.desktop.openApp("recycle");
    const bin = windowEl(f, "app:recycle");
    assert.equal(bin.querySelectorAll("div.explorer__item").length, 0);
    assert.ok(!bin.descendants().some((e) => /Python Notes/.test(e.textContent)));
  })
);

// ---- Open and focus from each entry point -----------------------------------------

const ENTRY_POINTS = {
  "Desktop icon double click": (f) => desktopIcons(f)[3].dispatch("dblclick"),
  "Desktop icon Enter": (f) => desktopIcons(f)[3].dispatch("keydown", keyEvent("Enter")),
  "Taskbar button": (f) => taskbarApps(f)[3].dispatch("click"),
  "Start_Menu button": (f) => {
    f.el.querySelector(".taskbar__start").dispatch("click");
    assert.equal(f.el.querySelector(".start-menu").hidden, false, "menu open");
    startApps(f)[3].dispatch("click");
    assert.equal(f.el.querySelector(".start-menu").hidden, true, "menu closed");
  },
};

for (const [name, activate] of Object.entries(ENTRY_POINTS)) {
  test(
    `${name} opens the Notes_Folder_Window once and focuses it on a second open`,
    withDesktop({}, (f) => {
      activate(f);
      assert.deepEqual(windowIds(f), [WINDOW_ID]);
      assert.equal(state(f).windows[WINDOW_ID].title, "Python Notes");
      assert.equal(state(f).focusedId, WINDOW_ID);
      assert.deepEqual(f.opened, ["pythonNotes"]);
      assert.equal(f.folderRenders.length, 1);
      const win = windowEl(f, WINDOW_ID);
      const list = win.querySelector("div.python-notes__list");
      assert.equal(list.getAttribute("aria-label"), "Python Notes");
      assert.equal(win.querySelectorAll("div.python-notes__item").length, 7);
      assert.equal(f.el.querySelectorAll(`button.taskbar__task[data-window-id="${WINDOW_ID}"]`).length, 1);

      f.desktop.openApp("explorer");
      assert.equal(state(f).focusedId, "app:explorer");

      activate(f);
      const s = state(f);
      assert.equal(s.focusedId, WINDOW_ID);
      assert.equal(s.order[s.order.length - 1], WINDOW_ID);
      assert.deepEqual(windowIds(f).sort(), ["app:explorer", WINDOW_ID].sort());
      assert.deepEqual(f.opened, ["pythonNotes", "explorer"], "a re-focus is not a new open");
      assert.equal(f.folderRenders.length, 1, "focused, not rendered again");
      assert.equal(windowEl(f, WINDOW_ID).querySelector("div.python-notes__list"), list);
      assert.equal(f.el.querySelectorAll(`button.taskbar__task[data-window-id="${WINDOW_ID}"]`).length, 1);
    })
  );
}

test(
  "the three entry points share one Notes_Folder_Window",
  withDesktop({}, (f) => {
    for (const activate of Object.values(ENTRY_POINTS)) {
      activate(f);
      f.desktop.openApp("notes");
      activate(f);
      assert.equal(state(f).focusedId, WINDOW_ID);
    }
    assert.deepEqual(windowIds(f).sort(), ["app:notes", WINDOW_ID].sort());
    assert.deepEqual(f.opened, ["pythonNotes", "notes"]);
    assert.equal(f.folderRenders.length, 1);
  })
);
