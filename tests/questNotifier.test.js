import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDoc, keyEvent } from "./fakeDom.js";
import { installQuestNotifier } from "../src/os/questNotifier.js";
import {
  TOAST_VISIBLE_MS,
  NEXT_TOAST_GAP_MS,
  WALLPAPER_GAP_MIN_MS,
  WALLPAPER_GAP_MAX_MS,
  TYPING_RECHECK_MS,
  IDLE_PERIOD_MS,
} from "../src/game/questEngine.js";
import { getQuest } from "../src/game/quests.js";
import { defaultProgress } from "../src/game/progress.js";
import { createScareGate, TYPING_WINDOW_MS } from "../src/game/scares.js";

// Quest_Notifier with a fake DOM and a fake clock.
// Requirements 4.5, 4.6, 4.7, 4.9, 5.8, 5.9, 7.1, 7.2, 7.3, 7.5, 7.6, 7.7, 7.8,
// 7.9, 7.10, 8.1, 8.2, 8.3, 8.8, 8.10, 9.10, 11.12, 12.3.

const DOC_EVENTS = ["keydown", "pointerdown", "wheel", "visibilitychange", "focusin"];
const copy = (v) => JSON.parse(JSON.stringify(v));

// --- fake-DOM helpers that tests/fakeDom.js does not have ---

// Gives one element a live `isConnected`: true while it hangs under `root`.
function trackConnected(el, root) {
  Object.defineProperty(el, "isConnected", {
    configurable: true,
    get() {
      for (let n = el; n; n = n.parentNode) if (n === root) return true;
      return false;
    },
  });
  return el;
}

// Moves focus like a browser: focusout on the old element, then focusin on the
// new one (bubbling through the elements) and on the document.
function moveFocus(doc, el) {
  const prev = doc.activeElement;
  if (prev === el) return;
  if (prev && typeof prev.dispatch === "function") prev.dispatch("focusout", { relatedTarget: el });
  el.focus();
  el.dispatch("focusin", { relatedTarget: prev });
  doc.dispatch("focusin", { target: el, relatedTarget: prev });
}

// --- harness ---

// Installs a notifier with injected clock, timers, progress store and callbacks.
function setup({
  stored = defaultProgress(),
  chapter1Complete = false,
  saveThrows = false,
  wallpaperVisible = false,
  hidden = false,
} = {}) {
  const doc = makeDoc();
  let clock = 5_000_000;
  let calm = false;
  let nextId = 1;
  const timers = new Map();
  const gate = createScareGate({ now: () => clock, isCalmMode: () => calm });

  const toastHost = doc.createElement("div");
  toastHost.className = "desktop__toasts";
  doc.body.append(toastHost);
  const outside = (label) => {
    const el = trackConnected(doc.createElement("button"), doc.body);
    el.textContent = label;
    doc.body.append(el);
    return el;
  };

  const s = {
    doc,
    gate,
    toastHost,
    iconA: outside("Recycle Bin"),
    grid: outside("Desktop icons"),
    win: outside("Window"),
    announced: [],
    saves: [],
    shows: [], // { id, el, at } for every rendered toast
    calls: { openApp: [], openFile: [], fallback: 0 },
    onOpenApp: null,
    onOpenFile: null,
    progress: { ...defaultProgress(), chapter1Complete },
    stored: copy(stored),
    timers,
    now: () => clock,
  };

  const realAppend = toastHost.append.bind(toastHost);
  toastHost.append = (...nodes) => {
    for (const el of nodes) s.shows.push({ id: el.dataset.questId, el, at: clock });
    realAppend(...nodes);
  };

  if (hidden) doc.visibilityState = "hidden";

  s.q = installQuestNotifier({
    toastHost,
    doc,
    announce: (text) => s.announced.push(text),
    isTyping: () => gate.isTyping(),
    loadProgress: () => copy(s.stored),
    saveProgress: (p) => {
      s.saves.push(copy(p));
      if (saveThrows) throw new Error("storage full");
      s.stored = copy(p);
    },
    getProgress: () => s.progress,
    openApp: (id) => {
      s.calls.openApp.push(id);
      if (s.onOpenApp) s.onOpenApp(id);
    },
    openFile: (id) => {
      s.calls.openFile.push(id);
      if (s.onOpenFile) s.onOpenFile(id);
    },
    focusFallback: () => {
      s.calls.fallback += 1;
      s.grid.focus();
    },
    isWallpaperToastVisible: () => wallpaperVisible,
    now: () => clock,
    setTimer: (fn, ms) => {
      const id = nextId++;
      timers.set(id, { fn, at: clock + ms });
      return id;
    },
    clearTimer: (id) => timers.delete(id),
  });

  // Runs due timers in time order, then lands on now + ms.
  s.advance = (ms) => {
    const end = clock + ms;
    for (let guard = 0; guard < 10_000; guard += 1) {
      let due = null;
      for (const entry of timers) if (entry[1].at <= end && (!due || entry[1].at < due[1].at)) due = entry;
      if (!due) break;
      timers.delete(due[0]);
      clock = Math.max(clock, due[1].at);
      due[1].fn();
    }
    clock = end;
  };
  // Moves the clock without running timers (an input arriving at that instant).
  s.setClock = (t) => {
    clock = t;
  };
  s.setCalm = (on) => {
    calm = on;
    doc.documentElement.classList.toggle("calm-mode", on);
  };
  s.toast = () => toastHost.children[0] || null;
  s.visibleId = () => (s.toast() ? s.toast().dataset.questId : null);
  s.body = () => s.toast().querySelector("button.quest-toast__body");
  s.closeBtn = () => s.toast().querySelector("button.toast__close");
  s.focus = (el) => moveFocus(doc, el);
  // Mouse click: pointerdown reaches the document first, then the click.
  s.click = (el) => {
    doc.dispatch("pointerdown", { target: el });
    return el.dispatch("click");
  };
  // Keystroke: capture listener on the document, then the target (bubbling),
  // then main.js's bubble-phase listener that notes the keystroke on the gate.
  s.press = (el, key) => {
    doc.dispatch("keydown", keyEvent(key, { target: el || doc.body }));
    const e = el ? el.dispatch("keydown", keyEvent(key)) : null;
    gate.noteKeystroke();
    return e;
  };
  s.shownIds = () => s.q.getState().shownIds;
  s.notify = (type, extra = {}) => s.q.notify({ type, ...extra });
  return s;
}

// Shows find-diary (Desktop_Shown_Event with Chapter 1 not complete).
function showFindDiary(s) {
  s.notify("desktopShown");
  assert.equal(s.visibleId(), "find-diary");
}

const announcement = (id) => `${getQuest(id).title}. ${getQuest(id).text}`;

// --- rendering ---

test("renders a toast quest-toast in the Toast_Host that is not a live region", () => {
  const s = setup();
  showFindDiary(s);
  assert.equal(s.toastHost.children.length, 1);
  const toast = s.toast();
  assert.equal(toast.className, "toast quest-toast");
  assert.equal(toast.dataset.questId, "find-diary");
  assert.equal(toast.dataset.kind, "quest");
  assert.equal(toast.getAttribute("role"), "group");
  for (const el of [s.toastHost, toast, ...toast.descendants()]) {
    assert.notEqual(el.getAttribute("role"), "status");
    assert.equal(el.getAttribute("aria-live"), null);
  }
  // Text only: two native buttons and spans, no images or links.
  for (const el of toast.descendants()) assert.ok(["BUTTON", "SPAN"].includes(el.tagName));
  assert.equal(s.body().type, "button");
  assert.equal(s.closeBtn().type, "button");
  assert.equal(toast.querySelector("span.quest-toast__title").textContent, getQuest("find-diary").title);
  assert.equal(toast.querySelector("span.quest-toast__text").textContent, getQuest("find-diary").text);
});

test("accessible names say quest or notification, and the body name has the title and text", () => {
  const s = setup();
  showFindDiary(s);
  assert.match(s.toast().getAttribute("aria-label"), /quest|notification/i);
  assert.match(s.closeBtn().getAttribute("aria-label"), /quest|notification/i);
  const bodyName = s.body().children.map((c) => c.textContent).join(" ");
  assert.ok(bodyName.includes(getQuest("find-diary").title));
  assert.ok(bodyName.includes(getQuest("find-diary").text));
});

// Shows every catalog notification once, closing each with the close button.
function tour(s) {
  showFindDiary(s);
  s.click(s.closeBtn());
  s.advance(IDLE_PERIOD_MS); // Idle_Reminder for find-diary
  assert.equal(s.visibleId(), "find-diary-reminder");
  s.click(s.closeBtn());
  s.notify("appOpened", { appId: "explorer" });
  s.advance(NEXT_TOAST_GAP_MS);
  assert.equal(s.visibleId(), "learn-print");
  s.click(s.closeBtn());
  s.progress.chapter1Complete = true;
  s.advance(NEXT_TOAST_GAP_MS);
  s.notify("diaryOpenedAfterSolve");
  assert.equal(s.visibleId(), "diary-unlocked");
  s.click(s.closeBtn());
  s.advance(NEXT_TOAST_GAP_MS);
  assert.equal(s.visibleId(), "messages-db");
  s.click(s.closeBtn());
}

const TOUR_IDS = ["find-diary", "find-diary-reminder", "learn-print", "diary-unlocked", "messages-db"];

test("no Microsoft product names in visible text or accessible names of any toast", () => {
  const s = setup();
  tour(s);
  assert.deepEqual(s.shows.map((x) => x.id), TOUR_IDS);
  const banned = /\b(microsoft|windows|cortana|outlook|bing|xbox|onedrive|office|teams|skype|msn|internet explorer)\b/i;
  const hostLabel = s.toastHost.getAttribute("aria-label") || "";
  assert.doesNotMatch(hostLabel, banned);
  for (const { el } of s.shows) {
    for (const node of [el, ...el.descendants()]) {
      assert.doesNotMatch(node.textContent, banned);
      assert.doesNotMatch(node.getAttribute("aria-label") || "", banned);
    }
  }
});

// --- body, close button, Enter, Escape ---

test("a body click runs the action, then closes", () => {
  const s = setup();
  showFindDiary(s);
  s.click(s.body());
  assert.deepEqual(s.calls.openApp, ["explorer"]);
  assert.deepEqual(s.calls.openFile, []);
  assert.equal(s.toast(), null);
  assert.equal(s.q.getState().visibleId, null);
  assert.deepEqual(s.shownIds(), ["find-diary"]);
});

test("a body click on a toast without an action closes it", () => {
  const s = setup({ chapter1Complete: true });
  s.notify("desktopShown"); // messages-db catch-up (R2.6)
  assert.equal(s.visibleId(), "messages-db");
  assert.equal(getQuest("messages-db").action, undefined);
  s.click(s.body());
  assert.equal(s.toast(), null);
  assert.deepEqual(s.calls, { openApp: [], openFile: [], fallback: 0 });
});

test("the close button closes without the action", () => {
  const s = setup();
  showFindDiary(s);
  s.click(s.closeBtn());
  assert.equal(s.toast(), null);
  assert.deepEqual(s.calls.openApp, []);
  assert.equal(s.q.getState().visibleId, null);
});

test("Escape on the body or the close button closes without the action", () => {
  for (const pick of ["body", "closeBtn"]) {
    const s = setup();
    showFindDiary(s);
    const el = s[pick]();
    s.focus(el);
    s.press(el, "Escape");
    assert.equal(s.toast(), null, pick);
    assert.deepEqual(s.calls.openApp, [], pick);
    assert.equal(s.q.getState().visibleId, null, pick);
  }
});

test("Enter on the body runs the action once and closes, even if a click follows", () => {
  const s = setup();
  showFindDiary(s);
  const body = s.body();
  s.focus(body);
  const e = s.press(body, "Enter");
  assert.equal(e.defaultPrevented, true);
  assert.deepEqual(s.calls.openApp, ["explorer"]);
  assert.equal(s.toast(), null);
  body.dispatch("click"); // a native click that still arrives
  assert.deepEqual(s.calls.openApp, ["explorer"]);
});

test("Enter on the close button does not run the action", () => {
  const s = setup();
  showFindDiary(s);
  s.focus(s.closeBtn());
  s.press(s.closeBtn(), "Enter");
  assert.deepEqual(s.calls.openApp, []);
});

test("an action with an unknown target closes without throwing", () => {
  const s = setup();
  showFindDiary(s);
  s.onOpenApp = (id) => {
    throw new Error(`unknown app ${id}`);
  };
  assert.doesNotThrow(() => s.click(s.body()));
  assert.equal(s.toast(), null);
  assert.equal(s.q.getState().visibleId, null);

  const t = setup({ chapter1Complete: true });
  t.notify("diaryOpenedAfterSolve");
  assert.equal(t.visibleId(), "diary-unlocked");
  t.onOpenFile = () => {
    throw new Error("unknown file");
  };
  assert.doesNotThrow(() => t.click(t.body()));
  assert.deepEqual(t.calls.openFile, ["mira_diary.txt"]);
  assert.equal(t.toast(), null);
});

test("the close after an action that already closed the toast leaves a newer toast", () => {
  const s = setup({ chapter1Complete: true });
  s.notify("diaryOpenedAfterSolve"); // diary-unlocked, then messages-db queued
  assert.equal(s.visibleId(), "diary-unlocked");
  assert.deepEqual(s.q.getState().queue, ["messages-db"]);
  // The action opens a dialog (closing the toast), the dialog closes, and the
  // next toast shows before the action returns.
  s.onOpenFile = () => {
    s.notify("dialogOpened");
    assert.equal(s.toast(), null);
    s.notify("dialogClosed");
    s.setClock(s.now() + NEXT_TOAST_GAP_MS);
    s.notify("tick");
    assert.equal(s.visibleId(), "messages-db");
  };
  s.click(s.body());
  assert.equal(s.visibleId(), "messages-db");
  assert.equal(s.q.getState().visibleId, "messages-db");
  assert.equal(s.toastHost.children.length, 1);
});

// --- auto-dismiss ---

test("auto-dismiss closes the toast after 8 s", () => {
  const s = setup();
  showFindDiary(s);
  s.advance(TOAST_VISIBLE_MS - 1);
  assert.equal(s.visibleId(), "find-diary");
  s.advance(1);
  assert.equal(s.toast(), null);
  assert.equal(s.q.getState().visibleId, null);
  assert.deepEqual(s.shownIds(), ["find-diary"]);
});

test("auto-dismiss sends the close, so the next queued toast follows", () => {
  const s = setup();
  showFindDiary(s);
  s.notify("appOpened", { appId: "explorer" });
  s.advance(TOAST_VISIBLE_MS);
  assert.equal(s.toast(), null);
  s.advance(NEXT_TOAST_GAP_MS);
  assert.equal(s.visibleId(), "learn-print");
});

test("focusin pauses auto-dismiss; leaving restarts a full 8 s", () => {
  const s = setup();
  showFindDiary(s);
  s.advance(5000);
  s.focus(s.body());
  s.advance(TOAST_VISIBLE_MS * 4);
  assert.equal(s.visibleId(), "find-diary");
  s.focus(s.iconA); // focusout with relatedTarget outside
  s.advance(TOAST_VISIBLE_MS - 1);
  assert.equal(s.visibleId(), "find-diary");
  s.advance(1);
  assert.equal(s.toast(), null);
});

test("pointerenter pauses auto-dismiss; pointerleave restarts a full 8 s", () => {
  const s = setup();
  showFindDiary(s);
  s.advance(7000);
  s.toast().dispatch("pointerenter");
  s.advance(TOAST_VISIBLE_MS * 4);
  assert.equal(s.visibleId(), "find-diary");
  s.toast().dispatch("pointerleave");
  s.advance(TOAST_VISIBLE_MS - 1);
  assert.equal(s.visibleId(), "find-diary");
  s.advance(1);
  assert.equal(s.toast(), null);
});

test("auto-dismiss restarts only after both focus and pointer have left", () => {
  const s = setup();
  showFindDiary(s);
  s.toast().dispatch("pointerenter");
  s.focus(s.body());
  s.toast().dispatch("pointerleave");
  s.advance(TOAST_VISIBLE_MS * 3);
  assert.equal(s.visibleId(), "find-diary");
  s.focus(s.iconA);
  s.advance(TOAST_VISIBLE_MS - 1);
  assert.equal(s.visibleId(), "find-diary");
  s.advance(1);
  assert.equal(s.toast(), null);
});

test("tabbing between the body and the close button keeps auto-dismiss paused", () => {
  const s = setup();
  showFindDiary(s);
  s.focus(s.body());
  s.focus(s.closeBtn());
  s.focus(s.body());
  s.focus(s.closeBtn());
  s.advance(TOAST_VISIBLE_MS * 3);
  assert.equal(s.visibleId(), "find-diary");
  s.focus(s.iconA);
  s.advance(TOAST_VISIBLE_MS);
  assert.equal(s.toast(), null);
});

// --- focus ---

test("showing a toast leaves focus where it was", () => {
  const s = setup();
  s.focus(s.iconA);
  showFindDiary(s);
  assert.equal(s.doc.activeElement, s.iconA);

  const t = setup();
  showFindDiary(t);
  assert.equal(t.doc.activeElement, null);
});

test("closing with focus inside returns focus to the previous element", () => {
  for (const close of ["Escape", "close button"]) {
    const s = setup();
    s.focus(s.iconA);
    showFindDiary(s);
    s.focus(s.body());
    if (close === "Escape") s.press(s.body(), "Escape");
    else {
      s.focus(s.closeBtn());
      s.click(s.closeBtn());
    }
    assert.equal(s.toast(), null, close);
    assert.equal(s.doc.activeElement, s.iconA, close);
    assert.equal(s.calls.fallback, 0, close);
  }
});

test("focus goes to focusFallback when the previous element is gone", () => {
  const s = setup();
  s.focus(s.iconA);
  showFindDiary(s);
  s.focus(s.body());
  s.iconA.remove();
  assert.equal(s.iconA.isConnected, false);
  s.press(s.body(), "Escape");
  assert.equal(s.calls.fallback, 1);
  assert.equal(s.doc.activeElement, s.grid);
});

test("focus goes to focusFallback when nothing had focus before the toast", () => {
  const s = setup();
  showFindDiary(s);
  s.focus(s.body());
  s.press(s.body(), "Escape");
  assert.equal(s.calls.fallback, 1);
  assert.equal(s.doc.activeElement, s.grid);
});

test("an action that moved focus keeps it there", () => {
  const s = setup();
  s.focus(s.iconA);
  showFindDiary(s);
  s.focus(s.body());
  s.onOpenApp = () => s.focus(s.win);
  s.press(s.body(), "Enter");
  assert.equal(s.toast(), null);
  assert.equal(s.doc.activeElement, s.win);
  assert.equal(s.calls.fallback, 0);
});

test("a close with focus outside the toast does not move focus", () => {
  const s = setup();
  s.focus(s.iconA);
  showFindDiary(s);
  s.click(s.closeBtn()); // mouse click without focusing the button
  assert.equal(s.doc.activeElement, s.iconA);
  const t = setup();
  t.focus(t.iconA);
  showFindDiary(t);
  t.advance(TOAST_VISIBLE_MS);
  assert.equal(t.toast(), null);
  assert.equal(t.doc.activeElement, t.iconA);
  assert.equal(t.calls.fallback, 0);
});

// --- announcements ---

test("exactly one announcement per show", () => {
  const s = setup();
  showFindDiary(s);
  assert.deepEqual(s.announced, [announcement("find-diary")]);
  s.notify("activity");
  s.notify("tick");
  s.notify("desktopShown");
  s.advance(TOAST_VISIBLE_MS - 1);
  assert.equal(s.announced.length, 1);
  s.advance(1);
  s.notify("appOpened", { appId: "explorer" });
  s.advance(NEXT_TOAST_GAP_MS);
  assert.deepEqual(s.announced, [announcement("find-diary"), announcement("learn-print")]);
});

test("the full tour announces each notification once, in order", () => {
  const s = setup();
  tour(s);
  assert.deepEqual(s.announced, TOUR_IDS.map(announcement));
});

test("a dropped id is neither shown, announced nor saved", () => {
  const s = setup();
  showFindDiary(s);
  s.notify("appOpened", { appId: "explorer" }); // learn-print queued
  s.progress.chapter1Complete = true; // learn-print no longer relevant
  s.click(s.closeBtn());
  s.advance(5000);
  assert.equal(s.toast(), null);
  assert.deepEqual(s.announced, [announcement("find-diary")]);
  assert.deepEqual(s.shownIds(), ["find-diary"]);
  assert.deepEqual(s.stored.shownQuestIds, ["find-diary"]);
  assert.deepEqual(s.q.getState().queue, []);
});

test("no announcement while a toast is held by typing", () => {
  const s = setup();
  s.press(s.iconA, "a");
  s.notify("desktopShown");
  s.advance(TYPING_WINDOW_MS - 1);
  assert.equal(s.toast(), null);
  assert.deepEqual(s.announced, []);
  s.advance(TYPING_RECHECK_MS + 1);
  assert.equal(s.visibleId(), "find-diary");
  assert.deepEqual(s.announced, [announcement("find-diary")]);
});

// --- keystroke ordering ---

test("a keydown at the moment a queued toast is due holds it until typing ends", () => {
  const s = setup();
  showFindDiary(s);
  s.notify("appOpened", { appId: "explorer" }); // learn-print queued
  s.click(s.closeBtn());
  const closedAt = s.now();
  // The keystroke arrives exactly when the 300 ms gap ends, before the wake
  // timer runs and before main.js has noted it on the gate.
  s.setClock(closedAt + NEXT_TOAST_GAP_MS);
  s.press(s.iconA, "a");
  const typedAt = s.now();
  assert.equal(s.toast(), null);
  s.advance(0);
  assert.equal(s.toast(), null);
  s.advance(TYPING_WINDOW_MS - 1);
  assert.equal(s.toast(), null);
  assert.equal(s.announced.length, 1);
  s.advance(TYPING_RECHECK_MS + 1);
  assert.equal(s.visibleId(), "learn-print");
  const shownAt = s.shows[1].at;
  assert.ok(shownAt >= typedAt + TYPING_WINDOW_MS, `shown at +${shownAt - typedAt}`);
  assert.ok(shownAt <= typedAt + TYPING_WINDOW_MS + TYPING_RECHECK_MS, `shown at +${shownAt - typedAt}`);
});

// --- dialog, wallpaper, hidden page ---

test("dialogOpened closes a visible toast and keeps its id", () => {
  const s = setup();
  showFindDiary(s);
  s.notify("appOpened", { appId: "explorer" });
  s.notify("dialogOpened");
  assert.equal(s.toast(), null);
  assert.deepEqual(s.shownIds(), ["find-diary"]);
  assert.deepEqual(s.stored.shownQuestIds, ["find-diary"]);
  s.advance(10_000);
  assert.equal(s.toast(), null); // held while the dialog is open
  s.notify("dialogClosed");
  s.advance(500);
  assert.equal(s.visibleId(), "learn-print");
  s.notify("desktopShown");
  assert.equal(s.shows.filter((x) => x.id === "find-diary").length, 1);
});

test("wallpaperShown closes a visible toast at once and keeps its id", () => {
  const s = setup();
  showFindDiary(s);
  s.notify("appOpened", { appId: "explorer" });
  s.notify("wallpaperShown");
  assert.equal(s.toast(), null);
  assert.deepEqual(s.shownIds(), ["find-diary"]);
  assert.deepEqual(s.stored.shownQuestIds, ["find-diary"]);
  s.advance(10_000);
  assert.equal(s.toast(), null);
  s.notify("wallpaperClosed");
  const closedAt = s.now();
  s.advance(WALLPAPER_GAP_MIN_MS - 1);
  assert.equal(s.toast(), null);
  s.advance(WALLPAPER_GAP_MAX_MS - WALLPAPER_GAP_MIN_MS + 1);
  assert.equal(s.visibleId(), "learn-print");
  assert.ok(s.shows[1].at - closedAt >= WALLPAPER_GAP_MIN_MS);
  assert.equal(s.shows.filter((x) => x.id === "find-diary").length, 1);
});

test("a Wallpaper_Scare_Toast visible at install holds the queue", () => {
  const s = setup({ wallpaperVisible: true });
  s.notify("desktopShown");
  s.advance(20_000);
  assert.equal(s.toast(), null);
  assert.deepEqual(s.announced, []);
  s.notify("wallpaperClosed");
  const closedAt = s.now();
  s.advance(WALLPAPER_GAP_MIN_MS - 1);
  assert.equal(s.toast(), null);
  s.advance(WALLPAPER_GAP_MAX_MS - WALLPAPER_GAP_MIN_MS + 1);
  assert.equal(s.visibleId(), "find-diary");
  assert.ok(s.shows[0].at - closedAt >= WALLPAPER_GAP_MIN_MS);
});

test("a page hidden at install holds the queue until it becomes visible", () => {
  const s = setup({ hidden: true });
  s.notify("desktopShown");
  s.advance(20_000);
  assert.equal(s.toast(), null);
  assert.deepEqual(s.announced, []);
  s.doc.visibilityState = "visible";
  s.doc.dispatch("visibilitychange");
  s.advance(500);
  assert.equal(s.visibleId(), "find-diary");
});

// --- Calm_Mode ---

test("turning Calm_Mode on keeps a visible toast, and quests still show", () => {
  const s = setup();
  showFindDiary(s);
  s.advance(1000);
  s.setCalm(true);
  assert.equal(s.gate.canFire(), false);
  assert.equal(s.visibleId(), "find-diary");
  s.advance(TOAST_VISIBLE_MS - 1001);
  assert.equal(s.visibleId(), "find-diary");
  s.advance(1);
  assert.equal(s.toast(), null);
  s.notify("appOpened", { appId: "explorer" });
  s.advance(NEXT_TOAST_GAP_MS);
  assert.equal(s.visibleId(), "learn-print");
});

// --- saving ---

test("saves merge shownQuestIds onto stored progress through the notifier's own save", () => {
  const stored = { ...defaultProgress(true), tutorialComplete: true, bootSeen: true };
  const s = setup({ stored });
  showFindDiary(s);
  assert.equal(s.saves.length, 1);
  assert.deepEqual(s.stored, { ...stored, shownQuestIds: ["find-diary"] });
});

test("the notifier never calls the Desktop saveProgress", () => {
  const s = setup();
  // A stand-in Desktop: actions reach its openApp/openFile, saves never reach it.
  const desktop = {
    saves: 0,
    opened: [],
    saveProgress() {
      this.saves += 1;
    },
    openApp(id) {
      this.opened.push(`app:${id}`);
    },
    openFile(id) {
      this.opened.push(`file:${id}`);
    },
  };
  s.onOpenApp = (id) => desktop.openApp(id);
  s.onOpenFile = (id) => desktop.openFile(id);
  showFindDiary(s);
  s.click(s.body());
  s.notify("appOpened", { appId: "explorer" });
  s.advance(NEXT_TOAST_GAP_MS);
  assert.equal(s.visibleId(), "learn-print");
  s.click(s.body());
  assert.deepEqual(desktop.opened, ["app:explorer", "file:mira_diary.txt"]);
  assert.equal(desktop.saves, 0);
  assert.equal(s.saves.length, 2);
  assert.deepEqual(s.stored.shownQuestIds, ["find-diary", "learn-print"]);
});

test("the full tour saves once per show through the injected save", () => {
  const s = setup();
  tour(s);
  assert.equal(s.saves.length, TOUR_IDS.length);
  assert.deepEqual(s.stored.shownQuestIds, TOUR_IDS);
});

test("a throwing saveProgress still shows each id once", () => {
  const s = setup({ saveThrows: true });
  showFindDiary(s);
  s.click(s.closeBtn());
  s.advance(NEXT_TOAST_GAP_MS);
  s.notify("desktopShown");
  s.advance(1000);
  assert.equal(s.toast(), null);
  s.notify("appOpened", { appId: "explorer" });
  assert.equal(s.visibleId(), "learn-print");
  s.click(s.closeBtn());
  s.notify("appOpened", { appId: "explorer" });
  s.notify("desktopShown");
  s.advance(5000);
  assert.equal(s.toast(), null);
  assert.deepEqual(s.shows.map((x) => x.id), ["find-diary", "learn-print"]);
  assert.deepEqual(s.shownIds(), ["find-diary", "learn-print"]);
  assert.equal(s.saves.length, 2); // each show tried to save
  assert.deepEqual(s.stored.shownQuestIds, []); // nothing reached storage
});

// --- destroy ---

test("installs document listeners, and destroy leaves no timers or listeners", () => {
  const s = setup();
  for (const type of DOC_EVENTS) assert.equal(s.doc.listenerCount(type), 1, type);
  showFindDiary(s);
  s.notify("appOpened", { appId: "explorer" });
  assert.ok(s.timers.size > 0);
  s.q.destroy();
  assert.equal(s.toast(), null);
  assert.equal(s.timers.size, 0);
  for (const type of DOC_EVENTS) assert.equal(s.doc.listenerCount(type), 0, type);
  assert.equal(s.q.getState(), null);
});

test("destroy blocks later shows, announcements and saves", () => {
  const s = setup();
  showFindDiary(s);
  s.notify("appOpened", { appId: "explorer" });
  s.q.destroy();
  const saves = s.saves.length;
  s.notify("desktopShown");
  s.notify("appOpened", { appId: "explorer" });
  s.notify("diaryOpenedAfterSolve");
  s.doc.dispatch("keydown", keyEvent("a"));
  s.advance(IDLE_PERIOD_MS * 2);
  assert.equal(s.toast(), null);
  assert.equal(s.saves.length, saves);
  assert.deepEqual(s.announced, [announcement("find-diary")]);
  assert.equal(s.timers.size, 0);
  s.q.destroy(); // a second destroy is harmless
  assert.equal(s.q.getState(), null);
});
