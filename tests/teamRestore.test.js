// Feature: hallowin-arg-layer, Restore_Decision examples
// **Validates: Requirements 4.1, 4.2, 4.3, 4.6, 6.1**
import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldRestoreMira, readSavedProgress, MIRA_CARD } from "../src/game/teamRestore.js";
import { STORAGE_KEY, defaultProgress, serializeProgress } from "../src/game/progress.js";

const v5 = (patch) => serializeProgress({ ...defaultProgress(), ...patch });
// Every chapter flag set, so only endingChosen decides.
const ALL_CHAPTERS = {
  tutorialComplete: true, chapter1Complete: true, chapter2Complete: true,
  chapter3Complete: true, chapter4Complete: true, chapter5Complete: true, chapter6Complete: true,
};
const v2 = (chapter1Complete) =>
  JSON.stringify({
    version: 2, bootSeen: true, stickyDismissed: true, hintLevel: 0,
    tutorialComplete: true, chapter1Complete, chapter1HintLevel: 0, calmMode: false,
  });

test("restored when a v5 save has endingChosen A (Ending_A)", () => {
  assert.equal(shouldRestoreMira(v5({ ...ALL_CHAPTERS, endingChosen: "A" })), true);
});

test("not restored when a v5 save has endingChosen B or null", () => {
  assert.equal(shouldRestoreMira(v5({ ...ALL_CHAPTERS, endingChosen: "B" })), false);
  assert.equal(shouldRestoreMira(v5({ ...ALL_CHAPTERS, endingChosen: null })), false);
  assert.equal(shouldRestoreMira(v5({})), false);
});

test("v2 to v4 saves go through the same migration as the game, so they are not restored", () => {
  assert.equal(shouldRestoreMira(v2(true)), false);
  assert.equal(shouldRestoreMira(v2(false)), false);
  const v3 = JSON.parse(v2(true));
  Object.assign(v3, { version: 3, shownQuestIds: [] });
  assert.equal(shouldRestoreMira(JSON.stringify(v3)), false);
  const v4 = { ...v3, version: 4, chapter2Complete: true, chapter2HintLevel: 0, chapter3Complete: true, chapter3HintLevel: 0 };
  assert.equal(shouldRestoreMira(JSON.stringify(v4)), false);
});

test("v1 saves have no Ending_Choice, so they are not restored", () => {
  const v1 = JSON.stringify({ version: 1, bootSeen: true, stickyDismissed: true, hintLevel: 0, tutorialComplete: true, calmMode: false });
  assert.equal(shouldRestoreMira(v1), false);
});

test("a wrong-type or near-miss endingChosen is not restored", () => {
  const bad = JSON.parse(v5(ALL_CHAPTERS));
  for (const value of ["a", "A ", 1, true, ["A"], { A: true }]) {
    bad.endingChosen = value;
    assert.equal(shouldRestoreMira(JSON.stringify(bad)), false, `endingChosen: ${JSON.stringify(value)}`);
  }
});

test("missing or corrupt data is not restored and never throws", () => {
  const inputs = [
    null, undefined, 0, 1, true, {}, [], () => {}, Symbol("x"),
    "", " ", "{", "not json", "null", "true", "[]", "{}", '"text"', "42",
    '{"endingChosen":"A"}',
    '{"version":5,"endingChosen":"A"}',
    '{"version":99,"endingChosen":"A"}',
  ];
  for (const raw of inputs) {
    assert.doesNotThrow(() => shouldRestoreMira(raw));
    assert.equal(shouldRestoreMira(raw), false, `input: ${String(raw)}`);
  }
});

test("readSavedProgress returns the stored string under the game key", () => {
  const raw = v5({ endingChosen: "A" });
  const storage = { getItem: (key) => (key === STORAGE_KEY ? raw : null) };
  assert.equal(readSavedProgress(storage), raw);
});

test("readSavedProgress returns null for missing, broken, or throwing storage", () => {
  assert.equal(readSavedProgress(undefined), null);
  assert.equal(readSavedProgress(null), null);
  assert.equal(readSavedProgress({}), null);
  assert.equal(readSavedProgress({ getItem: () => null }), null);
  assert.equal(readSavedProgress({ getItem: () => 42 }), null);
  assert.equal(readSavedProgress({ getItem() { throw new Error("blocked"); } }), null);
});

test("readSavedProgress never writes to storage", () => {
  const calls = [];
  const storage = {
    getItem: (key) => { calls.push(["getItem", key]); return "{"; },
    setItem: (...args) => calls.push(["setItem", ...args]),
    removeItem: (...args) => calls.push(["removeItem", ...args]),
    clear: () => calls.push(["clear"]),
  };
  readSavedProgress(storage);
  assert.deepEqual(calls, [["getItem", STORAGE_KEY]]);
});

test("MIRA_CARD holds the restored name, role and avatar", () => {
  assert.equal(MIRA_CARD.name, "Mira Hale");
  assert.equal(MIRA_CARD.role, "Lead Developer, creator of HalloWin");
  assert.equal(MIRA_CARD.avatar, "assets/images/mira-avatar.svg");
  assert.ok(Object.isFrozen(MIRA_CARD));
});
