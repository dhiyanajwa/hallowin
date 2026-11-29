// Feature: hallowin-chapters-4-6-ending, team page restore after Ending A
// **Validates: Requirements 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 20.2**
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDoc } from "./fakeDom.js";
import { MIRA_CARD, shouldRestoreMira } from "../src/game/teamRestore.js";
import { restoreTeamPage } from "../vellum-labs/team.js";
import { STORAGE_KEY, defaultProgress, deserializeProgress, serializeProgress } from "../src/game/progress.js";

const DANIEL_ROLE = "Senior Developer, creator of HalloWin";

// Every chapter flag true, so only endingChosen decides.
const allChapters = {
  tutorialComplete: true,
  chapter1Complete: true,
  chapter2Complete: true,
  chapter3Complete: true,
  chapter4Complete: true,
  chapter5Complete: true,
  chapter6Complete: true,
};
const v5Save = (endingChosen, flags = allChapters) =>
  serializeProgress({ ...defaultProgress(), ...flags, endingChosen });

// Valid legacy saves of versions 1 to 4, each with every flag it knows set to true.
const v1 = { version: 1, bootSeen: true, stickyDismissed: true, hintLevel: 3, tutorialComplete: true, calmMode: false };
const v2 = { ...v1, version: 2, chapter1Complete: true, chapter1HintLevel: 3 };
const v3 = { ...v2, version: 3, shownQuestIds: [] };
const v4 = { ...v3, version: 4, chapter2Complete: true, chapter2HintLevel: 3, chapter3Complete: true, chapter3HintLevel: 3 };
const LEGACY = { 1: v1, 2: v2, 3: v3, 4: v4 };

// Builds one card the way team.html does. Parts can be left out.
function makeCard(doc, key, { cls = "team-card", src, alt, name, nameHidden = false, role, withRole = true }) {
  const card = doc.createElement("li");
  card.className = cls;
  card.dataset.card = key;
  const avatar = doc.createElement("img");
  avatar.className = "team-card__avatar";
  avatar.src = src;
  avatar.alt = alt;
  const nameEl = doc.createElement("h2");
  nameEl.className = "team-card__name";
  nameEl.textContent = name;
  nameEl.hidden = nameHidden;
  card.append(avatar, nameEl);
  let roleEl = null;
  if (withRole) {
    roleEl = doc.createElement("p");
    roleEl.className = "team-card__role";
    roleEl.textContent = role;
    card.append(roleEl);
  }
  doc.body.append(card);
  return { card, avatar, name: nameEl, role: roleEl };
}

// Fake team page. daniel: "full", "noRole", or "none".
function makePage(daniel = "full") {
  const doc = makeDoc();
  const d =
    daniel === "none"
      ? null
      : makeCard(doc, "daniel", {
          src: "../assets/images/team-daniel.svg",
          alt: "Daniel Corvin",
          name: "Daniel Corvin",
          role: DANIEL_ROLE,
          withRole: daniel === "full",
        });
  const mira = makeCard(doc, "developer", {
    cls: "team-card team-card--blank",
    src: "../assets/images/team-blank.svg",
    alt: "",
    name: "",
    nameHidden: true,
    role: "Developer",
  });
  const page = { querySelector: (s) => doc.body.querySelector(s) };
  return { page, mira, daniel: d };
}

// Storage that serves `raw` and records every write attempt.
function storageWith(raw) {
  const writes = [];
  return {
    writes,
    getItem: (key) => (key === STORAGE_KEY ? raw : null),
    setItem: (...a) => writes.push(["setItem", ...a]),
    removeItem: (...a) => writes.push(["removeItem", ...a]),
    clear: () => writes.push(["clear"]),
  };
}

function assertMiraRestored(m) {
  assert.equal(m.avatar.src, `../${MIRA_CARD.avatar}`);
  assert.equal(m.avatar.src, "../assets/images/mira-avatar.svg");
  assert.equal(m.avatar.alt, MIRA_CARD.alt);
  assert.equal(m.avatar.alt, "Mira Hale");
  assert.equal(m.name.textContent, MIRA_CARD.name);
  assert.equal(m.name.textContent, "Mira Hale");
  assert.equal(m.name.hidden, false);
  assert.equal(m.role.textContent, MIRA_CARD.role);
  assert.equal(m.role.textContent, "Lead Developer, creator of HalloWin");
  assert.ok(m.card.classList.contains("team-card--restored"));
}

function assertMiraBlank(m) {
  assert.equal(m.avatar.src, "../assets/images/team-blank.svg");
  assert.equal(m.avatar.alt, "");
  assert.equal(m.name.textContent, "");
  assert.equal(m.name.hidden, true);
  assert.equal(m.role.textContent, "Developer");
  assert.equal(m.card.classList.contains("team-card--restored"), false);
}

// Daniel's card apart from the role text never changes.
function assertDanielRest(d) {
  assert.equal(d.avatar.src, "../assets/images/team-daniel.svg");
  assert.equal(d.avatar.alt, "Daniel Corvin");
  assert.equal(d.name.textContent, "Daniel Corvin");
  assert.equal(d.card.classList.contains("team-card--restored"), false);
}

test("shouldRestoreMira is true for a version 5 save with endingChosen A", () => {
  assert.equal(shouldRestoreMira(v5Save("A")), true);
  assert.equal(shouldRestoreMira(v5Save("A", {})), true);
});

test("shouldRestoreMira is false for version 5 saves with B or null, even with every chapter done", () => {
  assert.equal(shouldRestoreMira(v5Save("B")), false);
  assert.equal(shouldRestoreMira(v5Save(null)), false);
});

test("shouldRestoreMira is false for every valid version 1 to 4 save", () => {
  for (const [version, save] of Object.entries(LEGACY)) {
    // Guard: the fixture is a valid save, so it migrates instead of falling back to defaults.
    assert.equal(deserializeProgress(JSON.stringify(save)).bootSeen, true, `version ${version} valid`);
    assert.equal(shouldRestoreMira(JSON.stringify(save)), false, `version ${version}`);
    // A stray endingChosen on a legacy save is dropped by the migration.
    const stray = JSON.stringify({ ...save, endingChosen: "A" });
    assert.equal(shouldRestoreMira(stray), false, `version ${version} with stray endingChosen`);
  }
});

test("after Ending A Mira's card matches MIRA_CARD and Daniel becomes Senior Developer", () => {
  const f = makePage();
  const storage = storageWith(v5Save("A"));
  assert.equal(restoreTeamPage(f.page, storage), true);
  assertMiraRestored(f.mira);
  assert.equal(f.daniel.role.textContent, "Senior Developer");
  assertDanielRest(f.daniel);
  assert.deepEqual(storage.writes, []);
});

test("a page without a Daniel card still restores Mira and returns true", () => {
  const f = makePage("none");
  const storage = storageWith(v5Save("A"));
  assert.equal(restoreTeamPage(f.page, storage), true);
  assertMiraRestored(f.mira);
  assert.deepEqual(storage.writes, []);
});

test("a Daniel card without a role element still restores Mira and returns true", () => {
  const f = makePage("noRole");
  const storage = storageWith(v5Save("A"));
  assert.doesNotThrow(() => assert.equal(restoreTeamPage(f.page, storage), true));
  assertMiraRestored(f.mira);
  assert.equal(f.daniel.role, null);
  assertDanielRest(f.daniel);
  assert.deepEqual(storage.writes, []);
});

test("without a restore both cards stay unchanged and storage is not written", () => {
  const raws = [v5Save("B"), v5Save(null), ...Object.values(LEGACY).map((s) => JSON.stringify(s))];
  for (const raw of raws) {
    const f = makePage();
    const storage = storageWith(raw);
    assert.equal(restoreTeamPage(f.page, storage), false);
    assertMiraBlank(f.mira);
    assert.equal(f.daniel.role.textContent, DANIEL_ROLE);
    assertDanielRest(f.daniel);
    assert.deepEqual(storage.writes, []);
  }
});
