// Feature: hallowin-inner-thoughts, the three story changes
// **Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5, 10.1, 10.2, 11.1, 11.2, 11.5, 11.6, 15.2**
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { DIARY_LINES } from "../src/chapters/chapter1.js";
import { NOTE_LINES, NOTE_TEXT, renderNotes, showStickyNote } from "../src/apps/notes.js";
import { CONSOLE_LINES, logConsoleMessage } from "../src/game/devConsole.js";
import { makeDoc } from "./fakeDom.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// Literal originals from git HEAD before this feature.
const OLD_DIARY_FIRST_SEVEN = [
  "October 30. I keep telling myself I'm being silly.",
  "Someone from work keeps messaging me after midnight. Same few words, every night.",
  "The username is odd: n_corvin. Nobody on my team has ever heard of it.",
  "I don't think he wants my code. I think he wants what I found.",
  "So I hid it. Not in the cloud. Inside the computer, where only a patient person will look.",
  "If you're reading this, you were patient. Thank you.",
  "Next, open messages.db. Some of what I kept is in there. If I stop writing, don't stop looking. - M",
];
const NEW_DIARY_LAST =
  "They took my name off our team page. If you need proof I existed, it's still there: /vellum-labs/team";

const OLD_NOTE_LINES = [
  "If you're reading this, you found my laptop.",
  "My name is Mira. If I'm not back by Halloween, something happened to me.",
  "Everything I know is locked inside this computer. I locked it myself, on purpose.",
  "To open a file, you must solve the problem it asks. It's Python. Don't be scared. I'll teach you everything you need.",
  "Take your time. Read the emails. Learn. Then solve.",
  "And if the computer starts acting strange... don't panic. It's only trying to help you.",
  "Probably.",
  "- Mira",
];
const NOTE_PS = "P.S. Not everything I left is on the screen.";

// Renders a Notes window body the way the Desktop does for a story file.
function renderWindow(options) {
  const doc = makeDoc();
  const content = doc.createElement("div");
  const article = renderNotes(content, { ...options, doc });
  return { content, article };
}

// Every element of a rendered tree, including the root.
function allElements(root) {
  return [root, ...root.descendants()];
}

// ---------------------------------------------------------------------------
// Diary (Requirement 9.1, 9.2, 9.3)
// ---------------------------------------------------------------------------

test("diary keeps the first seven lines and ends with the new team page line", () => {
  assert.equal(DIARY_LINES.length, 8);
  assert.deepEqual(DIARY_LINES.slice(0, 7), OLD_DIARY_FIRST_SEVEN);
  assert.equal(DIARY_LINES[7], NEW_DIARY_LAST);
});

test("mira_diary.txt window shows the address as plain text in a p", () => {
  const { content, article } = renderWindow({ lines: DIARY_LINES, handwriting: false });
  const paragraphs = article.querySelectorAll("p");
  assert.deepEqual(paragraphs.map((p) => p.textContent), [...DIARY_LINES]);

  const withAddress = paragraphs.filter((p) => p.textContent.includes("/vellum-labs/team"));
  assert.equal(withAddress.length, 1);
  assert.equal(withAddress[0].textContent, NEW_DIARY_LAST);
  assert.equal(withAddress[0].children.length, 0);

  // No link element and no click handler anywhere in the window body.
  assert.equal(content.querySelectorAll("a").length, 0);
  for (const el of allElements(content)) {
    assert.notEqual(el.tagName, "A");
    assert.equal((el.listeners.click || []).length, 0);
    assert.equal(el.getAttribute("href"), null);
  }
});

// ---------------------------------------------------------------------------
// note.txt postscript (Requirement 10.1, 10.2)
// ---------------------------------------------------------------------------

test("NOTE_LINES is the eight old lines plus the P.S. line", () => {
  assert.deepEqual([...NOTE_LINES], [...OLD_NOTE_LINES, NOTE_PS]);
  assert.equal(NOTE_TEXT, [...OLD_NOTE_LINES, NOTE_PS].join("\n"));
});

test("Sticky_Note shows nine lines with the P.S. after - Mira", () => {
  const doc = makeDoc();
  const parent = doc.createElement("div");
  const note = showStickyNote({ parent, doc, load: () => ({}), save: () => {} });
  const lines = note.element
    .querySelectorAll("p.sticky-note__line")
    .map((p) => p.textContent);
  assert.equal(lines.length, 9);
  assert.deepEqual(lines, [...OLD_NOTE_LINES, NOTE_PS]);
  assert.equal(lines.indexOf("- Mira") + 1, lines.indexOf(NOTE_PS));
});

test("note.txt window shows nine lines with the P.S. after - Mira", () => {
  const { article } = renderWindow({ lines: NOTE_LINES, handwriting: true });
  const lines = article.querySelectorAll("p").map((p) => p.textContent);
  assert.equal(lines.length, 9);
  assert.deepEqual(lines, [...OLD_NOTE_LINES, NOTE_PS]);
  assert.equal(lines[7], "- Mira");
  assert.equal(lines[8], NOTE_PS);
});

test("renderNotes without thought keeps the old article class", () => {
  assert.equal(
    renderWindow({ lines: NOTE_LINES, handwriting: true }).article.className,
    "notes-article notes-article--handwriting",
  );
  assert.equal(
    renderWindow({ lines: DIARY_LINES, handwriting: false }).article.className,
    "notes-article",
  );
  assert.equal(
    renderWindow({ lines: ["x"], handwriting: false, thought: false }).article.className,
    "notes-article",
  );
});

// ---------------------------------------------------------------------------
// Console_Message (Requirement 11.1, 11.2, 11.6)
// ---------------------------------------------------------------------------

test("CONSOLE_LINES is exactly the four lines", () => {
  assert.deepEqual([...CONSOLE_LINES], [
    "If you can read this, you're already learning.",
    "They erased me from the team page. Look at what's left.",
    "I'm not where they think I am.",
    "\u2014 M",
  ]);
});

test("logConsoleMessage logs one plain string per call, one call per line", () => {
  const calls = [];
  const logger = { log: (...args) => calls.push(args) };
  assert.equal(logConsoleMessage(logger), true);
  assert.equal(calls.length, 4);
  calls.forEach((args, i) => {
    assert.equal(args.length, 1);
    assert.equal(typeof args[0], "string");
    assert.equal(args[0], CONSOLE_LINES[i]);
  });
});

// ---------------------------------------------------------------------------
// GitHub Pages resolution of the Team_Page (Requirement 9.4, 9.5)
// ---------------------------------------------------------------------------

test("Pages_Workflow still copies vellum-labs, src, and assets into _site", () => {
  const yml = readFileSync(join(ROOT, ".github/workflows/pages.yml"), "utf8");
  const copy = yml.split(/\r?\n/).map((l) => l.trim()).find((l) => /^cp -r .*_site\/?$/.test(l));
  assert.ok(copy, "a cp -r line into _site");
  const parts = copy.split(/\s+/);
  for (const dir of ["vellum-labs", "assets", "src"]) assert.ok(parts.includes(dir), dir);
});

test("team.html loads its files by relative paths that resolve the same with or without .html", () => {
  const html = readFileSync(join(ROOT, "vellum-labs/team.html"), "utf8");
  const refs = [...html.matchAll(/\b(?:href|src)="([^"]+)"/g)].map((m) => m[1]);

  assert.ok(refs.includes("team.css"));
  assert.ok(refs.includes("team.js"));
  const images = refs.filter((r) => /^\.\.\/assets\/images\/team-[a-z]+\.svg$/.test(r));
  assert.equal(images.length, 4);

  const base = "https://owner.github.io/repo/";
  for (const ref of refs) {
    assert.ok(!ref.startsWith("/"), `no leading slash: ${ref}`);
    assert.ok(!/^[a-z]+:/i.test(ref), `relative: ${ref}`);
    const a = new URL(ref, `${base}vellum-labs/team`).href;
    const b = new URL(ref, `${base}vellum-labs/team.html`).href;
    assert.equal(a, b, ref);
    assert.ok(a.startsWith(base), `stays inside the site: ${ref}`);
    // The resolved file exists in the repository layout that is published.
    const local = join(ROOT, a.slice(base.length));
    assert.ok(existsSync(local), `exists: ${ref}`);
  }

  // team.js imports by relative path too, so the module graph resolves the same.
  const js = readFileSync(join(ROOT, "vellum-labs/team.js"), "utf8");
  const imports = [...js.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
  for (const spec of imports) {
    assert.ok(spec.startsWith("./") || spec.startsWith("../"), `relative import: ${spec}`);
    const href = new URL(spec, `${base}vellum-labs/team.js`).href;
    assert.ok(href.startsWith(base));
    assert.ok(existsSync(join(ROOT, href.slice(base.length))), `exists: ${spec}`);
  }
});

// ---------------------------------------------------------------------------
// No developer-tool detection (Requirement 11.5)
// ---------------------------------------------------------------------------

// Lists every file under `dir`, recursively.
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

test("no file under src/ or vellum-labs/ has debugger, outerWidth, or outerHeight", () => {
  const files = [...walk(join(ROOT, "src")), ...walk(join(ROOT, "vellum-labs"))];
  assert.ok(files.length > 0);
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    assert.doesNotMatch(text, /\bdebugger\b/, file);
    assert.ok(!text.includes("outerWidth"), file);
    assert.ok(!text.includes("outerHeight"), file);
  }
});
