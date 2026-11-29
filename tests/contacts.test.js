// Unit tests for the Contacts app (src/apps/contacts.js) on the fake DOM.
// Validates: Requirements 7.5, 7.6, 7.7, 7.8, 11.3, 13.2
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDoc } from "./fakeDom.js";
import { renderContacts, contactCardLabel } from "../src/apps/contacts.js";
import { CONTACT_CARDS } from "../src/chapters/chapter3.js";

// Renders the given cards into a fresh content element.
function render(cards) {
  const doc = makeDoc();
  const content = doc.createElement("div");
  const section = renderContacts(content, { cards, doc });
  return { doc, content, section };
}

// Returns the [name, detail] visible texts of one card.
function cardTexts(li) {
  const name = li.querySelector("p.contact-card__name");
  const detail = li.querySelector("p.contact-card__detail");
  return [name.textContent, detail.textContent];
}

test("renders a list with the four cards in order and matching labels", () => {
  const { content, section } = render(CONTACT_CARDS);
  assert.equal(content.children.length, 1);
  assert.equal(content.children[0], section);

  const list = section.querySelector('ul[role="list"]');
  assert.ok(list, "expected a ul with role=list");
  assert.equal(list.getAttribute("role"), "list");

  const items = list.children;
  assert.equal(items.length, 4);
  items.forEach((li, i) => {
    const card = CONTACT_CARDS[i];
    assert.equal(li.tagName, "LI");
    assert.equal(li.getAttribute("aria-label"), contactCardLabel(card));
    assert.deepEqual(cardTexts(li), [card.name, card.detail]);
  });

  assert.deepEqual(
    items.map((li) => li.getAttribute("aria-label")),
    ["Iris Navarro, QA Lead", "Tomas Reyes, Sound Designer", "Daniel Corvin, never replied", "Developer"],
  );
});

test("the blank card has an empty name line and the label Developer", () => {
  const { section } = render(CONTACT_CARDS);
  const blank = section.querySelectorAll("li")[3];
  assert.deepEqual(cardTexts(blank), ["", "Developer"]);
  assert.equal(blank.getAttribute("aria-label"), "Developer");
  assert.ok(blank.classList.contains("contact-card--blank"));
});

test("cards are text only and the section is focusable", () => {
  const { section } = render(CONTACT_CARDS);
  assert.equal(section.querySelectorAll("img, a, svg").length, 0);
  assert.equal(section.getAttribute("tabindex"), "0");
});

test("a card name with markup renders as plain text", () => {
  const card = { name: "<b>x</b>", detail: "QA Lead" };
  const { section } = render([card]);
  const li = section.querySelector("li");
  assert.deepEqual(cardTexts(li), ["<b>x</b>", "QA Lead"]);
  assert.equal(li.getAttribute("aria-label"), "<b>x</b>, QA Lead");
  assert.equal(section.querySelectorAll("b").length, 0);
});
