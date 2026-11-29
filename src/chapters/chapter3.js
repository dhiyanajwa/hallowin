// Chapter 3 puzzle definition and contact cards. Pure data, no DOM.

// The list in the starter code. Tests compute the answer from it (index 2).
export const CHAPTER3_CONTACT_NAMES = Object.freeze([
  "Iris Navarro",
  "Tomas Reyes",
  "Daniel Corvin",
  "Mira Hale",
]);

export const CHAPTER3_PUZZLE = {
  id: "chapter3",
  fileId: "contacts.zip",
  lesson: [
    "A list holds items in order.",
    "Counting starts at 0, so the third item is [2].",
  ],
  prompt: "One of Mira's contacts never replied. Fill in the blank so the script prints that contact's name.",
  starterCode:
    'contacts = ["Iris Navarro", "Tomas Reyes", "Daniel Corvin", "Mira Hale"]\n' +
    "# The third contact never replied.\n" +
    "print(contacts[___])",
  expectedOutput: "Daniel Corvin",
  hints: [
    "Lists start counting at 0.",
    "The third item has index 2.",
    "print(contacts[2])",
  ],
  successText: "Access granted. contacts.zip is open.",
  wrongText: "That is not the contact who never replied. contacts.zip stays locked.",
  hintKey: "chapter3HintLevel",
};

// Cards shown in the contacts.zip window, in order. Text only.
export const CONTACT_CARDS = Object.freeze([
  Object.freeze({ name: "Iris Navarro", detail: "QA Lead" }),
  Object.freeze({ name: "Tomas Reyes", detail: "Sound Designer" }),
  Object.freeze({ name: "Daniel Corvin", detail: "never replied" }),
  // Blank_Contact_Card: no name, only "Developer".
  Object.freeze({ name: "", detail: "Developer" }),
]);
