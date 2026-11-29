// Chapter 2 puzzle definition and messages.db text. Pure data, no DOM, no imports.

// The name the messages are signed with. Reversed, it is the answer.
export const CHAPTER2_SIGNATURE = "nivroc_n";

export const CHAPTER2_PUZZLE = {
  id: "chapter2",
  fileId: "messages.db",
  lesson: [
    "Text is a sequence of characters.",
    "text[::-1] reads it backwards.",
  ],
  prompt:
    "The messages are signed with a name written backwards. Fill in the blank so the script prints the real name.",
  starterCode: 'signature = "nivroc_n"\nprint(___)',
  expectedOutput: "n_corvin",
  hints: [
    "Try reading the signature backwards.",
    "Slicing with a step of -1 reverses text.",
    "print(signature[::-1])",
  ],
  successText: "Access granted. messages.db is open.",
  wrongText: "That is not the real name. messages.db stays locked.",
  hintKey: "chapter2HintLevel",
};

// Late-night messages shown in the Messages_Window, in order.
export const MESSAGE_LINES = Object.freeze([
  "[00:14] Hi Mira. Working late again? So am I. - nivroc_n",
  "[01:02] I read your commit notes tonight. Very tidy work. - nivroc_n",
  "[01:47] Your desk lamp is still on. You should get some rest. - nivroc_n",
  "[02:30] I would love to see what you found. Only if you want to share. - nivroc_n",
  "[03:05] You moved some files today. I noticed. - nivroc_n",
  "[03:41] No reply again. That's fine. I'm patient too. - nivroc_n",
]);
