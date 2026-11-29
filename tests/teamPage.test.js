// Feature: hallowin-arg-layer, Restore_Effect on a fake team page
// **Validates: Requirements 4.4, 4.5, 4.6**
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDoc } from "./fakeDom.js";
import { restoreTeamPage } from "../vellum-labs/team.js";
import { STORAGE_KEY, defaultProgress, serializeProgress } from "../src/game/progress.js";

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

const storageWith = (raw, writes = []) => ({
  getItem: (key) => (key === STORAGE_KEY ? raw : null),
  setItem: (...a) => writes.push(a),
  removeItem: (...a) => writes.push(a),
});
// A valid v5 save with the given Ending_Choice.
const save = (endingChosen) =>
  serializeProgress({ ...defaultProgress(), tutorialComplete: true, chapter1Complete: true, endingChosen });

function assertBlank(f) {
  assert.equal(f.avatar.src, "../assets/images/team-blank.svg");
  assert.equal(f.avatar.alt, "");
  assert.equal(f.name.textContent, "");
  assert.equal(f.name.hidden, true);
  assert.equal(f.role.textContent, "Developer");
  assert.equal(f.card.classList.contains("team-card--restored"), false);
}

test("after Ending_A the blank card shows Mira", () => {
  const f = makePage();
  const writes = [];
  assert.equal(restoreTeamPage(f.page, storageWith(save("A"), writes)), true);
  assert.equal(f.avatar.src, "../assets/images/mira-avatar.svg");
  assert.equal(f.avatar.alt, "Mira Hale");
  assert.equal(f.name.textContent, "Mira Hale");
  assert.equal(f.name.hidden, false);
  assert.equal(f.role.textContent, "Lead Developer, creator of HalloWin");
  assert.ok(f.card.classList.contains("team-card--restored"));
  assert.deepEqual(writes, []);
});

test("without Ending_A the card stays blank", () => {
  for (const ending of ["B", null]) {
    const f = makePage();
    assert.equal(restoreTeamPage(f.page, storageWith(save(ending))), false);
    assertBlank(f);
  }
});

test("missing, corrupt or throwing storage leaves the card blank and never throws", () => {
  const storages = [
    null,
    undefined,
    {},
    storageWith(null),
    storageWith("{not json"),
    storageWith('{"chapter1Complete":true}'),
    { getItem() { throw new Error("blocked"); } },
  ];
  for (const storage of storages) {
    const f = makePage();
    assert.doesNotThrow(() => restoreTeamPage(f.page, storage));
    assertBlank(f);
  }
});

test("a page without the blank card does not throw", () => {
  const empty = { querySelector: () => null };
  assert.equal(restoreTeamPage(empty, storageWith(save("A"))), false);
  const broken = { querySelector() { throw new Error("no DOM"); } };
  assert.equal(restoreTeamPage(broken, storageWith(save("A"))), false);
});
