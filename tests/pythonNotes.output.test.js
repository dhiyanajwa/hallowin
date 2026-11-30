// Example output tests for the Note_Catalog (R4.10, R12.2c).
// Each Note's example code is modelled in plain JavaScript, written by hand
// from the Python code (not from exampleOutput). The model's printed lines,
// joined by newlines, must equal exampleOutput.join("\n"). No Pyodide.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PYTHON_NOTES, getNote } from "../src/game/pythonNotesCatalog.js";

// Builds a Python-like print(): arguments joined by one space, one line per call.
function makePrinter() {
  const lines = [];
  const print = (...args) => lines.push(args.map((a) => String(a)).join(" "));
  return { lines, print };
}

// One model per Note: the Python code it models, and a JS run of that code.
const MODELS = {
  "01_print.txt": {
    code: [
      'print("Hello from the laptop")',
      'print("Halloween is coming")',
    ],
    run(print) {
      print("Hello from the laptop");
      print("Halloween is coming");
    },
  },
  "02_variables.txt": {
    code: [
      'pumpkin = "orange"',
      "count = 3",
      "print(pumpkin)",
      "print(count)",
    ],
    run(print) {
      const pumpkin = "orange";
      const count = 3;
      print(pumpkin);
      print(count);
    },
  },
  "03_slicing.txt": {
    code: [
      'word = "lantern"',
      "print(word[0])",
      "print(word[1:4])",
      "print(word[::-1])",
    ],
    run(print) {
      const word = "lantern";
      print(word[0]);
      print(word.slice(1, 4));
      print(Array.from(word).reverse().join(""));
    },
  },
  "04_lists.txt": {
    code: [
      'candles = ["red", "white", "black"]',
      "print(candles[0])",
      "print(candles[-1])",
      "print(len(candles))",
    ],
    run(print) {
      const candles = ["red", "white", "black"];
      print(candles[0]);
      print(candles[candles.length - 1]);
      print(candles.length);
    },
  },
  "05_loops.txt": {
    code: [
      "total = 0",
      "for step in [1, 2, 3]:",
      "    total = total + step",
      "    print(step)",
      'print("total:", total)',
    ],
    run(print) {
      let total = 0;
      for (const step of [1, 2, 3]) {
        total = total + step;
        print(step);
      }
      print("total:", total);
    },
  },
  "06_if_else.txt": {
    code: [
      'moon = "full"',
      'if moon == "full":',
      '    print("Stay inside")',
      "else:",
      '    print("Go for a walk")',
    ],
    run(print) {
      const moon = "full";
      if (moon === "full") {
        print("Stay inside");
      } else {
        print("Go for a walk");
      }
    },
  },
  "07_functions.txt": {
    code: [
      "def greet(name):",
      '    return "Hello, " + name',
      'print(greet("Iris"))',
      'print(greet("Tomas"))',
    ],
    run(print) {
      const greet = (name) => "Hello, " + name;
      print(greet("Iris"));
      print(greet("Tomas"));
    },
  },
};

test("every Note has an output model and every model has a Note", () => {
  const noteNames = PYTHON_NOTES.map((note) => note.fileName).sort();
  assert.deepEqual(Object.keys(MODELS).sort(), noteNames);
});

for (const [fileName, model] of Object.entries(MODELS)) {
  test(`${fileName}: the model was written for the Note's example code`, () => {
    const note = getNote(fileName);
    assert.ok(note, `no Note named ${fileName}`);
    assert.deepEqual([...note.exampleCode], model.code);
  });

  test(`${fileName}: example output equals the model's output`, () => {
    const note = getNote(fileName);
    const { lines, print } = makePrinter();
    model.run(print);
    assert.equal(lines.join("\n"), note.exampleOutput.join("\n"));
  });
}
