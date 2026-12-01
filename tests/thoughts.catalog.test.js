// Unit tests for the Thought_Catalog in src/game/thoughts.js (R1.1 to R1.8).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  THOUGHT_CATALOG,
  THOUGHT_IDS,
  THOUGHT_TRIGGERS,
  getThought,
  followerOf,
  validateThought,
} from "../src/game/thoughts.js";

// Expected catalog, in order. Values are copied from the R1.1 table,
// not from the source file.
const EXPECTED = [
  {
    id: "t-desktop",
    trigger: { type: "desktopShown" },
    level: 0,
    text: "Someone's laptop, still logged in. Nobody's touched it in a year... except someone has.",
  },
  {
    id: "t-diary",
    trigger: { type: "diaryOpenedAfterSolve" },
    level: 1,
    text: 'She knew someone was watching her. And she hid something "inside the computer." For whoever found it. For me?',
  },
  {
    id: "t-teamlink",
    after: "t-diary",
    level: 1,
    text: "/vellum-labs/team... that's part of a web address. The page might be on this same site.",
  },
  {
    id: "t-messages",
    trigger: { type: "fileOpenedAfterSolve", fileId: "messages.db" },
    level: 2,
    text: "nivroc_n backwards is n_corvin. The same name that just messaged me. That's not a coincidence.",
  },
  {
    id: "t-underneath",
    after: "t-messages",
    level: 2,
    text: "Developers never trust what's on the screen. They look underneath.",
  },
  {
    id: "t-contacts",
    trigger: { type: "fileOpenedAfterSolve", fileId: "contacts.zip" },
    level: 3,
    text: "Daniel Corvin never replied. And her own card is blank, like someone erased her.",
  },
  {
    id: "t-checkaddress",
    after: "t-contacts",
    level: 3,
    text: "A blank card, just like she said about the team page. I should check that address from her diary.",
  },
  {
    id: "t-private",
    trigger: { type: "fileOpenedAfterSolve", fileId: "Private/" },
    level: 4,
    text: "She made this in June. The pitch was in September. It was hers first. He took it.",
  },
  {
    id: "t-lookdeeper",
    after: "t-private",
    level: 4,
    text: "Where would a developer hide something? Not in a file... in the page itself.",
  },
  {
    id: "t-doorlog",
    trigger: { type: "fileOpenedAfterSolve", fileId: "door_log.csv" },
    level: 5,
    text: "Someone came in at 11:47. Her window opened at 11:49. She didn't wait for them. She got out.",
  },
  {
    id: "t-trace",
    trigger: { type: "fileOpenedAfterSolve", fileId: "trace.exe" },
    level: 6,
    text: "Every login comes from her laptop. The last one is today. She's still out there.",
  },
  {
    id: "t-choice",
    after: "t-trace",
    level: 6,
    text: "I could send all of this. Or close the laptop and pretend I never saw any of it.",
  },
  {
    id: "t-cameback",
    trigger: { type: "cameBack" },
    level: 0,
    text: "You came back. I knew you would.",
  },
  {
    id: "t-ghostcursor",
    trigger: { type: "ghostCursorOpened" },
    level: 4,
    text: "I didn't click that.",
  },
];

const LEADERS = EXPECTED.filter((t) => t.after === undefined && EXPECTED.some((f) => f.after === t.id));

// A plain, unfrozen copy of a catalog Thought by id, for broken variants.
function copyOf(id) {
  const t = getThought(id);
  const copy = { ...t };
  if (t.trigger) copy.trigger = { ...t.trigger };
  return copy;
}

// --- Catalog content (R1.1, R1.2) ---

test("THOUGHT_CATALOG equals the R1.1 table in order", () => {
  assert.equal(THOUGHT_CATALOG.length, 14);
  assert.deepStrictEqual(THOUGHT_CATALOG, EXPECTED);
});

test("THOUGHT_IDS lists the ids in catalog order", () => {
  assert.deepStrictEqual(THOUGHT_IDS, EXPECTED.map((t) => t.id));
  assert.deepStrictEqual(THOUGHT_IDS, THOUGHT_CATALOG.map((t) => t.id));
});

test("every text is printable ASCII, with ASCII ellipses and apostrophes", () => {
  for (const t of THOUGHT_CATALOG) {
    assert.match(t.text, /^[\x20-\x7e]+$/, t.id);
    assert.ok(!t.text.includes("\u2026"), `${t.id} has no ellipsis character`);
    assert.ok(!/[\u2018\u2019\u201c\u201d]/.test(t.text), `${t.id} has no curly quotes`);
  }
});

test("t-diary has two ASCII double quotes around inside the computer.", () => {
  const text = getThought("t-diary").text;
  const quotes = [...text].flatMap((ch, i) => (ch === '"' ? [i] : []));
  assert.equal(quotes.length, 2);
  assert.equal(text.slice(0, quotes[0]), "She knew someone was watching her. And she hid something ");
  assert.equal(text.slice(quotes[0] + 1, quotes[1]), "inside the computer.");
  assert.equal(text.slice(quotes[1] + 1), " For whoever found it. For me?");
});

// --- Structure (R1.3, R1.4) ---

test("ids are unique non-empty strings", () => {
  for (const t of THOUGHT_CATALOG) {
    assert.equal(typeof t.id, "string");
    assert.ok(t.id.length > 0);
  }
  assert.equal(new Set(THOUGHT_IDS).size, THOUGHT_IDS.length);
});

test("every Thought has exactly one of trigger or after, and a non-empty text", () => {
  for (const t of THOUGHT_CATALOG) {
    const hasTrigger = Object.hasOwn(t, "trigger");
    const hasAfter = Object.hasOwn(t, "after");
    assert.notEqual(hasTrigger, hasAfter, t.id);
    if (hasTrigger) assert.ok(THOUGHT_TRIGGERS.includes(t.trigger.type), t.id);
    assert.equal(typeof t.text, "string");
    assert.ok(t.text.length > 0, t.id);
  }
});

test("every after names an earlier Trigger_Thought", () => {
  THOUGHT_CATALOG.forEach((t, index) => {
    if (t.after === undefined) return;
    const leaderIndex = THOUGHT_IDS.indexOf(t.after);
    assert.ok(leaderIndex >= 0 && leaderIndex < index, `${t.id} follows an earlier Thought`);
    assert.ok(THOUGHT_CATALOG[leaderIndex].trigger, `${t.after} is a Trigger_Thought`);
  });
});

test("each Leader has at most one Follower", () => {
  const leaders = THOUGHT_CATALOG.filter((t) => t.after !== undefined).map((t) => t.after);
  assert.equal(new Set(leaders).size, leaders.length);
});

// --- Lookups ---

test("followerOf returns the Follower of every Leader", () => {
  assert.deepStrictEqual(LEADERS.map((t) => t.id), ["t-diary", "t-messages", "t-contacts", "t-private", "t-trace"]);
  for (const leader of LEADERS) {
    const follower = followerOf(leader.id);
    const expected = THOUGHT_CATALOG.find((t) => t.after === leader.id);
    assert.equal(follower, expected, leader.id);
  }
});

test("followerOf returns null for non-Leaders and non-ids", () => {
  const leaderIds = new Set(LEADERS.map((t) => t.id));
  for (const id of THOUGHT_IDS) {
    if (!leaderIds.has(id)) assert.equal(followerOf(id), null, id);
  }
  for (const value of ["", "t-unknown", "toString", "constructor", "__proto__", undefined, null, 0, {}, []]) {
    assert.equal(followerOf(value), null, String(value));
  }
});

test("getThought returns the catalog Thought for every id", () => {
  THOUGHT_IDS.forEach((id, index) => {
    assert.equal(getThought(id), THOUGHT_CATALOG[index], id);
  });
});

test("getThought returns null for unknown and inherited names", () => {
  const names = ["", "t-unknown", "T-DESKTOP", "toString", "constructor", "__proto__", "hasOwnProperty", "valueOf", "length", "0"];
  for (const name of names) assert.equal(getThought(name), null, name);
  for (const value of [undefined, null, 0, 1, true, {}, [], ["t-desktop"]]) {
    assert.equal(getThought(value), null, String(value));
  }
});

// --- Freezing and module shape (R1.5, R1.6) ---

test("the catalog, each Thought, each trigger, and THOUGHT_IDS are frozen", () => {
  assert.ok(Object.isFrozen(THOUGHT_CATALOG));
  assert.ok(Object.isFrozen(THOUGHT_IDS));
  assert.ok(Object.isFrozen(THOUGHT_TRIGGERS));
  for (const t of THOUGHT_CATALOG) {
    assert.ok(Object.isFrozen(t), t.id);
    if (t.trigger) assert.ok(Object.isFrozen(t.trigger), `${t.id} trigger`);
  }
  assert.throws(() => { THOUGHT_CATALOG[0].text = "changed"; }, TypeError);
  assert.throws(() => { THOUGHT_CATALOG[3].trigger.fileId = "x"; }, TypeError);
  assert.throws(() => { THOUGHT_CATALOG.push({}); }, TypeError);
  assert.equal(THOUGHT_CATALOG[0].text, EXPECTED[0].text);
});

test("src/game/thoughts.js has no import statement", () => {
  const code = readFileSync(new URL("../src/game/thoughts.js", import.meta.url), "utf8");
  assert.doesNotMatch(code, /^\s*import\b/m);
  assert.doesNotMatch(code, /\bimport\s*\(/);
  assert.doesNotMatch(code, /\brequire\s*\(/);
});

// --- validateThought (R1.7, R1.8) ---

test("validateThought returns [] for every catalog Thought", () => {
  for (const t of THOUGHT_CATALOG) assert.deepStrictEqual(validateThought(t), [], t.id);
});

test("validateThought rejects non-objects", () => {
  for (const value of [undefined, null, 0, 42, NaN, "", "t-desktop", true, Symbol("t"), 10n, () => {}]) {
    assert.deepStrictEqual(validateThought(value), ["thought must be an object"], String(value));
  }
});

test("validateThought reports a missing id", () => {
  const t = copyOf("t-desktop");
  delete t.id;
  assert.deepStrictEqual(validateThought(t), ["id must be a non-empty string"]);
  assert.deepStrictEqual(validateThought({ ...copyOf("t-desktop"), id: "" }), ["id must be a non-empty string"]);
});

test("validateThought reports both trigger and after", () => {
  const t = { ...copyOf("t-diary"), after: "t-desktop" };
  assert.deepStrictEqual(validateThought(t), ["needs exactly one of trigger or after"]);
});

test("validateThought reports neither trigger nor after", () => {
  const t = copyOf("t-diary");
  delete t.trigger;
  assert.deepStrictEqual(validateThought(t), ["needs exactly one of trigger or after"]);
});

test("validateThought reports an unknown trigger type", () => {
  const t = { ...copyOf("t-desktop"), trigger: { type: "appOpened" } };
  assert.deepStrictEqual(validateThought(t), ["unknown trigger type"]);
  assert.deepStrictEqual(validateThought({ ...copyOf("t-desktop"), trigger: "desktopShown" }), ["unknown trigger type"]);
});

test("validateThought reports a fileOpenedAfterSolve without fileId", () => {
  const t = copyOf("t-messages");
  delete t.trigger.fileId;
  assert.deepStrictEqual(validateThought(t), ["fileOpenedAfterSolve needs a fileId"]);
});

test("validateThought reports an empty text", () => {
  assert.deepStrictEqual(validateThought({ ...copyOf("t-teamlink"), text: "" }), ["text must be a non-empty string"]);
});

test("validateThought reports a level outside 0 to 6", () => {
  for (const level of [-1, 7, 1.5, "1", undefined]) {
    const t = { ...copyOf("t-desktop"), level };
    assert.deepStrictEqual(validateThought(t), ["level must be an integer from 0 to 6"], String(level));
  }
});

test("validateThought returns one message per problem", () => {
  assert.deepStrictEqual(validateThought({}), [
    "id must be a non-empty string",
    "needs exactly one of trigger or after",
    "level must be an integer from 0 to 6",
    "text must be a non-empty string",
  ]);
});

test("validateThought reports a throwing getter without throwing", () => {
  const top = Object.defineProperty(copyOf("t-desktop"), "id", {
    enumerable: true,
    get() { throw new Error("boom"); },
  });
  assert.deepStrictEqual(validateThought(top), ["thought could not be read"]);

  const nested = copyOf("t-messages");
  nested.trigger = Object.defineProperty({}, "type", { get() { throw new Error("boom"); } });
  assert.deepStrictEqual(validateThought(nested), ["thought could not be read"]);

  const proxy = new Proxy({}, { get() { throw new Error("boom"); } });
  assert.deepStrictEqual(validateThought(proxy), ["thought could not be read"]);
});
