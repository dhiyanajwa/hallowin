// Feature: hallowin-ending-polish, exact texts, code points, timings, and the
// pure helpers creditsLines and typedLines of src/game/ending.js, plus the
// Mira_Toast texts of src/os/atmosphere.js.
// **Validates: Requirements 1.2, 2.5, 4.1, 4.2, 6.4, 7.2, 8.4, 9.2, 9.3, 12.5, 12.6, 12.9, 15.1**
import { test } from "node:test";
import assert from "node:assert/strict";

import * as ending from "../src/game/ending.js";
import { GAME_TITLE } from "../src/os/boot.js";
import {
  MIRA_SENDER,
  MIRA_TOAST_MESSAGE,
  MIRA_TOAST_ANNOUNCEMENT,
  SIGN_IN_TEXT,
} from "../src/os/atmosphere.js";

const {
  MIRA_LETTER_LINES, MIRA_MESSAGE, TITLE_SECOND_LINE, CONTINUE_LABEL,
  CREDITS_LINES, UNKNOWN_TITLE, UNKNOWN_LINES, UNKNOWN_TEXT, ENDING_B_NOTE,
  creditsLines, typedLines,
} = ending;

// Expected texts from the requirements Glossary. Special code points are escaped.
const EXPECTED_LETTER = [
  "If you\u0027re reading this, you sent it.",
  "A year ago I locked everything inside this laptop and hoped someone would care enough to learn how to open it.",
  "You did. One print() at a time.",
  "Daniel took my work, and then he took my name. He made it look like I was never here.",
  "But code keeps records. Every file you opened was proof that I existed.",
  "I\u0027m safe. I have been for a while. I just couldn\u0027t come back while nobody believed me.",
  "Now they will.",
  "Thank you for not closing the laptop.",
  "\u2014 Mira Hale, developer",
];
const EXPECTED_CREDITS = [
  "What you learned",
  "print() \u00B7 variables \u00B7 slicing \u00B7 lists \u00B7 for loops \u00B7 if / else \u00B7 functions",
  "You can open Python Notes any time.",
  "Written and built by Dhiya Najwa",
  "Made with Kiro for Kiroween 2026",
  "All characters are fictional.",
  "Thank you for learning.",
];
const EXPECTED_UNKNOWN = [
  "Good choice.",
  "Some things are better left closed.",
  "She was never really here anyway.",
];

// Same lists as tests/late.static.test.js (copied, since importing a test file runs it).
const BRAND_WORDS = [
  "microsoft", "windows", "outlook", "edge", "cortana", "office",
  "teams", "bing", "xbox", "onedrive", "skype", "copilot", "msn", "notepad",
];
const DARK_WORDS = [
  "kill", "killed", "murder", "murdered", "blood", "bloody", "dead", "die",
  "death", "gore", "stab", "stabbed", "corpse", "body", "knife", "weapon",
  "gun", "shoot", "strangle", "torture",
];
const THREAT_WORDS = ["threat", "hurt", "revenge", "punish", "warn", "watching", "hunt"];

// Every new user-facing text of this feature.
function newTexts() {
  return [
    ...MIRA_LETTER_LINES,
    MIRA_MESSAGE,
    TITLE_SECOND_LINE,
    CONTINUE_LABEL,
    ...CREDITS_LINES,
    UNKNOWN_TITLE,
    ...UNKNOWN_LINES,
    UNKNOWN_TEXT,
    ENDING_B_NOTE,
    MIRA_SENDER,
    MIRA_TOAST_MESSAGE,
    MIRA_TOAST_ANNOUNCEMENT,
    `Message from ${MIRA_SENDER}`,
  ];
}

// True when `word` appears as a whole word in `str`, ignoring case.
function hasWord(str, word) {
  return new RegExp(`\\b${word}\\b`, "i").test(str);
}

// --- Exact texts ---

test("MIRA_LETTER_LINES is the nine Glossary lines in order, frozen", () => {
  assert.deepEqual([...MIRA_LETTER_LINES], EXPECTED_LETTER);
  assert.equal(Object.isFrozen(MIRA_LETTER_LINES), true);
});

test("CREDITS_LINES is the seven Glossary lines in order, frozen", () => {
  assert.deepEqual([...CREDITS_LINES], EXPECTED_CREDITS);
  assert.equal(Object.isFrozen(CREDITS_LINES), true);
});

test("UNKNOWN_LINES is the three Glossary lines in order, frozen", () => {
  assert.deepEqual([...UNKNOWN_LINES], EXPECTED_UNKNOWN);
  assert.equal(Object.isFrozen(UNKNOWN_LINES), true);
});

test("Title_Card, Continue, Unknown_Window, and Ending_B_Note texts are exact", () => {
  assert.equal(TITLE_SECOND_LINE, "She does.");
  assert.equal(CONTINUE_LABEL, "Continue");
  assert.equal(UNKNOWN_TITLE, "unknown.txt");
  assert.equal(ENDING_B_NOTE, "The laptop is off. The logins aren\u0027t.");
});

test("Mira_Toast sender, message, and announcement are exact", () => {
  assert.equal(MIRA_SENDER, "mira_hale");
  assert.equal(MIRA_TOAST_MESSAGE, "See you on the team page.");
  assert.equal(MIRA_TOAST_ANNOUNCEMENT, "mira_hale: See you on the team page.");
});

test("MIRA_MESSAGE and UNKNOWN_TEXT join their lines; UNKNOWN_TEXT has 82 characters", () => {
  assert.equal(MIRA_MESSAGE, MIRA_LETTER_LINES.join("\n\n"));
  assert.equal(UNKNOWN_TEXT, UNKNOWN_LINES.join("\n"));
  assert.equal(UNKNOWN_TEXT.length, 82);
});

test("texts that must not change keep their values", () => {
  assert.equal(SIGN_IN_TEXT, "New sign-in from an unknown device");
  assert.equal(ending.CHOICE_TITLE, "send_evidence.exe");
  assert.equal(ending.CHOICE_MESSAGE, "Mira\u0027s evidence is ready. What do you do?");
  assert.equal(ending.CHOICE_SEND, "Send the evidence");
  assert.equal(ending.CHOICE_CLOSE, "Close the laptop");
  assert.equal(ending.ENDING_B_TIME, "11:52 PM");
  assert.equal(ending.ENDING_B_DATE, "October 31");
});

// --- Code points ---

test("every apostrophe in the new texts is U+0027", () => {
  const withApostrophe = [MIRA_LETTER_LINES[0], MIRA_LETTER_LINES[5], ENDING_B_NOTE];
  for (const str of withApostrophe) {
    assert.ok(str.includes("\u0027"), `no U+0027 in "${str}"`);
  }
  assert.equal(MIRA_LETTER_LINES[0].codePointAt(6), 0x27); // you're
  assert.equal([...MIRA_LETTER_LINES[5].matchAll(/\u0027/g)].length, 2); // I'm, couldn't
});

test("the signature starts with U+2014 followed by U+0020", () => {
  const signature = MIRA_LETTER_LINES[8];
  assert.equal(signature.codePointAt(0), 0x2014);
  assert.equal(signature.codePointAt(1), 0x20);
  assert.notEqual(signature.codePointAt(2), 0x20);
});

test("Credits line 2 uses U+00B7 with exactly one space on each side", () => {
  const line = CREDITS_LINES[1];
  const dots = [...line].map((c, i) => (c === "\u00B7" ? i : -1)).filter((i) => i >= 0);
  assert.equal(dots.length, 6);
  for (const i of dots) {
    assert.equal(line[i - 1], " ");
    assert.equal(line[i + 1], " ");
    assert.notEqual(line[i - 2], " ");
    assert.notEqual(line[i + 2], " ");
  }
  assert.deepEqual(line.split(" \u00B7 "), [
    "print()", "variables", "slicing", "lists", "for loops", "if / else", "functions",
  ]);
});

test("no new text contains a curly quote", () => {
  for (const str of newTexts()) {
    assert.doesNotMatch(str, /[\u2018\u2019\u201C\u201D]/, `curly quote in "${str}"`);
  }
});

// --- Timings (R9.2) ---

test("every timing constant of Requirement 9.2 has its exact value", () => {
  assert.equal(ending.TYPE_INTERVAL_MS, 40);
  assert.equal(ending.CREDITS_DELAY_MS, 2000);
  assert.equal(ending.TITLE_CARD_DELAY_MS, 3000);
  assert.equal(ending.TITLE_LINE_DELAY_MS, 1500);
  assert.equal(ending.ENDING_A_CREDITS_MS, 6500);
  assert.equal(
    ending.ENDING_A_CREDITS_MS,
    ending.CREDITS_DELAY_MS + ending.TITLE_CARD_DELAY_MS + ending.TITLE_LINE_DELAY_MS,
  );
  assert.equal(ending.UNKNOWN_DELAY_MS, 2000);
  assert.equal(ending.UNKNOWN_HOLD_MS, 3000);
  assert.equal(ending.SIGN_IN_HOLD_MS, 8280);
  assert.equal(
    ending.SIGN_IN_HOLD_MS,
    ending.UNKNOWN_DELAY_MS + UNKNOWN_TEXT.length * ending.TYPE_INTERVAL_MS + ending.UNKNOWN_HOLD_MS,
  );
  assert.equal(ending.FADE_MS, 1500);
});

// --- Pure helpers ---

test("creditsLines() and creditsLines(GAME_TITLE) return equal new arrays", () => {
  const a = creditsLines();
  const b = creditsLines(GAME_TITLE);
  const c = creditsLines();
  assert.deepEqual(a, EXPECTED_CREDITS);
  assert.deepEqual(b, a);
  assert.notEqual(a, b);
  assert.notEqual(a, c);
  assert.notEqual(a, CREDITS_LINES);
  assert.equal(Object.isFrozen(a), false);
});

test("typedLines returns [\"\"] for a non-finite or non-number count and a non-string text", () => {
  for (const count of [Infinity, -Infinity, "3", undefined, NaN]) {
    assert.deepEqual(typedLines(UNKNOWN_TEXT, count), [""], `count ${String(count)}`);
  }
  for (const text of [42, null, undefined, ["a"], { length: 3 }]) {
    assert.deepEqual(typedLines(text, 3), [""]);
  }
});

test("typedLines splits the typed prefix on line breaks", () => {
  assert.deepEqual(typedLines(UNKNOWN_TEXT, 0), [""]);
  assert.deepEqual(typedLines(UNKNOWN_TEXT, 13), ["Good choice.", ""]);
  assert.deepEqual(typedLines(UNKNOWN_TEXT, UNKNOWN_TEXT.length), EXPECTED_UNKNOWN);
  assert.deepEqual(typedLines(MIRA_MESSAGE, MIRA_MESSAGE.length).length, 17);
});

// --- Content rules (R12.5, R12.6) ---

test("new texts contain no brand, gore, or threat word", () => {
  for (const str of newTexts()) {
    assert.equal(typeof str, "string");
    for (const word of [...BRAND_WORDS, ...DARK_WORDS, ...THREAT_WORDS]) {
      assert.ok(!hasWord(str, word), `"${word}" in "${str}"`);
    }
  }
});

test("new texts contain no \"F12\" and no \"console\" in any letter case", () => {
  for (const str of newTexts()) {
    assert.doesNotMatch(str, /f12/i, `"F12" in "${str}"`);
    assert.doesNotMatch(str, /console/i, `"console" in "${str}"`);
  }
});
