// Feature: hallowin-arg-layer, Game_Title on the Boot_Screen
// **Validates: Requirements 5.2, 5.4**
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDoc } from "./fakeDom.js";
import { showBootScreen, GAME_TITLE } from "../src/os/boot.js";

test("Boot_Screen shows the game title under the HalloWin OS name", () => {
  const doc = makeDoc();
  const root = doc.createElement("div");
  const boot = showBootScreen(root, { doc, setTimer: () => null, clearTimer: () => {} });
  assert.equal(GAME_TITLE, "Searching for the Developer That Doesn't Exist");
  const area = root.querySelector(".boot-logo-area");
  const classes = area.children.map((c) => c.className);
  assert.deepEqual(classes, ["boot-logo", "boot-title", "boot-subtitle", "boot-spinner"]);
  assert.equal(root.querySelector(".boot-title").textContent, "HalloWin");
  assert.equal(root.querySelector(".boot-subtitle").textContent, GAME_TITLE);
  assert.equal(root.querySelector(".boot-logo").alt, "HalloWin logo");
  boot.destroy();
});
