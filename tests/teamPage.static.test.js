// Feature: hallowin-arg-layer, Team_Page source, title and deploy checks
// **Validates: Requirements 3.1, 3.2, 3.3, 3.5, 3.6, 3.7, 3.8, 4.1, 5.1**
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");
const html = read("vellum-labs/team.html");
const GAME_TITLE = "Searching for the Developer That Doesn't Exist";

// Every card as { attrs, body }.
const cards = [...html.matchAll(/<li class="([^"]*team-card[^"]*)" data-card="([^"]+)">([\s\S]*?)<\/li>/g)]
  .map(([, cls, id, body]) => ({ cls, id, body }));
const text = (s) => s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

test("team page keeps the two removal comments in its source", () => {
  assert.ok(html.includes("<!-- removed 2025-11-01: Mira Hale, Lead Developer, creator of HalloWin -->"));
  assert.ok(html.includes("<!-- she still exists. -->"));
});

test("team page has four cards with Daniel Corvin and a blank Developer card", () => {
  assert.equal(cards.length, 4);
  const daniel = cards.find((c) => c.id === "daniel");
  assert.equal(text(daniel.body), "Daniel Corvin Senior Developer, creator of HalloWin");
  const blank = cards.find((c) => c.id === "developer");
  assert.equal(text(blank.body), "Developer");
  assert.match(blank.body, /alt=""/);
  // Mira's name only appears in the comment, not in a visible card.
  for (const card of cards) assert.doesNotMatch(card.body, /Mira/);
});

test("every card avatar is an SVG file in assets/images that exists", () => {
  for (const card of cards) {
    const src = /<img[^>]*src="([^"]+)"/.exec(card.body)[1];
    assert.match(src, /^\.\.\/assets\/images\/[\w-]+\.svg$/);
    assert.ok(existsSync(path.join(ROOT, "vellum-labs", src)), src);
  }
  assert.ok(existsSync(path.join(ROOT, "assets/images/mira-avatar.svg")));
});

test("team page footer has the fiction disclaimer", () => {
  assert.match(
    html,
    /<footer[^>]*>\s*<p>Vellum Labs is part of the HalloWin story\. All characters are fictional\.<\/p>\s*<\/footer>/,
  );
});

test("team page has no links, no absolute URLs and no root-absolute paths", () => {
  assert.doesNotMatch(html, /<a[\s>]/i);
  assert.doesNotMatch(html, /https?:|\/\//i);
  for (const [, value] of html.matchAll(/(?:src|href)="([^"]*)"/g)) {
    assert.ok(!value.startsWith("/"), value);
  }
});

test("team page names no real platforms or companies", () => {
  assert.doesNotMatch(html, /microsoft|windows|twitter|facebook|instagram|linkedin|github|tiktok|youtube|discord/i);
});

test("team page script reads the save through teamRestore.js only", () => {
  const js = read("vellum-labs/team.js");
  const imports = [...js.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["../src/game/teamRestore.js"]);
  assert.doesNotMatch(js, /setItem|removeItem|clear\(/);
  const restore = read("src/game/teamRestore.js");
  const restoreImports = [...restore.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(restoreImports, ["./progress.js"]);
  assert.match(restore, /deserializeProgress/);
});

test("index.html title is the game title", () => {
  assert.match(read("index.html"), new RegExp(`<title>${GAME_TITLE}</title>`));
});

test("the Pages deploy copies the vellum-labs folder", () => {
  assert.match(read(".github/workflows/pages.yml"), /cp -r [^\n]*\bvellum-labs\b/);
});
