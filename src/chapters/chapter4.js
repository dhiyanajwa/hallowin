// Chapter 4 puzzle definition and Private/ design file text. Pure data, no DOM, no imports.

// The path pieces in the starter code. Tests compute the answer by joining them.
export const CHAPTER4_FRAGMENTS = Object.freeze(["designs/", "hallowin", "_draft", ".png"]);

export const CHAPTER4_PUZZLE = {
  id: "chapter4",
  fileId: "Private/",
  lesson: ["A for loop repeats code for each item in a list."],
  prompt:
    "Mira split a file path into pieces. Fill in the blank so the loop joins the pieces and prints the path.",
  starterCode:
    'fragments = ["designs/", "hallowin", "_draft", ".png"]\n' +
    'path = ""\n' +
    "for part in fragments:\n" +
    "    path = ___\n" +
    "print(path)",
  expectedOutput: "designs/hallowin_draft.png",
  hints: [
    "Each loop adds one fragment to path.",
    "Join path and part with +.",
    "path = path + part",
  ],
  successText: "Access granted. Private/ is open.",
  wrongText: "That is not the right path. Private/ stays locked.",
  hintKey: "chapter4HintLevel",
};

// Lines shown in the Design_File_Window, in order. Text only, no image.
export const DESIGN_FILE_LINES = Object.freeze([
  "File: hallowin_draft.png",
  "Path: Private/designs/hallowin_draft.png",
  "Author: Mira Hale",
  "Created: June 14, 2025",
  "Note: On September 30, 2025, the Vellum Labs investor pitch credited this design to Daniel Corvin.",
]);
