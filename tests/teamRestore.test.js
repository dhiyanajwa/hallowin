// Feature: hallowin-arg-layer, Restore_Decision examples
// **Validates: Requirements 4.1, 4.2, 4.3, 4.6, 6.1**
import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldRestoreMira, readSavedProgress, MIRA_CARD } from "../src/game/teamRestore.js";
import { STORAGE_KEY, defaultProgress, serializeProgress } from "../src/game/progress.js";

const v3 = (patch) => serializeProgress({ ...defaultProgress(), ...patch });
const v2 = (chapter1Complete) =>
  JSON.stringify({
    version: 2, bootSeen: true, stickyDismissed: true, hintLevel: 0,
    tutorialComplete: true, chapter1Complete, chapter1HintLevel: 0, calmMode: false,
  });

test("restored when a v3 save has chapter1Complete true", () => {
  assert.equal(shouldRestoreMira(v3({ tutorialComplete: true, chapter1Complete: true })), true);
});

test("not restored when a v3 save has chapter1Complete false", () => {
  assert.equal(shouldRestoreMira(v3({ tutorialComplete: true, chapter1Complete: false })), false);
  assert.equal(shouldRestoreMira(v3({})), false);
});

test("v2 saves go through the same migration as the game", () => {
  assert.equal(shouldRestoreMira(v2(true)), true);
  assert.equal(shouldRestoreMira(v2(false)), false);
});

test("v1 saves have no Chapter 1, so they are not restored", () => {
  const v1 = JSON.stringify({ version: 1, bootSeen: true, stickyDismissed: true, hintLevel: 0, tutorialComplete: true, calmMode: false });
  assert.equal(shouldRestoreMira(v1), false);
});

test("a truthy non-boolean chapter1Complete is not restored", () => {
  const bad = JSON.parse(v3({}));
  bad.chapter1Complete = "true";
  assert.equal(shouldRestoreMira(JSON.stringify(bad)), false);
  bad.chapter1Complete = 1;
  assert.equal(shouldRestoreMira(JSON.stringify(bad)), false);
});

test("missing or corrupt data is not restored and never throws", () => {
  const inputs = [
    null, undefined, 0, 1, true, {}, [], () => {}, Symbol("x"),
    "", " ", "{", "not json", "null", "true", "[]", "{}", '"text"', "42",
    '{"chapter1Complete":true}',
    '{"version":3,"chapter1Complete":true}',
    '{"version":99,"chapter1Complete":true}',
  ];
  for (const raw of inputs) {
    assert.doesNotThrow(() => shouldRestoreMira(raw));
    assert.equal(shouldRestoreMira(raw), false, `input: ${String(raw)}`);
  }
});

test("readSavedProgress returns the stored string under the game key", () => {
  const raw = v3({ chapter1Complete: true });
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
