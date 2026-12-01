import { test, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { mountDesktop } from "../src/os/desktop.js";
import {
  installAtmosphere,
  LATE_NIGHT_SCARE_NAME,
  TOAST_TIMEOUT_MS,
  RETRY_DELAY_MS,
  CORVIN_SENDER,
  CORVIN_MESSAGE,
  CORVIN_ANNOUNCEMENT,
} from "../src/os/atmosphere.js";
import { createScareGate, setScareGate, clearScares } from "../src/game/scares.js";
import { defaultProgress } from "../src/game/progress.js";
import { LATE_NIGHT_MESSAGE } from "../src/game/fourthWallRules.js";
import { CHOICE_SEND, CHOICE_CLOSE } from "../src/game/ending.js";
import { makeDoc } from "./fakeDom.js";

// Late_Night_Message on a real Desktop (fourthWall: true) with a real Atmosphere,
// wired as in src/main.js (R4.1-R4.7, R4.9, R4.10, R10.6, R12.2e).
// The injected Clock uses local-time Dates, so the Local_Hour checks do not
// depend on the machine's time zone.

const LATE_ANNOUNCEMENT = "n_corvin: Up late again? So was she.";
const RUNNER = {
  status: "ready",
  run: () => Promise.resolve({ stdout: "" }),
  restart: () => Promise.resolve(),
};

// Safety net: no scare or gate survives a test.
afterEach(() => clearScares());

// Progress at Chapter_Level 6, so send_evidence.exe opens the Ending_Choice_Dialog.
function progressAt6() {
  return {
    ...defaultProgress(),
    chapter1Complete: true,
    chapter2Complete: true,
    chapter3Complete: true,
    chapter4Complete: true,
    chapter5Complete: true,
    chapter6Complete: true,
  };
}

// Mounts a Desktop with fourthWall: true, then the Atmosphere, in the
// src/main.js order. The Atmosphere timers and the Scare_Gate run on one
// virtual clock `t`, which is also the Desktop's Clock.
function setup({ at = new Date(2024, 9, 31, 1, 0), progress = defaultProgress(), hidden = false } = {}) {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const prevDocument = globalThis.document;
  const doc = makeDoc();
  const live = doc.createElement("div"); // shared Live_Region for the dialogs
  doc.getElementById = () => live;
  globalThis.document = doc;
  const root = doc.createElement("div");
  doc.body.appendChild(root);

  let t = at.getTime();
  const state = { hidden, calm: false };
  const calmSubs = new Set();
  const subscribeCalm = (fn) => {
    calmSubs.add(fn);
    return () => calmSubs.delete(fn);
  };

  // Atmosphere timers on the virtual clock.
  let nextId = 1;
  const timers = new Map();
  const setTimer = (fn, ms) => {
    const id = nextId++;
    timers.set(id, { fn, at: t + ms });
    return id;
  };
  const clearTimer = (id) => timers.delete(id);

  const log = []; // hook and request calls, in order
  const announced = []; // { from, text }
  const sounds = [];
  const changes = [];
  const shownCalls = [];
  const saves = [];
  let stored = structuredClone(progress);

  const gate = createScareGate({ now: () => t, isCalmMode: () => state.calm });
  setScareGate(gate);

  let atmosphere = null;
  const desktop = mountDesktop(root, {
    doc,
    progress: structuredClone(progress),
    runner: RUNNER,
    screen: () => ({ width: 1280, height: 720 }),
    loadProgress: () => structuredClone(stored),
    saveProgress: (p) => {
      saves.push(structuredClone(p));
      stored = structuredClone(p);
    },
    playSuccessChime: () => {},
    announce: (text) => announced.push({ from: "desktop", text }),
    now: () => new Date(t),
    isHidden: () => state.hidden,
    onVisibilityChange: () => () => {},
    isCalmMode: () => state.calm,
    onCalmModeChange: subscribeCalm,
    noteKeystroke: () => gate.noteKeystroke(),
    fourthWall: true,
    isTyping: () => gate.isTyping(),
    requestLateNightMessage: () => {
      log.push("requestLateNightMessage");
      return atmosphere && atmosphere.requestLateNightMessage();
    },
    onDesktopShown: () => log.push("onDesktopShown"),
    onEndingChosen: () => {
      log.push("onEndingChosen");
      if (atmosphere) atmosphere.cancel();
    },
  });
  atmosphere = installAtmosphere({
    dimEl: desktop.dimEl,
    toastHost: desktop.toastHost,
    doc,
    announce: (text) => announced.push({ from: "atmosphere", text }),
    playSound: () => sounds.push(t),
    onToastChange: (v) => changes.push(v),
    setTimer,
    clearTimer,
    onCalmModeChange: subscribeCalm,
    onLateNightShown: () => {
      shownCalls.push(t);
      desktop.recordLateNightShown();
    },
    isLateNightBlocked: () => desktop.isLateNightBlocked(),
  });

  // Runs due Atmosphere timers in time order up to t + ms.
  function advance(ms) {
    const end = t + ms;
    for (;;) {
      const due = [...timers.entries()]
        .filter(([, x]) => x.at <= end)
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]);
      t = Math.max(t, due[1].at);
      due[1].fn();
    }
    t = end;
  }

  function setCalm(on) {
    state.calm = on === true;
    for (const fn of [...calmSubs]) fn(state.calm);
  }

  let tornDown = false;
  function teardown() {
    if (tornDown) return;
    tornDown = true;
    try {
      atmosphere.destroy();
      desktop.destroy();
    } finally {
      clearScares();
      mock.timers.reset();
      globalThis.document = prevDocument;
    }
  }

  return {
    doc,
    desktop,
    atm: atmosphere,
    gate,
    log,
    announced,
    sounds,
    changes,
    shownCalls,
    saves,
    timers,
    state,
    advance,
    setCalm,
    teardown,
    stored: () => stored,
    toasts: () => desktop.toastHost.children,
    toast: () => desktop.toastHost.children[0] || null,
    atmAnnounced: () => announced.filter((a) => a.from === "atmosphere").map((a) => a.text),
    requests: () => log.filter((e) => e === "requestLateNightMessage").length,
    scareSaves: () => saves.filter((p) => Array.isArray(p.shownScareIds) && p.shownScareIds.includes("lateNight")),
  };
}

const withSetup = (opts, fn) => () => {
  const s = setup(opts);
  try {
    fn(s);
  } finally {
    s.teardown();
  }
};

// Tag, class, attributes, own text, and children of an element, for an exact DOM check.
function shape(el) {
  return {
    tag: el.tagName,
    className: el.className,
    attributes: { ...el.attributes },
    type: el.type,
    text: el.children.length ? "" : el.textContent,
    children: el.children.map(shape),
  };
}

// The Message_Toast DOM of buildMessageToast(sender, message).
function expectedMessageToast(sender, message) {
  return {
    tag: "DIV",
    className: "toast toast--message",
    attributes: { role: "group", "aria-label": `Message from ${sender}` },
    type: undefined,
    text: "",
    children: [
      {
        tag: "DIV",
        className: "toast__body",
        attributes: {},
        type: undefined,
        text: "",
        children: [
          { tag: "SPAN", className: "toast__sender", attributes: {}, type: undefined, text: sender, children: [] },
          { tag: "SPAN", className: "toast__text", attributes: {}, type: undefined, text: message, children: [] },
        ],
      },
      {
        tag: "BUTTON",
        className: "toast__close",
        attributes: { "aria-label": "Close notification" },
        type: "button",
        text: "Close",
        children: [],
      },
    ],
  };
}

// Asserts that the Late_Night_Message was dropped (R4.7): no toast, announcement,
// sound, callback, or lateNight save.
function assertNothingShown(s) {
  assert.equal(s.toasts().length, 0);
  assert.equal(s.atm.visibleToastKind(), null);
  assert.deepEqual(s.atmAnnounced(), []);
  assert.equal(s.sounds.length, 0);
  assert.deepEqual(s.changes, []);
  assert.deepEqual(s.shownCalls, []);
  assert.deepEqual(s.scareSaves(), []);
  assert.deepEqual(s.stored().shownScareIds, []);
}

// Chooses an ending through send_evidence.exe and the Ending_Choice_Dialog.
function chooseEnding(s, choice) {
  const route = s.desktop.openFile("send_evidence.exe");
  assert.equal(route && route.kind, "ending");
  const label = choice === "A" ? CHOICE_SEND : CHOICE_CLOSE;
  const btn = s.desktop.dialogLayer
    .querySelectorAll("button.unlock-dialog__choice")
    .find((b) => b.textContent === label);
  assert.ok(btn, `no "${label}" button`);
  btn.dispatch("click");
}

// ---- Local_Hour edges (R4.1, R4.2) ---------------------------------------------

const HOUR_CASES = [
  ["23:59:00", new Date(2024, 9, 31, 23, 59, 0, 0), false],
  ["23:59:59.999", new Date(2024, 9, 31, 23, 59, 59, 999), false],
  ["00:00:00", new Date(2024, 10, 1, 0, 0, 0, 0), true],
  ["03:59:00", new Date(2024, 10, 1, 3, 59, 0, 0), true],
  ["03:59:59.999", new Date(2024, 10, 1, 3, 59, 59, 999), true],
  ["04:00:00", new Date(2024, 10, 1, 4, 0, 0, 0), false],
];

for (const [label, at, requested] of HOUR_CASES) {
  test(
    `Desktop_Shown_Event at ${label} local time ${requested ? "requests" : "makes no request for"} the Late_Night_Message`,
    withSetup({ at }, (s) => {
      assert.equal(s.requests(), 0, "no request before the Desktop_Shown_Event");
      s.desktop.markShown();
      if (requested) {
        assert.deepEqual(s.log, ["onDesktopShown", "requestLateNightMessage"]);
        assert.equal(s.atm.visibleToastKind(), "lateNight");
      } else {
        assert.deepEqual(s.log, ["onDesktopShown"]);
        assertNothingShown(s);
      }
    })
  );
}

// ---- The shown toast (R4.3-R4.6, R10.6) --------------------------------------

test("LATE_NIGHT_SCARE_NAME is 'lateNight' and the message text is exact", () => {
  assert.equal(LATE_NIGHT_SCARE_NAME, "lateNight");
  assert.equal(LATE_NIGHT_MESSAGE, "Up late again? So was she.");
  assert.equal(CORVIN_SENDER, "n_corvin");
});

test(
  "the Late_Night_Message is the exact Message_Toast DOM, with no role=\"status\"",
  withSetup({}, (s) => {
    s.desktop.markShown();
    assert.equal(s.toasts().length, 1);
    const toast = s.toast();
    assert.deepEqual(shape(toast), expectedMessageToast("n_corvin", "Up late again? So was she."));
    assert.equal(toast.getAttribute("role"), "group");
    assert.equal(toast.getAttribute("aria-label"), "Message from n_corvin");
    assert.ok([toast, ...toast.descendants()].every((el) => el.getAttribute("role") !== "status"));
  })
);

test(
  "the Late_Night_Message uses the same builder as the Corvin_Message_Toast",
  withSetup({}, (s) => {
    s.desktop.markShown();
    const late = shape(s.toast());
    s.atm.cancel();
    s.atm.requestCorvinMessage();
    const corvin = shape(s.toast());
    assert.deepEqual(corvin, expectedMessageToast(CORVIN_SENDER, CORVIN_MESSAGE));
    // Same DOM, only the message text differs.
    corvin.children[0].children[1].text = LATE_NIGHT_MESSAGE;
    assert.deepEqual(late, corvin);
    assert.deepEqual(s.atmAnnounced(), [LATE_ANNOUNCEMENT, CORVIN_ANNOUNCEMENT]);
  })
);

test(
  "one sound, one announcement, onToastChange(true), and visibleToastKind() 'lateNight'",
  withSetup({}, (s) => {
    s.desktop.markShown();
    assert.equal(s.sounds.length, 1);
    assert.deepEqual(s.atmAnnounced(), [LATE_ANNOUNCEMENT]);
    assert.equal(
      s.announced.filter((a) => a.text === LATE_ANNOUNCEMENT).length,
      1,
      "a single Live_Region announcement"
    );
    assert.deepEqual(s.changes, [true]);
    assert.equal(s.atm.visibleToastKind(), "lateNight");
    assert.equal(s.atm.isToastVisible(), true);
    assert.deepEqual(s.shownCalls.length, 1);
  })
);

test(
  "the toast closes at 8000 ms and not at 7999 ms",
  withSetup({}, (s) => {
    s.desktop.markShown();
    assert.equal(TOAST_TIMEOUT_MS, 8000);
    s.advance(7999);
    assert.equal(s.toasts().length, 1);
    assert.equal(s.atm.visibleToastKind(), "lateNight");
    s.advance(1);
    assert.equal(s.toasts().length, 0);
    assert.equal(s.atm.visibleToastKind(), null);
    assert.deepEqual(s.changes, [true, false]);
    assert.equal(s.timers.size, 0);
    assert.equal(s.sounds.length, 1);
    assert.deepEqual(s.atmAnnounced(), [LATE_ANNOUNCEMENT]);
  })
);

test(
  "the wallpaper dimming is unchanged while the toast shows and after it closes",
  withSetup({}, (s) => {
    const dim = s.desktop.dimEl;
    const before = dim.className;
    assert.equal(dim.classList.contains("is-dimmed"), false);
    s.desktop.markShown();
    assert.equal(dim.className, before);
    assert.equal(dim.classList.contains("is-dimmed"), false);
    assert.ok(s.toast().descendants().every((el) => !/dim/.test(el.className || "")));
    s.advance(TOAST_TIMEOUT_MS);
    assert.equal(dim.className, before);
  })
);

// ---- Closing (R4.9) ------------------------------------------------------------

test(
  "the Close button closes the Late_Night_Message",
  withSetup({}, (s) => {
    s.desktop.markShown();
    s.toast().querySelector("button").dispatch("click");
    assert.equal(s.toasts().length, 0);
    assert.equal(s.atm.visibleToastKind(), null);
    assert.deepEqual(s.changes, [true, false]);
    assert.equal(s.timers.size, 0);
  })
);

test(
  "cancel() closes the Late_Night_Message",
  withSetup({}, (s) => {
    s.desktop.markShown();
    s.atm.cancel();
    assert.equal(s.toasts().length, 0);
    assert.equal(s.atm.visibleToastKind(), null);
    assert.deepEqual(s.changes, [true, false]);
    assert.equal(s.timers.size, 0);
  })
);

test(
  "Calm_Mode turning on closes the Late_Night_Message",
  withSetup({}, (s) => {
    s.desktop.markShown();
    s.setCalm(true);
    assert.equal(s.toasts().length, 0);
    assert.equal(s.atm.visibleToastKind(), null);
    assert.deepEqual(s.changes, [true, false]);
    assert.equal(s.timers.size, 0);
  })
);

test(
  "destroy() closes the Late_Night_Message and later requests show nothing",
  withSetup({}, (s) => {
    s.desktop.markShown();
    s.atm.destroy();
    assert.equal(s.toasts().length, 0);
    assert.equal(s.atm.visibleToastKind(), null);
    assert.equal(s.timers.size, 0);
    assert.equal(s.atm.requestLateNightMessage(), false);
    s.advance(RETRY_DELAY_MS + 10);
    assert.equal(s.toasts().length, 0);
    assert.deepEqual(s.atmAnnounced(), [LATE_ANNOUNCEMENT]);
    assert.equal(s.sounds.length, 1);
  })
);

// ---- Retry and drops (R4.3, R4.7) ------------------------------------------------

test(
  "a typing block gets exactly one retry after RETRY_DELAY_MS, which shows the toast",
  withSetup({}, (s) => {
    s.gate.noteKeystroke();
    s.desktop.markShown();
    assert.equal(s.requests(), 1);
    assert.equal(s.toasts().length, 0);
    assert.equal(s.timers.size, 1, "one pending retry");
    s.advance(RETRY_DELAY_MS - 1);
    assert.equal(s.toasts().length, 0);
    assert.deepEqual(s.shownCalls, []);
    s.advance(1);
    assert.equal(s.atm.visibleToastKind(), "lateNight");
    assert.deepEqual(s.atmAnnounced(), [LATE_ANNOUNCEMENT]);
    assert.equal(s.sounds.length, 1);
    assert.equal(s.shownCalls.length, 1);
  })
);

test(
  "the message drops while the page is hidden",
  withSetup({ hidden: true }, (s) => {
    s.desktop.markShown();
    assert.equal(s.requests(), 1);
    assertNothingShown(s);
    assert.equal(s.timers.size, 0, "the gate allowed it, so no retry is pending");
    s.advance(RETRY_DELAY_MS * 2);
    assertNothingShown(s);
  })
);

test(
  "the message drops while a Desktop_Dialog is open",
  withSetup({}, (s) => {
    const route = s.desktop.openFile("messages.db");
    assert.equal(route.kind, "unavailable");
    assert.equal(s.desktop.isLateNightBlocked(), true);
    s.desktop.markShown();
    assert.equal(s.requests(), 1);
    assertNothingShown(s);
    assert.equal(s.timers.size, 0);
  })
);

test(
  "the message drops while an Ending_Sequence is active",
  withSetup({ progress: progressAt6() }, (s) => {
    chooseEnding(s, "A");
    assert.equal(s.desktop.isLateNightBlocked(), true);
    s.desktop.markShown();
    assert.equal(s.requests(), 1);
    assertNothingShown(s);
    assert.equal(s.timers.size, 0);
  })
);

test(
  "the message drops while another Atmosphere Toast is visible",
  withSetup({}, (s) => {
    assert.equal(s.atm.requestCorvinMessage(), true);
    const corvinToast = s.toast();
    s.desktop.markShown();
    assert.equal(s.requests(), 1);
    assert.equal(s.toasts().length, 1);
    assert.equal(s.toast(), corvinToast, "the visible toast stays");
    assert.equal(s.atm.visibleToastKind(), "corvin");
    assert.deepEqual(s.atmAnnounced(), [CORVIN_ANNOUNCEMENT]);
    assert.equal(s.sounds.length, 1);
    assert.deepEqual(s.changes, [true]);
    assert.deepEqual(s.shownCalls, []);
    assert.deepEqual(s.scareSaves(), []);
  })
);

test(
  "a retry that runs while blocked also drops",
  withSetup({}, (s) => {
    s.gate.noteKeystroke();
    s.desktop.markShown();
    assert.equal(s.timers.size, 1);
    s.state.hidden = true;
    s.advance(RETRY_DELAY_MS);
    assertNothingShown(s);
    assert.equal(s.timers.size, 0);
  })
);

// ---- Ending choice clears a pending retry (R4.10) ------------------------------

test(
  "cancel() from onEndingChosen clears a pending Late_Night_Message retry",
  withSetup({ progress: progressAt6() }, (s) => {
    s.gate.noteKeystroke();
    s.desktop.markShown();
    assert.equal(s.requests(), 1);
    assert.equal(s.timers.size, 1, "one pending retry");
    chooseEnding(s, "B");
    assert.ok(s.log.includes("onEndingChosen"));
    assert.equal(s.timers.size, 0, "the retry timer is cleared");
    s.advance(RETRY_DELAY_MS * 2);
    assertNothingShown(s);
  })
);
