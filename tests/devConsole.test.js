// Feature: hallowin-arg-layer, Console_Message
// **Validates: Requirements 1.1, 1.2, 1.3**
import { test } from "node:test";
import assert from "node:assert/strict";
import { CONSOLE_LINES, logConsoleMessage } from "../src/game/devConsole.js";

test("the console message is exactly four lines", () => {
  assert.deepEqual([...CONSOLE_LINES], [
    "If you can read this, you're already learning.",
    "They erased me from the team page. Look at what's left.",
    "I'm not where they think I am.",
    "\u2014 M",
  ]);
  assert.ok(Object.isFrozen(CONSOLE_LINES));
});

// One module instance per test file, so these run in order on one flag.
test("logs each line with its own log() call, then never again", () => {
  const calls = [];
  const logger = { log: (...args) => calls.push(args) };
  assert.equal(logConsoleMessage(logger), true);
  assert.deepEqual(calls, CONSOLE_LINES.map((line) => [line]));
  assert.equal(logConsoleMessage(logger), false);
  assert.equal(logConsoleMessage(logger), false);
  assert.equal(calls.length, CONSOLE_LINES.length);
});

test("a missing or throwing console does not throw", async () => {
  // Fresh module instances, so the once flag starts unset.
  const a = await import("../src/game/devConsole.js?missing");
  assert.doesNotThrow(() => a.logConsoleMessage(null));
  const b = await import("../src/game/devConsole.js?throws");
  const throwing = { log() { throw new Error("no console"); } };
  assert.doesNotThrow(() => b.logConsoleMessage(throwing));
  assert.equal(b.logConsoleMessage(throwing), false);
});
