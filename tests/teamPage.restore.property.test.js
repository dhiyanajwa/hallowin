import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { makeDoc } from "./fakeDom.js";
import { restoreTeamPage } from "../vellum-labs/team.js";
import { shouldRestoreMira } from "../src/game/teamRestore.js";
import { STORAGE_KEY } from "../src/game/progress.js";

// Feature: hallowin-arg-layer, Property 6: For any saved value and any storage state, restoreTeamPage never throws and never writes to storage. The Blank_Card shows Mira exactly when the storage is readable and shouldRestoreMira(raw) is true; otherwise it stays blank.
// **Validates: Requirements 4.4, 4.5, 4.6**

// Builds the blank card the way team.html does.
function makePage() {
  const doc = makeDoc();
  const card = doc.createElement("li");
  card.className = "team-card team-card--blank";
  card.dataset.card = "developer";
  const avatar = doc.createElement("img");
  avatar.className = "team-card__avatar";
  avatar.src = "../assets/images/team-blank.svg";
  avatar.alt = "";
  const name = doc.createElement("h2");
  name.className = "team-card__name";
  name.hidden = true;
  const role = doc.createElement("p");
  role.className = "team-card__role";
  role.textContent = "Developer";
  card.append(avatar, name, role);
  doc.body.append(card);
  const page = { querySelector: (s) => doc.body.querySelector(s) };
  return { page, card, avatar, name, role };
}

// Valid v5 saves (any Ending_Choice, Ending_A or not), plus corrupt text and JSON.
const validV5Arb = fc.record({
  version: fc.constant(5),
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: fc.integer({ min: 0, max: 3 }),
  tutorialComplete: fc.boolean(),
  chapter1Complete: fc.boolean(),
  chapter1HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter2Complete: fc.boolean(),
  chapter2HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter3Complete: fc.boolean(),
  chapter3HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter4Complete: fc.boolean(),
  chapter4HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter5Complete: fc.boolean(),
  chapter5HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter6Complete: fc.boolean(),
  chapter6HintLevel: fc.integer({ min: 0, max: 3 }),
  endingChosen: fc.constantFrom("A", "B", null),
  shownQuestIds: fc.array(fc.string(), { maxLength: 5 }),
  calmMode: fc.boolean(),
});
// Weighted toward valid saves so the restored case runs often.
const rawArb = fc.oneof(
  { arbitrary: validV5Arb.map((s) => JSON.stringify(s)), weight: 3 },
  { arbitrary: fc.string(), weight: 1 },
  { arbitrary: fc.jsonValue().map((v) => JSON.stringify(v)), weight: 1 },
  { arbitrary: fc.constant(null), weight: 1 },
);

// readable: a normal storage. throws: getItem throws. missing: no storage at all.
const storageModeArb = fc.oneof(
  { arbitrary: fc.constant("readable"), weight: 2 },
  { arbitrary: fc.constantFrom("throws", "missing"), weight: 1 },
);

function makeStorage(mode, raw, writes) {
  if (mode === "missing") return null;
  return {
    getItem(key) {
      if (mode === "throws") throw new Error("blocked");
      return key === STORAGE_KEY ? raw : null;
    },
    setItem: (...a) => writes.push(["setItem", ...a]),
    removeItem: (...a) => writes.push(["removeItem", ...a]),
    clear: () => writes.push(["clear"]),
  };
}

test("Property 6: the card is restored exactly when the decision says so, with no writes", () => {
  fc.assert(
    fc.property(rawArb, storageModeArb, (raw, mode) => {
      const f = makePage();
      const writes = [];
      let result;
      assert.doesNotThrow(() => { result = restoreTeamPage(f.page, makeStorage(mode, raw, writes)); });
      const expected = mode === "readable" && shouldRestoreMira(raw);
      assert.equal(result, expected);
      assert.deepEqual(writes, []);
      if (expected) {
        assert.equal(f.avatar.src, "../assets/images/mira-avatar.svg");
        assert.equal(f.avatar.alt, "Mira Hale");
        assert.equal(f.name.textContent, "Mira Hale");
        assert.equal(f.name.hidden, false);
        assert.equal(f.role.textContent, "Lead Developer, creator of HalloWin");
        assert.equal(f.card.classList.contains("team-card--restored"), true);
      } else {
        assert.equal(f.avatar.src, "../assets/images/team-blank.svg");
        assert.equal(f.avatar.alt, "");
        assert.equal(f.name.textContent, "");
        assert.equal(f.name.hidden, true);
        assert.equal(f.role.textContent, "Developer");
        assert.equal(f.card.classList.contains("team-card--restored"), false);
      }
    }),
    { numRuns: 200 },
  );
});
