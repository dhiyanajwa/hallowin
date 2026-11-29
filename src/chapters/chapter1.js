// Chapter 1 puzzle definition and diary text. Pure data, no DOM.

export const CHAPTER1_PUZZLE = {
  id: "chapter1",
  fileId: "mira_diary.txt",
  lesson: [
    "print() shows text on the screen.",
    "A variable is a name that holds a value. Here, message holds Mira's last text.",
    "Put the variable's name inside print(...), without quotation marks, and Python prints what it holds.",
  ],
  prompt: "Mira's script is broken. Fill in the blank so it prints her last message.",
  starterCode: 'message = "I think someone is following me"\nprint(___)',
  expectedOutput: "I think someone is following me",
  hints: [
    "The first line stores Mira's message in a variable called message.",
    "Replace ___ with the name of that variable. Do not use quotation marks.",
    "print(message)",
  ],
  successText: "Access granted. mira_diary.txt is open.",
  wrongText: "That is not Mira's last message. The laptop stays locked.",
  hintKey: "chapter1HintLevel",
};

export const DIARY_LINES = [
  "October 30. I keep telling myself I'm being silly.",
  "Someone from work keeps messaging me after midnight. Same few words, every night.",
  "The username is odd: n_corvin. Nobody on my team has ever heard of it.",
  "I don't think he wants my code. I think he wants what I found.",
  "So I hid it. Not in the cloud. Inside the computer, where only a patient person will look.",
  "If you're reading this, you were patient. Thank you.",
  "Next, open messages.db. Some of what I kept is in there. If I stop writing, don't stop looking. - M",
  "They took my name off our team page. If you need proof I existed, it's still there: /vellum-labs/team",
];
