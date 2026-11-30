// Note_Catalog: Mira's seven Python study notes and their unlock rule.
// Pure leaf module: no imports, no DOM, no storage, no timers (R1.7).

// Freezes an object and every nested object. Local copy of the quests.js helper.
function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const key of Object.keys(value)) deepFreeze(value[key]);
    Object.freeze(value);
  }
  return value;
}

// The seven Notes in order (R1.1 to R1.4). `unlockChapter` is 0 for the
// tutorial note and 1 to 6 for the chapter notes. Indents use four spaces.
export const PYTHON_NOTES = deepFreeze([
  {
    id: "print",
    fileName: "01_print.txt",
    unlockChapter: 0,
    title: "print() shows text",
    explanation: [
      "print() shows text on the screen.",
      "Put the text inside quotation marks, inside the brackets.",
      "Each print() starts a new line.",
    ],
    exampleCode: [
      'print("Hello from the laptop")',
      'print("Halloween is coming")',
    ],
    exampleOutput: ["Hello from the laptop", "Halloween is coming"],
    tryItLine: "Change the words inside the quotes, then run it.",
    closingLine: "Every program I ever wrote started with one print(). - M",
  },
  {
    id: "variables",
    fileName: "02_variables.txt",
    unlockChapter: 1,
    title: "Variables store values",
    explanation: [
      "A variable is a name that holds a value.",
      "The = sign stores the value on the right in the name on the left.",
      "Use the name without quotes to get the value back.",
    ],
    exampleCode: [
      'pumpkin = "orange"',
      "count = 3",
      "print(pumpkin)",
      "print(count)",
    ],
    exampleOutput: ["orange", "3"],
    tryItLine: "Store your own word in pumpkin and run it again.",
    closingLine: "Names matter. Give your variables good ones. - M",
  },
  {
    id: "slicing",
    fileName: "03_slicing.txt",
    unlockChapter: 2,
    title: "Strings and slicing",
    explanation: [
      "A string is text: a sequence of characters.",
      "word[0] is the first character. Counting starts at 0.",
      "word[1:4] takes the characters from index 1 up to, but not including, 4.",
      "word[::-1] reads the whole string backwards.",
    ],
    exampleCode: [
      'word = "lantern"',
      "print(word[0])",
      "print(word[1:4])",
      "print(word[::-1])",
    ],
    exampleOutput: ["l", "ant", "nretnal"],
    tryItLine: "Put a name of your own in word and read it backwards.",
    closingLine: "Some things only make sense when you read them the other way. - M",
  },
  {
    id: "lists",
    fileName: "04_lists.txt",
    unlockChapter: 3,
    title: "Lists and indexing",
    explanation: [
      "A list holds items in order, inside square brackets.",
      "Counting starts at 0, so the first item is [0].",
      "[1] is the second item, and [-1] is the last one.",
      "len() tells you how many items a list has.",
    ],
    exampleCode: [
      'candles = ["red", "white", "black"]',
      "print(candles[0])",
      "print(candles[-1])",
      "print(len(candles))",
    ],
    exampleOutput: ["red", "black", "3"],
    tryItLine: "Add a fourth color to the list and print it.",
    closingLine: "I keep lists of everything. People, dates, files. - M",
  },
  {
    id: "loops",
    fileName: "05_loops.txt",
    unlockChapter: 4,
    title: "for loops",
    explanation: [
      "A for loop repeats code once for each item in a list.",
      "The loop variable holds the current item.",
      "The indented lines under the for line run each time.",
    ],
    exampleCode: [
      "total = 0",
      "for step in [1, 2, 3]:",
      "    total = total + step",
      "    print(step)",
      'print("total:", total)',
    ],
    exampleOutput: ["1", "2", "3", "total: 6"],
    tryItLine: "Put more numbers in the list and see the total grow.",
    closingLine: "Patience is just a loop that doesn't give up. - M",
  },
  {
    id: "if-else",
    fileName: "06_if_else.txt",
    unlockChapter: 5,
    title: "if and else",
    explanation: [
      "if runs its indented block only when the condition is True.",
      "else runs when the condition is False.",
      "== checks if two values are equal. One = stores a value.",
    ],
    exampleCode: [
      'moon = "full"',
      'if moon == "full":',
      '    print("Stay inside")',
      "else:",
      '    print("Go for a walk")',
    ],
    exampleOutput: ["Stay inside"],
    tryItLine: 'Change moon to "new" and run it again.',
    closingLine: "Every choice I made started with an if. - M",
  },
  {
    id: "functions",
    fileName: "07_functions.txt",
    unlockChapter: 6,
    title: "Functions and return",
    explanation: [
      "def makes a function: a named block of code you can use again.",
      "The names in the brackets are parameters. They hold the values you pass in.",
      "return sends a result back to the code that called the function.",
    ],
    exampleCode: [
      "def greet(name):",
      '    return "Hello, " + name',
      'print(greet("Iris"))',
      'print(greet("Tomas"))',
    ],
    exampleOutput: ["Hello, Iris", "Hello, Tomas"],
    tryItLine: "Call greet() with your own name.",
    closingLine: "Write it once, use it forever. That's what I wanted my work to be. - M",
  },
]);

// Note_File_Names in catalog order, for the Desktop routing.
export const NOTE_FILE_NAMES = Object.freeze(PYTHON_NOTES.map((note) => note.fileName));

// The Note for a Note_File_Name, or null for any other value (R1.8).
// Compares against each Note's own fileName, so inherited names never match.
export function getNote(fileName) {
  if (typeof fileName !== "string") return null;
  for (const note of PYTHON_NOTES) {
    if (note.fileName === fileName) return note;
  }
  return null;
}

// Chapters completed in order: 0 to 6. Private copy of the files.js chain rule.
// A flag counts only when it is exactly true and every earlier flag counts.
// A throwing read stops the count at the last good chapter. Never throws.
const CHAPTER_FLAGS = Object.freeze([
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
]);
function chapterLevel(progress) {
  if (progress === null || typeof progress !== "object") return 0;
  let level = 0;
  try {
    for (const key of CHAPTER_FLAGS) {
      if (progress[key] !== true) break;
      level += 1;
    }
  } catch {
    // keep the level reached so far
  }
  return level;
}

// True only when tutorialComplete reads as exactly true. A throw counts as false.
function tutorialDone(progress) {
  if (progress === null || typeof progress !== "object") return false;
  try {
    return progress.tutorialComplete === true;
  } catch {
    return false;
  }
}

// Note_Status of a Note for a Progress (R2.1 to R2.3). Never throws.
export function noteStatus(note, progress) {
  try {
    const unlocked = tutorialDone(progress) && chapterLevel(progress) >= note.unlockChapter;
    return unlocked ? "unlocked" : "locked";
  } catch {
    return "locked";
  }
}

// All seven Notes with their Note_Status, in catalog order (R2.2).
export function listNotes(progress) {
  return PYTHON_NOTES.map((note) => ({ note, status: noteStatus(note, progress) }));
}
