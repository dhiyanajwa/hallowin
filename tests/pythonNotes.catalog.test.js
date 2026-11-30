// Unit tests for the Note_Catalog in src/game/pythonNotesCatalog.js
// (R1.1, R1.2, R1.3, R1.5, R1.6, R1.7, R1.8, R12.2a).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PYTHON_NOTES,
  NOTE_FILE_NAMES,
  getNote,
} from "../src/game/pythonNotesCatalog.js";

// Expected catalog, in order. Values are copied from the R1.1 and R1.3
// tables, not from the source file. unlockChapter 0 means the tutorial.
const EXPECTED = [
  {
    id: "print",
    fileName: "01_print.txt",
    unlockChapter: 0,
    title: "print() shows text",
    exampleCode: ['print("Hello from the laptop")', 'print("Halloween is coming")'],
    exampleOutput: ["Hello from the laptop", "Halloween is coming"],
  },
  {
    id: "variables",
    fileName: "02_variables.txt",
    unlockChapter: 1,
    title: "Variables store values",
    exampleCode: ['pumpkin = "orange"', "count = 3", "print(pumpkin)", "print(count)"],
    exampleOutput: ["orange", "3"],
  },
  {
    id: "slicing",
    fileName: "03_slicing.txt",
    unlockChapter: 2,
    title: "Strings and slicing",
    exampleCode: ['word = "lantern"', "print(word[0])", "print(word[1:4])", "print(word[::-1])"],
    exampleOutput: ["l", "ant", "nretnal"],
  },
  {
    id: "lists",
    fileName: "04_lists.txt",
    unlockChapter: 3,
    title: "Lists and indexing",
    exampleCode: [
      'candles = ["red", "white", "black"]',
      "print(candles[0])",
      "print(candles[-1])",
      "print(len(candles))",
    ],
    exampleOutput: ["red", "black", "3"],
  },
  {
    id: "loops",
    fileName: "05_loops.txt",
    unlockChapter: 4,
    title: "for loops",
    exampleCode: [
      "total = 0",
      "for step in [1, 2, 3]:",
      "    total = total + step",
      "    print(step)",
      'print("total:", total)',
    ],
    exampleOutput: ["1", "2", "3", "total: 6"],
  },
  {
    id: "if-else",
    fileName: "06_if_else.txt",
    unlockChapter: 5,
    title: "if and else",
    exampleCode: [
      'moon = "full"',
      'if moon == "full":',
      '    print("Stay inside")',
      "else:",
      '    print("Go for a walk")',
    ],
    exampleOutput: ["Stay inside"],
  },
  {
    id: "functions",
    fileName: "07_functions.txt",
    unlockChapter: 6,
    title: "Functions and return",
    exampleCode: [
      "def greet(name):",
      '    return "Hello, " + name',
      'print(greet("Iris"))',
      'print(greet("Tomas"))',
    ],
    exampleOutput: ["Hello, Iris", "Hello, Tomas"],
  },
];

// Every field a Note must have (R1.2).
const FIELDS = [
  "id", "fileName", "unlockChapter", "title", "explanation",
  "exampleCode", "exampleOutput", "tryItLine", "closingLine",
];

// The explanation lines plus the Try_It_Line and the Closing_Line (R1.5).
function proseLines(note) {
  return [...note.explanation, note.tryItLine, note.closingLine];
}

test("the catalog has exactly the seven Notes of R1.1 and R1.3, in order", () => {
  assert.ok(Array.isArray(PYTHON_NOTES));
  assert.equal(PYTHON_NOTES.length, EXPECTED.length);
  EXPECTED.forEach((want, i) => {
    const note = PYTHON_NOTES[i];
    assert.equal(note.id, want.id, `note ${i} id`);
    assert.equal(note.fileName, want.fileName, `${want.id} fileName`);
    assert.equal(note.unlockChapter, want.unlockChapter, `${want.id} unlockChapter`);
    assert.equal(note.title, want.title, `${want.id} title`);
    assert.deepEqual([...note.exampleCode], want.exampleCode, `${want.id} exampleCode`);
    assert.deepEqual([...note.exampleOutput], want.exampleOutput, `${want.id} exampleOutput`);
  });
});

test("NOTE_FILE_NAMES lists the Note_File_Names in catalog order", () => {
  assert.deepEqual([...NOTE_FILE_NAMES], EXPECTED.map((n) => n.fileName));
});

test("every Note has every field with the right type", () => {
  for (const note of PYTHON_NOTES) {
    for (const field of FIELDS) {
      assert.ok(Object.prototype.hasOwnProperty.call(note, field), `${note.id} has ${field}`);
    }
    for (const field of ["id", "fileName", "title", "tryItLine", "closingLine"]) {
      assert.equal(typeof note[field], "string", `${note.id} ${field}`);
      assert.ok(note[field].length > 0, `${note.id} ${field} is not empty`);
    }
    assert.ok(Number.isInteger(note.unlockChapter), `${note.id} unlockChapter`);
    assert.ok(note.unlockChapter >= 0 && note.unlockChapter <= 6, `${note.id} unlockChapter range`);
    for (const field of ["explanation", "exampleCode", "exampleOutput"]) {
      assert.ok(Array.isArray(note[field]), `${note.id} ${field} is an array`);
      for (const line of note[field]) assert.equal(typeof line, "string", `${note.id} ${field}`);
    }
  }
});

test("ids and Note_File_Names are unique", () => {
  const ids = PYTHON_NOTES.map((n) => n.id);
  const names = PYTHON_NOTES.map((n) => n.fileName);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(names).size, names.length);
});

test("each Note has 4 to 8 prose lines, each at most 100 characters", () => {
  for (const note of PYTHON_NOTES) {
    const lines = proseLines(note);
    assert.ok(lines.length >= 4 && lines.length <= 8, `${note.id} has ${lines.length} lines`);
    for (const line of lines) {
      assert.ok(line.length <= 100, `${note.id} line too long: ${line}`);
    }
  }
});

test("each Note has 1 to 6 example code lines and no tab character", () => {
  for (const note of PYTHON_NOTES) {
    const n = note.exampleCode.length;
    assert.ok(n >= 1 && n <= 6, `${note.id} has ${n} code lines`);
    for (const line of note.exampleCode) {
      assert.ok(!line.includes("\t"), `${note.id} code has a tab: ${line}`);
    }
  }
});

test("the list, each Note, and each nested array are frozen", () => {
  assert.ok(Object.isFrozen(PYTHON_NOTES));
  assert.ok(Object.isFrozen(NOTE_FILE_NAMES));
  for (const note of PYTHON_NOTES) {
    assert.ok(Object.isFrozen(note), note.id);
    for (const field of ["explanation", "exampleCode", "exampleOutput"]) {
      assert.ok(Object.isFrozen(note[field]), `${note.id} ${field}`);
    }
  }
});

test("assignments to the catalog throw and change nothing", () => {
  const first = PYTHON_NOTES[0];
  assert.throws(() => { PYTHON_NOTES[0] = null; }, TypeError);
  assert.throws(() => { PYTHON_NOTES.push({}); }, TypeError);
  assert.throws(() => { first.title = "changed"; }, TypeError);
  assert.throws(() => { first.exampleCode[0] = "changed"; }, TypeError);
  assert.throws(() => { first.explanation.push("extra"); }, TypeError);
  assert.equal(PYTHON_NOTES.length, 7);
  assert.equal(PYTHON_NOTES[0], first);
  assert.equal(first.title, "print() shows text");
  assert.equal(first.exampleCode[0], 'print("Hello from the laptop")');
});

test("the catalog module has no import and no DOM, storage, or timer reference", () => {
  const code = readFileSync(new URL("../src/game/pythonNotesCatalog.js", import.meta.url), "utf8");
  assert.doesNotMatch(code, /^\s*import\b/m);
  assert.doesNotMatch(code, /\bimport\s*\(/);
  for (const word of ["document", "localStorage", "setTimeout", "setInterval"]) {
    assert.ok(!new RegExp(`\\b${word}\\b`).test(code), `module references ${word}`);
  }
});

test("getNote returns the Note for every Note_File_Name", () => {
  for (const note of PYTHON_NOTES) {
    assert.equal(getNote(note.fileName), note, note.fileName);
  }
  assert.equal(getNote("05_loops.txt").id, "loops");
});

test("getNote returns null for unknown strings", () => {
  const unknown = [
    "", "01_print", "01_PRINT.TXT", " 01_print.txt", "01_print.txt ",
    "print", "08_classes.txt", "thoughts.txt", "note.txt",
  ];
  for (const name of unknown) assert.equal(getNote(name), null, JSON.stringify(name));
});

test("getNote returns null for inherited property names", () => {
  for (const name of ["__proto__", "constructor", "toString", "hasOwnProperty", "length"]) {
    assert.equal(getNote(name), null, name);
  }
});

test("getNote returns null for non-strings", () => {
  const values = [
    undefined, null, 0, 1, NaN, true, false, 1n, Symbol("01_print.txt"),
    {}, [], ["01_print.txt"], { fileName: "01_print.txt" }, () => "01_print.txt",
    new String("01_print.txt"),
  ];
  for (const value of values) assert.equal(getNote(value), null, String(typeof value));
  assert.equal(getNote(), null);
});
