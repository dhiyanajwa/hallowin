// Unit tests for the File_Name_Glitch of src/os/fourthWall.js (task 5.7).
// Runs on the shared harness: real Scare_Gate, real renderExplorer rows,
// fake timers and a fake store.
// _Requirements: 3.1-3.11, 12.2d_
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createFourthWallHarness, START_MS } from "./fourthWallHarness.js";
import { GLITCH_NAME, GLITCH_IDLE_MS, GLITCH_DURATION_MS } from "../src/game/fourthWallRules.js";

const GLITCH_CLASS = "explorer__name--glitch";

// Fixed Explorer list: two unlocked rows around one locked row.
const FILES = Object.freeze([
  { id: "a.txt", name: "a.txt", status: "unlocked" },
  { id: "b.txt", name: "b.txt", status: "locked" },
  { id: "c.txt", name: "c.txt", status: "unlocked" },
]);
const LOCKED_ONLY = Object.freeze([
  { id: "b.txt", name: "b.txt", status: "locked" },
  { id: "d.txt", name: "d.txt", status: "unavailable" },
]);

function harness(t, options = {}) {
  const h = createFourthWallHarness({ level: 2, explorer: [...FILES], ...options });
  t.after(h.cleanup);
  return h;
}

// Every live Row_Name text, keyed by file id.
function rowNames(h) {
  const out = {};
  for (const row of h.rowElements()) out[row.dataset.fileId] = row.querySelector(".explorer__name").textContent;
  return out;
}

const REAL_NAMES = Object.freeze({ "a.txt": "a.txt", "b.txt": "b.txt", "c.txt": "c.txt" });

// Starts the glitch at Glitch_Idle_Time and returns its start record.
function startGlitch(h) {
  h.advance(GLITCH_IDLE_MS);
  const starts = h.startsOf("fileGlitch");
  assert.equal(starts.length, 1, "glitch started");
  return starts[0];
}

test("R3.1: no glitch at 2999 ms idle, glitch at 3000 ms", (t) => {
  const h = harness(t);
  h.advance(GLITCH_IDLE_MS - 1);
  assert.equal(h.startsOf("fileGlitch").length, 0);
  assert.deepEqual(rowNames(h), REAL_NAMES);
  h.advance(1);
  const [start] = h.startsOf("fileGlitch");
  assert.ok(start);
  assert.equal(start.t, START_MS + GLITCH_IDLE_MS);
  assert.equal(start.nameEl.textContent, GLITCH_NAME);
});

test("R3.1: a Player_Input restarts the 3000 ms idle count", (t) => {
  const h = harness(t);
  h.advance(2000);
  h.input("pointermove");
  h.advance(GLITCH_IDLE_MS - 1);
  assert.equal(h.startsOf("fileGlitch").length, 0);
  h.advance(1);
  assert.equal(h.startsOf("fileGlitch").length, 1);
});

test("R3.1: no glitch below Chapter_Level 2", (t) => {
  const h = harness(t, { level: 1 });
  h.advance(GLITCH_IDLE_MS * 3);
  assert.equal(h.startsOf("fileGlitch").length, 0);
  assert.equal(h.savesWith("shownScareIds").length, 0);
});

test("R3.1: no glitch with the Explorer closed; it may start once opened", (t) => {
  const h = harness(t, { explorer: false });
  h.advance(GLITCH_IDLE_MS * 2);
  assert.equal(h.startsOf("fileGlitch").length, 0);
  assert.equal(h.savesWith("shownScareIds").length, 0);
  assert.equal(h.fw.hasShown("fileGlitch"), false);

  h.openExplorer([...FILES]);
  h.input("pointermove");
  h.advance(GLITCH_IDLE_MS);
  assert.equal(h.startsOf("fileGlitch").length, 1);
});

test("R3.1: no glitch with the Explorer minimized; it may start once restored", (t) => {
  const h = harness(t);
  h.minimizeExplorer();
  h.advance(GLITCH_IDLE_MS * 2);
  assert.equal(h.startsOf("fileGlitch").length, 0);
  assert.equal(h.fw.hasShown("fileGlitch"), false);

  h.restoreExplorer();
  h.input("pointerdown");
  h.advance(GLITCH_IDLE_MS);
  assert.equal(h.startsOf("fileGlitch").length, 1);
});

test("R3.1: no glitch while the page is hidden", (t) => {
  const h = harness(t);
  h.advance(1000);
  h.hide();
  h.advance(GLITCH_IDLE_MS * 3);
  assert.equal(h.startsOf("fileGlitch").length, 0);
  assert.deepEqual(rowNames(h), REAL_NAMES);
  assert.equal(h.savesWith("shownScareIds").length, 0);

  // Becoming visible is an Idle_Reset: a full 3000 ms more is needed.
  h.show();
  h.advance(GLITCH_IDLE_MS - 1);
  assert.equal(h.startsOf("fileGlitch").length, 0);
  h.advance(1);
  assert.equal(h.startsOf("fileGlitch").length, 1);
});

test("R3.2, R3.3: Glitch_Name for 400 ms on one unlocked row, then the real name", (t) => {
  const h = harness(t);
  const start = startGlitch(h);
  assert.equal(start.fileId, "a.txt"); // random 0 picks the first unlocked row
  assert.deepEqual(rowNames(h), { ...REAL_NAMES, "a.txt": GLITCH_NAME });

  h.advance(GLITCH_DURATION_MS - 1);
  assert.equal(h.rowName("a.txt"), GLITCH_NAME);
  assert.equal(h.endsOf("fileGlitch").length, 0);

  h.advance(1);
  assert.equal(h.rowName("a.txt"), "a.txt");
  assert.deepEqual(rowNames(h), REAL_NAMES);
  const ends = h.endsOf("fileGlitch");
  assert.equal(ends.length, 1);
  assert.equal(ends[0].t, start.t + GLITCH_DURATION_MS);
  assert.equal(ends[0].text, "a.txt");
});

test("R3.2: the Random_Source picks among the unlocked rows only", (t) => {
  const h = harness(t, { random: () => 0.999999 });
  const start = startGlitch(h);
  // Two unlocked rows (a.txt, c.txt): a value near 1 picks the last one.
  assert.equal(start.fileId, "c.txt");
  assert.equal(h.rowName("b.txt"), "b.txt");
  assert.equal(h.rowName("a.txt"), "a.txt");
});

test("R3.4: the row's aria-label, attributes, focus, selection, and handlers stay unchanged", (t) => {
  const h = harness(t);
  const row = h.rowOf("a.txt");
  // Select and focus the row before the glitch, as a player would.
  row.dispatch("click");
  row.focus();
  assert.equal(row.getAttribute("aria-selected"), "true");

  const nameEl = row.querySelector(".explorer__name");
  const statusEl = row.querySelector(".explorer__status");
  const before = {
    attributes: { ...row.attributes },
    className: row.className,
    dataset: { ...row.dataset },
    tabIndex: row.tabIndex,
    listeners: Object.fromEntries(Object.entries(row.listeners).map(([k, v]) => [k, [...v]])),
    nameAttributes: { ...nameEl.attributes },
    status: statusEl.textContent,
    children: [...row.children],
    others: h.rowElements().filter((r) => r !== row).map((r) => ({ ...r.attributes })),
  };

  const start = startGlitch(h);
  assert.equal(start.row, row);
  assert.equal(nameEl.textContent, GLITCH_NAME);

  const during = {
    attributes: { ...row.attributes },
    className: row.className,
    dataset: { ...row.dataset },
    tabIndex: row.tabIndex,
    listeners: Object.fromEntries(Object.entries(row.listeners).map(([k, v]) => [k, [...v]])),
    nameAttributes: { ...nameEl.attributes },
    status: statusEl.textContent,
    children: [...row.children],
    others: h.rowElements().filter((r) => r !== row).map((r) => ({ ...r.attributes })),
  };
  assert.deepEqual(during, before);
  assert.equal(row.getAttribute("aria-label"), "a.txt, unlocked");
  assert.equal(nameEl.getAttribute("aria-hidden"), "true");
  assert.equal(h.doc.activeElement, row);
  for (const [type, fns] of Object.entries(before.listeners)) {
    fns.forEach((fn, i) => assert.equal(during.listeners[type][i], fn, type));
  }

  h.advance(GLITCH_DURATION_MS);
  assert.deepEqual({ ...row.attributes }, before.attributes);
  assert.equal(h.doc.activeElement, row);
});

test("R3.6: outside Reduced_Motion the Row_Name gets the flicker class for the glitch only", (t) => {
  const h = harness(t, { reducedMotion: false });
  const start = startGlitch(h);
  assert.equal(start.nameEl.classList.contains(GLITCH_CLASS), true);
  assert.equal(start.state.reducedMotion, false);
  // Only the Row_Name gets the class.
  assert.equal(start.row.classList.contains(GLITCH_CLASS), false);
  h.advance(GLITCH_DURATION_MS);
  assert.equal(start.nameEl.classList.contains(GLITCH_CLASS), false);
  assert.equal(start.nameEl.className, "explorer__name");
});

test("R3.7: under Reduced_Motion the text swaps instantly with no flicker class", (t) => {
  const h = harness(t, { reducedMotion: true });
  const start = startGlitch(h);
  assert.equal(start.nameEl.textContent, GLITCH_NAME);
  assert.equal(start.nameEl.classList.contains(GLITCH_CLASS), false);
  assert.equal(start.nameEl.className, "explorer__name");
  h.advance(GLITCH_DURATION_MS);
  assert.equal(start.nameEl.textContent, "a.txt");
  assert.equal(start.nameEl.className, "explorer__name");
});

test("R3.8: a re-render during the glitch shows every real name and ends the glitch early", (t) => {
  const h = harness(t);
  const start = startGlitch(h);
  h.advance(100);
  h.rerenderExplorer([...FILES]);
  // The new rows show their file names at once.
  assert.notEqual(h.rowOf("a.txt"), start.row);
  assert.deepEqual(rowNames(h), REAL_NAMES);

  // The next Player_Input sees the detached row and ends the glitch early.
  h.advance(50);
  h.input("pointermove");
  const ends = h.endsOf("fileGlitch");
  assert.equal(ends.length, 1);
  assert.equal(ends[0].t, start.t + 150);
  assert.equal(start.nameEl.textContent, "a.txt");
  assert.equal(start.nameEl.classList.contains(GLITCH_CLASS), false);

  // No later write at the old 400 ms mark, and no second glitch.
  h.advance(GLITCH_DURATION_MS + GLITCH_IDLE_MS * 2);
  assert.equal(h.endsOf("fileGlitch").length, 1);
  assert.equal(h.startsOf("fileGlitch").length, 1);
  assert.deepEqual(rowNames(h), REAL_NAMES);
});

test("R3.8: closing the Explorer during the glitch ends it early", (t) => {
  const h = harness(t);
  const start = startGlitch(h);
  h.advance(100);
  h.closeExplorer();
  assert.equal(h.getExplorer(), null);
  h.input("pointermove");
  const ends = h.endsOf("fileGlitch");
  assert.equal(ends.length, 1);
  assert.equal(ends[0].t, start.t + 100);
  assert.equal(start.nameEl.textContent, "a.txt");
  assert.equal(start.nameEl.classList.contains(GLITCH_CLASS), false);

  // Reopened rows show real names and the glitch does not repeat.
  h.openExplorer([...FILES]);
  h.input("pointermove");
  h.advance(GLITCH_IDLE_MS * 3);
  assert.deepEqual(rowNames(h), REAL_NAMES);
  assert.equal(h.startsOf("fileGlitch").length, 1);
  assert.equal(h.endsOf("fileGlitch").length, 1);
});

test("R3.9: Calm_Mode on during the glitch restores the name at once", (t) => {
  const h = harness(t);
  const start = startGlitch(h);
  h.advance(100);
  h.setCalm(true);
  assert.equal(start.nameEl.textContent, "a.txt");
  assert.equal(start.nameEl.classList.contains(GLITCH_CLASS), false);
  const ends = h.endsOf("fileGlitch");
  assert.equal(ends.length, 1);
  assert.equal(ends[0].t, start.t + 100);
  h.advance(GLITCH_DURATION_MS);
  assert.equal(h.endsOf("fileGlitch").length, 1);
});

for (const [label, open] of [
  ["a Desktop_Dialog opening", (h) => h.setDialogOpen(true)],
  ["an Ending_Sequence starting", (h) => h.setEndingActive(true)],
]) {
  test(`R3.9: ${label} during the glitch restores the name in the same call`, (t) => {
    const h = harness(t);
    const start = startGlitch(h);
    h.advance(100);
    open(h);
    assert.equal(start.nameEl.textContent, "a.txt");
    assert.equal(start.nameEl.classList.contains(GLITCH_CLASS), false);
    const ends = h.endsOf("fileGlitch");
    assert.equal(ends.length, 1);
    assert.equal(ends[0].t, start.t + 100);
    h.advance(GLITCH_DURATION_MS);
    assert.equal(h.endsOf("fileGlitch").length, 1);
  });
}

test("R3.9: destroy during the glitch restores the name and leaves no timer", (t) => {
  const h = harness(t);
  const start = startGlitch(h);
  h.advance(100);
  const savesBefore = h.records.saves.length;
  h.fw.destroy();
  assert.equal(start.nameEl.textContent, "a.txt");
  assert.equal(start.nameEl.classList.contains(GLITCH_CLASS), false);
  assert.equal(h.endsOf("fileGlitch").length, 1);
  assert.equal(h.pendingTimers(), 0);
  h.advance(GLITCH_DURATION_MS + GLITCH_IDLE_MS);
  assert.equal(h.endsOf("fileGlitch").length, 1);
  assert.equal(h.records.saves.length, savesBefore);
});

test("R1.6, R3.1: a Fourth_Wall_Block at Glitch_Idle_Time starts nothing and records nothing", (t) => {
  const h = harness(t);
  h.advance(1000);
  h.setDialogOpen(true);
  h.advance(GLITCH_IDLE_MS * 3);
  assert.equal(h.startsOf("fileGlitch").length, 0);
  assert.equal(h.fw.hasShown("fileGlitch"), false);
  assert.equal(h.savesWith("shownScareIds").length, 0);
});

test("R3.11: no unlocked row shows nothing and records nothing", (t) => {
  const h = harness(t, { explorer: [...LOCKED_ONLY] });
  h.advance(GLITCH_IDLE_MS * 2);
  assert.equal(h.startsOf("fileGlitch").length, 0);
  assert.equal(h.rowName("b.txt"), "b.txt");
  assert.equal(h.rowName("d.txt"), "d.txt");
  assert.equal(h.fw.hasShown("fileGlitch"), false);
  assert.equal(h.savesWith("shownScareIds").length, 0);
  assert.equal(h.savedProgress().shownScareIds.length, 0);

  // Nothing was recorded, so a later unlocked row may still glitch.
  h.rerenderExplorer([...FILES]);
  h.input("pointermove");
  h.advance(GLITCH_IDLE_MS);
  assert.equal(h.startsOf("fileGlitch").length, 1);
});

test("R3.10, R1.10: fileGlitch is saved once, at the start, and never repeats", (t) => {
  const h = harness(t);
  const start = startGlitch(h);
  const saves = h.savesWith("shownScareIds");
  assert.deepEqual(saves.map((s) => s.patch), [{ shownScareIds: ["fileGlitch"] }]);
  assert.equal(saves[0].ok, true);
  assert.equal(saves[0].t, start.t);
  assert.ok(saves[0].seq > start.seq);
  assert.equal(h.fw.hasShown("fileGlitch"), true);
  assert.deepEqual(h.savedProgress().shownScareIds, ["fileGlitch"]);

  // More idle periods with the Explorer visible start no second glitch.
  h.advance(GLITCH_DURATION_MS);
  for (let i = 0; i < 3; i += 1) {
    h.input("pointermove");
    h.advance(GLITCH_IDLE_MS);
  }
  h.rerenderExplorer([...FILES]);
  h.input("pointermove");
  h.advance(GLITCH_IDLE_MS);
  assert.equal(h.startsOf("fileGlitch").length, 1);
  assert.equal(h.savesWith("shownScareIds").length, 1);
});

test("R3.5: the glitch announces nothing and changes no title", (t) => {
  const h = harness(t);
  // A #live-region the Fourth_Wall could reach through the document.
  const live = h.doc.createElement("div");
  live.attributes.id = "live-region";
  h.doc.body.append(live);
  h.doc.getElementById = (id) => (id === "live-region" ? live : null);

  startGlitch(h);
  h.advance(GLITCH_DURATION_MS);
  assert.equal(live.textContent, "");
  assert.equal(live.children.length, 0);
  assert.deepEqual(h.records.titles, []);

  // The shell has no route to the Live_Region.
  const src = readFileSync(new URL("../src/os/fourthWall.js", import.meta.url), "utf8");
  const imports = [...src.matchAll(/^import\s[^;]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  assert.equal(imports.some((p) => /liveRegion/.test(p)), false);
  assert.equal(/getSharedLiveRegion|live-region/.test(src), false);
});
