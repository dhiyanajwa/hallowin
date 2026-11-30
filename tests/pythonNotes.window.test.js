// Note_Window tests for renderNoteWindow in src/apps/pythonNotes.js
// (R5.1, R5.2, R5.3, R5.4, R5.5, R12.2e).
// Renderer cases (task 8.3) come first. Desktop "Try it" cases (task 11.2)
// are appended at the end of this file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makeDoc } from "./fakeDom.js";
import { PYTHON_NOTES } from "../src/game/pythonNotesCatalog.js";
import { renderNoteWindow } from "../src/apps/pythonNotes.js";

// Renders one Note into a fresh fake DOM container.
function render(note, opts = {}) {
  const doc = makeDoc();
  const contentEl = doc.createElement("div");
  doc.body.appendChild(contentEl);
  const result = renderNoteWindow(contentEl, { note, doc, announce: () => {}, ...opts });
  return { doc, contentEl, result, root: result.element };
}

const has = (el, cls) => el.classList.contains(cls);

// The article built by the Notes_Renderer inside the Note_Window.
function articleOf(root) {
  const article = root.querySelector("article");
  assert.ok(article, "the Note_Window holds an article");
  return article;
}

// Names one article child by its part class, so the order can be compared.
function partKind(el) {
  if (has(el, "python-note__title")) return "title";
  if (has(el, "python-note__explanation")) return "explanation";
  if (has(el, "python-note__label")) return `label:${el.textContent}`;
  if (has(el, "python-note__code")) return "code";
  if (has(el, "python-note__output")) return "output";
  if (has(el, "python-note__try-line")) return "try-line";
  if (has(el, "python-note__closing")) return "closing";
  return `unknown:${el.tagName}.${el.className}`;
}

// Expected part order of R5.1 for one Note.
function expectedKinds(note) {
  return [
    "title",
    ...note.explanation.map(() => "explanation"),
    "label:Example",
    "code",
    "label:Output",
    "output",
    "try-line",
    "closing",
  ];
}

// Every text node value under an element, in document order.
function allText(el) {
  return [el, ...el.descendants()].map((e) => e.textContent).join("\n");
}

// A Note that is not in the frozen catalog, with markup in every Note_Text.
const STUB_NOTE = {
  id: "stub",
  fileName: "99_<b>stub</b>.txt",
  unlockChapter: 0,
  title: "<b>bold</b> title",
  explanation: ["Line with <b>bold</b> text.", "A link www.example.test and <i>tag</i>."],
  exampleCode: ['print("<b>bold</b>")', '    print("  two  spaces  ")'],
  exampleOutput: ["<b>bold</b>", "  two  spaces  "],
  tryItLine: "Try <b>bold</b> here.",
  closingLine: "<b>bold</b> closing https://example.test",
};

for (const note of PYTHON_NOTES) {
  test(`${note.fileName}: parts appear in the R5.1 order, then the Try it button`, () => {
    const { root, contentEl } = render(note);
    assert.equal(root.tagName, "DIV");
    assert.ok(has(root, "python-note"));
    assert.ok(contentEl.contains(root), "the window is added to the content element");

    // The article comes first, the actions row with the button last.
    assert.equal(root.children.length, 2);
    const [article, actions] = root.children;
    assert.equal(article.tagName, "ARTICLE");
    assert.ok(has(actions, "python-note__actions"));

    assert.deepEqual(article.children.map(partKind), expectedKinds(note));

    // Prose texts equal the Note texts, in order.
    const prose = article.children.filter((el) => el.tagName === "P" && !has(el, "python-note__label"));
    assert.deepEqual(
      prose.map((p) => p.textContent),
      [note.title, ...note.explanation, note.tryItLine, note.closingLine],
    );

    // The Try_It_Button is the only child of the actions row.
    assert.equal(actions.children.length, 1);
    const button = actions.children[0];
    assert.equal(button.tagName, "BUTTON");
    assert.equal(button.type, "button");
    assert.equal(button.textContent, "Try it");
  });

  test(`${note.fileName}: title, explanation, Try_It_Line and Closing_Line come from the Notes_Renderer`, () => {
    const article = articleOf(render(note).root);
    assert.ok(has(article, "notes-article"), "article has the Notes_Renderer class");
    const prose = article.children.filter((el) => !has(el, "python-note__label") && el.tagName === "P");
    assert.equal(prose.length, note.explanation.length + 3);
    for (const p of prose) {
      assert.ok(has(p, "notes-article__line"), `prose line "${p.textContent}" is a Notes_Renderer line`);
    }
  });

  test(`${note.fileName}: code and output are monospace pre blocks with kept spaces and line breaks`, () => {
    const article = articleOf(render(note).root);
    const code = article.children.find((el) => has(el, "python-note__code"));
    const output = article.children.find((el) => has(el, "python-note__output"));
    for (const [el, lines] of [
      [code, note.exampleCode],
      [output, note.exampleOutput],
    ]) {
      // A pre element keeps white space; the shared class gets the monospace font.
      assert.equal(el.tagName, "PRE");
      assert.ok(has(el, "python-note__pre"));
      assert.equal(el.textContent, lines.join("\n"));
      assert.equal(el.children.length, 0, "the block holds text only");
    }
    // Indented lines keep their exact leading spaces.
    const codeLines = code.textContent.split("\n");
    note.exampleCode.forEach((line, i) => {
      const lead = /^ */.exec(line)[0].length;
      assert.equal(/^ */.exec(codeLines[i])[0].length, lead);
    });
  });

  test(`${note.fileName}: the article is focusable and named by the Note_File_Name`, () => {
    const article = articleOf(render(note).root);
    assert.equal(article.getAttribute("tabindex"), "0");
    assert.equal(article.getAttribute("aria-label"), note.fileName);
  });

  test(`${note.fileName}: no link, markup, or HTML parsing is created`, () => {
    const { root } = render(note);
    const nodes = root.descendants();
    assert.equal(nodes.filter((e) => e.tagName === "A").length, 0, "no automatic link");
    for (const e of [root, ...nodes]) {
      assert.equal(e.innerHTML, undefined, `innerHTML is never set on ${e.tagName}`);
    }
    const tags = new Set(nodes.map((e) => e.tagName));
    for (const tag of tags) {
      assert.ok(["ARTICLE", "P", "PRE", "DIV", "BUTTON"].includes(tag), `unexpected element ${tag}`);
    }
  });

  test(`${note.fileName}: the Try it button calls onTryIt once per click`, () => {
    let calls = 0;
    const { root } = render(note, { onTryIt: () => calls++ });
    const button = root.querySelector("button.python-note__try");
    assert.ok(button);
    assert.equal(calls, 0, "rendering does not call onTryIt");
    button.dispatch("click");
    assert.equal(calls, 1);
    button.dispatch("click");
    assert.equal(calls, 2);
  });
}

test("stubbed Note: markup in every Note_Text renders as literal text", () => {
  const { root } = render(STUB_NOTE);
  const nodes = root.descendants();
  assert.equal(nodes.filter((e) => e.tagName === "B").length, 0, "no b element");
  assert.equal(nodes.filter((e) => e.tagName === "I").length, 0, "no i element");
  assert.equal(nodes.filter((e) => e.tagName === "A").length, 0, "no link element");

  const article = articleOf(root);
  assert.equal(article.getAttribute("aria-label"), STUB_NOTE.fileName);
  assert.deepEqual(article.children.map(partKind), expectedKinds(STUB_NOTE));
  const byKind = (kind) => article.children.filter((el) => partKind(el) === kind);
  assert.equal(byKind("title")[0].textContent, "<b>bold</b> title");
  assert.deepEqual(byKind("explanation").map((p) => p.textContent), STUB_NOTE.explanation);
  assert.equal(byKind("code")[0].textContent, STUB_NOTE.exampleCode.join("\n"));
  assert.equal(byKind("output")[0].textContent, STUB_NOTE.exampleOutput.join("\n"));
  assert.equal(byKind("try-line")[0].textContent, STUB_NOTE.tryItLine);
  assert.equal(byKind("closing")[0].textContent, STUB_NOTE.closingLine);
  assert.ok(allText(root).includes("<b>bold</b>"));
});

test("the module never writes HTML strings into the DOM", () => {
  const src = readFileSync(new URL("../src/apps/pythonNotes.js", import.meta.url), "utf8");
  for (const word of ["innerHTML", "outerHTML", "insertAdjacentHTML", "createContextualFragment"]) {
    assert.ok(!src.includes(word), `pythonNotes.js does not use ${word}`);
  }
});

// Task 11.2: Desktop "Try it" cases through the real mountDesktop go below.
// Imports for the Desktop cases (ES imports are hoisted, so they work here).
import { mock } from "node:test";
import { mountDesktop } from "../src/os/desktop.js";
import { defaultProgress } from "../src/game/progress.js";
import { applyCalmMode } from "../src/os/controls.js";
import { keyEvent } from "./fakeDom.js";

const SCRATCHPAD_ID = "app:scratchpad";

// Fake Python_Runner: run() records the code, goes to "running", and returns
// a promise the test settles with finish().
function makeFakeRunner() {
  return {
    status: "ready",
    onStatusChange: null,
    calls: [],
    runs: [],
    run(code) {
      this.calls.push(code);
      let resolve;
      const promise = new Promise((r) => {
        resolve = r;
      });
      this.runs.push(resolve);
      this.setStatus("running");
      return promise;
    },
    restart() {
      return Promise.resolve();
    },
    setStatus(next) {
      this.status = next;
      if (typeof this.onStatusChange === "function") this.onStatusChange(next);
    },
    // Ends run i like the real runner: back to "ready", then resolve.
    finish(i, stdout) {
      this.setStatus("ready");
      this.runs[i]({ stdout });
    },
  };
}

// Lets promise handlers run (microtasks only, no timers).
async function flush() {
  for (let i = 0; i < 10; i += 1) await null;
}

// Mounts the real Desktop at Chapter_Level 6 with Tutorial_Done, so every
// Note is unlocked. The real Note_Window and Scratchpad renderers are used.
function desktopFixture() {
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live; // the shared Unlock_Dialog looks up #live-region
  globalThis.document = doc;
  const root = doc.createElement("div");
  const progress = {
    ...defaultProgress(),
    tutorialComplete: true,
    chapter1Complete: true,
    chapter2Complete: true,
    chapter3Complete: true,
    chapter4Complete: true,
    chapter5Complete: true,
    chapter6Complete: true,
  };
  const runner = makeFakeRunner();
  let keystrokes = 0;
  const desktop = mountDesktop(root, {
    doc,
    progress: structuredClone(progress),
    runner,
    loadProgress: () => structuredClone(progress),
    saveProgress: () => {},
    playSuccessChime: () => {},
    noteKeystroke: () => {
      keystrokes += 1;
    },
    screen: () => ({ width: 1280, height: 720 }),
    openPuzzleDialog: () => ({ close() {} }),
  });
  return { doc, desktop, runner, keystrokes: () => keystrokes };
}

// Runs `fn` with mocked setTimeout and always tears the Desktop down.
async function withTryItDesktop(fn) {
  mock.timers.enable({ apis: ["setTimeout"] });
  const f = desktopFixture();
  try {
    await fn(f);
  } finally {
    f.desktop.destroy();
    applyCalmMode(false);
    mock.timers.reset();
  }
}

const windowIdsOf = (f) => Object.keys(f.desktop.wm.getState().windows);
const windowElOf = (f, id) => f.desktop.element.querySelector(`div.window[data-window-id="${id}"]`);
const scratchpadCount = (f) => windowIdsOf(f).filter((id) => id === SCRATCHPAD_ID).length;

// Opens a Note's window through openFile and presses its "Try it" button.
function pressTryIt(f, note) {
  f.desktop.openFile(note.fileName);
  const noteEl = windowElOf(f, `note:${note.fileName}`);
  assert.ok(noteEl, `${note.fileName} window is open`);
  const button = noteEl.querySelector("button.python-note__try");
  assert.ok(button, `${note.fileName} has a Try it button`);
  button.dispatch("click");
}

// The Scratchpad parts inside its window.
function scratchpadParts(f) {
  const el = windowElOf(f, SCRATCHPAD_ID);
  assert.ok(el, "the Scratchpad window is in the DOM");
  return {
    el,
    codeBox: el.querySelector("textarea.scratchpad__code-box"),
    runButton: el.querySelector("button.scratchpad__run"),
    status: el.querySelector("p.scratchpad__status"),
    output: el.querySelector("pre.scratchpad__output"),
  };
}

// Code_Box, Output_Area, focus, and window checks shared by both cases.
function assertPrefilled(f, note, parts) {
  const state = f.desktop.wm.getState();
  assert.equal(scratchpadCount(f), 1, "exactly one Scratchpad window");
  assert.equal(state.windows[SCRATCHPAD_ID].title, "Scratchpad");
  assert.equal(state.focusedId, SCRATCHPAD_ID, "the Scratchpad window is focused");
  assert.ok(parts.codeBox, "the Scratchpad has a Code_Box");
  assert.equal(parts.codeBox.value, note.exampleCode.join("\n"), "the Code_Box holds exactly the example code");
  assert.deepEqual(parts.codeBox.value.split("\n"), [...note.exampleCode]);
  assert.equal(parts.output.textContent, "", "the Output_Area is empty");
  assert.equal(f.doc.activeElement, parts.codeBox, "focus is in the Code_Box");
}

for (const note of PYTHON_NOTES) {
  test(`Desktop: ${note.fileName} "Try it" with the Scratchpad closed opens it prefilled and focused`, async () => {
    await withTryItDesktop(async (f) => {
      assert.equal(scratchpadCount(f), 0, "no Scratchpad before Try it");
      pressTryIt(f, note);
      const parts = scratchpadParts(f);
      assertPrefilled(f, note, parts);
      assert.equal(parts.runButton.disabled, false, "the ready runner enables Run");
      assert.deepEqual(f.runner.calls, [], "Try it runs nothing by itself");
      assert.deepEqual(windowIdsOf(f).sort(), [SCRATCHPAD_ID, `note:${note.fileName}`].sort());

      // Running now passes the example code to the runner unchanged.
      parts.runButton.dispatch("click");
      assert.deepEqual(f.runner.calls, [note.exampleCode.join("\n")]);
    });
  });
}

test('Desktop: "Try it" keeps the exact four-space indents of 05, 06, and 07', async () => {
  const indented = PYTHON_NOTES.filter((n) => /^0[567]_/.test(n.fileName));
  assert.equal(indented.length, 3);
  for (const note of indented) {
    await withTryItDesktop(async (f) => {
      pressTryIt(f, note);
      const lines = scratchpadParts(f).codeBox.value.split("\n");
      const leads = lines.map((line) => /^[ \t]*/.exec(line)[0]);
      assert.ok(leads.includes("    "), `${note.fileName} has an indented line`);
      for (const lead of leads) {
        assert.ok(lead === "" || lead === "    ", `${note.fileName} indent is "" or four spaces, got ${JSON.stringify(lead)}`);
      }
      assert.ok(!lines.join("\n").includes("\t"), "no tab character");
      assert.deepEqual(leads, note.exampleCode.map((line) => /^ */.exec(line)[0]));
    });
  }
});

PYTHON_NOTES.forEach((first, i) => {
  const second = PYTHON_NOTES[(i + 1) % PYTHON_NOTES.length];
  test(`Desktop: ${second.fileName} "Try it" replaces other code and output in the open Scratchpad`, async () => {
    await withTryItDesktop(async (f) => {
      pressTryIt(f, first);
      const parts = scratchpadParts(f);

      // The player types other code and runs it; its output shows.
      const other = 'print("other")\nprint("  kept  ")';
      parts.codeBox.focus();
      parts.codeBox.value = other;
      parts.codeBox.dispatch("keydown", keyEvent("x"));
      assert.equal(f.keystrokes(), 1, "Code_Box keys reach the Desktop noteKeystroke");
      parts.runButton.dispatch("click");
      assert.deepEqual(f.runner.calls, [other]);
      f.runner.finish(0, "other\n  kept  \n");
      await flush();
      assert.equal(parts.output.textContent, "other\n  kept  \n", "the other output shows");

      // Focus moves away: another Note_Window comes to the front.
      f.desktop.openFile(second.fileName);
      assert.equal(f.desktop.wm.getState().focusedId, `note:${second.fileName}`);
      assert.notEqual(f.doc.activeElement, parts.codeBox);

      pressTryIt(f, second);
      const after = scratchpadParts(f);
      assert.equal(after.codeBox, parts.codeBox, "the same Scratchpad is reused, not rendered again");
      assert.equal(after.output, parts.output);
      assertPrefilled(f, second, after);
      assert.deepEqual(f.runner.calls, [other], "Try it starts no run");
    });
  });
});

test('Desktop: "Try it" across every Note and twice on one keeps one Scratchpad window', async () => {
  await withTryItDesktop(async (f) => {
    let codeBox = null;
    for (const note of [...PYTHON_NOTES, PYTHON_NOTES[0], PYTHON_NOTES[0]]) {
      pressTryIt(f, note);
      const parts = scratchpadParts(f);
      if (codeBox) assert.equal(parts.codeBox, codeBox, "the Scratchpad is not rendered again");
      codeBox = parts.codeBox;
      assertPrefilled(f, note, parts);
      assert.equal(f.desktop.element.querySelectorAll("textarea.scratchpad__code-box").length, 1);
    }
    assert.equal(scratchpadCount(f), 1);
    assert.equal(windowIdsOf(f).length, PYTHON_NOTES.length + 1, "seven Note_Windows and one Scratchpad");
  });
});
