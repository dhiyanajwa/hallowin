// Fake Fullscreen API on top of makeDoc() from tests/fakeDom.js.
// Not a test file (no .test.js suffix), so `node --test` does not run it.
//
// Usage:
//   const fs = makeFullscreenDoc();            // standard, supported, not in full screen
//   const btn = toggle.createButton(...);       // code under test uses fs.doc
//   btn.dispatch('click');                      // the toggle calls fs.doc.documentElement.requestFullscreen()
//   fs.calls.length === 1                       // every API call is recorded synchronously
//   fs.acceptPending();                         // browser accepts: element set + fullscreenchange
//   await fs.flush();                           // let promise handlers run
//
// Options for makeFullscreenDoc(opts):
//   mode:        'standard' (default) | 'webkit' (only webkit-prefixed members)
//                | 'unsupported' (iPhone-like or a frame without permission:
//                  enabled flags are false, request functions still exist)
//                | 'none' (no fullscreen members at all, like plain makeDoc())
//   fullscreen:  start in full screen (fullscreen element = documentElement). Default false.
//   fireBoth:    fire both the standard and the webkit event name on every change/error,
//                like some Chromium builds. Default false.
//   liveRegion:  add a fake #live-region reachable through doc.getElementById. Default true.
//
// A request call stays unsettled (Pending) until the test calls acceptPending,
// rejectPendingPromise, errorPending or rejectPendingBoth. Doing nothing leaves it unsettled.

import { makeDoc } from "./fakeDom.js";

// Event names the toggle may listen to on the document.
export const FULLSCREEN_EVENTS = [
  "fullscreenchange",
  "webkitfullscreenchange",
  "fullscreenerror",
  "webkitfullscreenerror",
];

// Lets queued promise callbacks (then/catch chains) run.
export function flushMicrotasks() {
  return new Promise((resolve) => setImmediate(resolve));
}

// Recording announce function for createFullscreenToggle({ announce }).
// `announcer.texts` lists every announced text; `failNext()` makes the next call throw.
export function makeAnnouncer() {
  let throwNext = false;
  const texts = [];
  const announce = (text) => {
    if (throwNext) {
      throwNext = false;
      throw new Error("fake announce failure");
    }
    texts.push(text);
  };
  return {
    announce,
    texts,
    failNext() {
      throwNext = true;
    },
    count(text) {
      return texts.filter((t) => t === text).length;
    },
  };
}

// Fake #live-region element. Every non-empty textContent write is recorded, so one
// createLiveRegion(...).announce(text) adds exactly one entry, even for repeated text.
function makeLiveRegion(doc) {
  const el = doc.createElement("div");
  el.setAttribute("id", "live-region");
  el.id = "live-region";
  const writes = [];
  let text = "";
  Object.defineProperty(el, "textContent", {
    get: () => text,
    set: (value) => {
      text = String(value);
      if (text !== "") writes.push(text);
    },
    configurable: true,
  });
  return { el, writes };
}

export function makeFullscreenDoc({
  mode = "standard",
  fullscreen = false,
  fireBoth = false,
  liveRegion = true,
} = {}) {
  const doc = makeDoc();
  const target = doc.documentElement;
  const webkit = mode === "webkit";
  const hasMembers = mode !== "none";

  // Names of the members for this mode.
  const names = webkit
    ? {
        element: "webkitFullscreenElement",
        enabled: "webkitFullscreenEnabled",
        request: "webkitRequestFullscreen",
        exit: "webkitExitFullscreen",
        change: "webkitfullscreenchange",
        error: "webkitfullscreenerror",
      }
    : {
        element: "fullscreenElement",
        enabled: "fullscreenEnabled",
        request: "requestFullscreen",
        exit: "exitFullscreen",
        change: "fullscreenchange",
        error: "fullscreenerror",
      };

  const calls = []; // every API call, in order (see record() below)
  const flags = { throwNext: false, noPromiseNext: false };

  // --- Fullscreen element (Fullscreen_State lives here) ---
  function setElement(el) {
    if (hasMembers) doc[names.element] = el;
  }
  function getElement() {
    return hasMembers ? doc[names.element] ?? null : null;
  }

  // --- Events ---
  function fire(kind) {
    const std = kind === "change" ? "fullscreenchange" : "fullscreenerror";
    const wk = kind === "change" ? "webkitfullscreenchange" : "webkitfullscreenerror";
    const types = fireBoth ? [std, wk] : [kind === "change" ? names.change : names.error];
    for (const type of types) doc.dispatch(type, { type, target });
  }

  // --- API calls ---
  // Each call record: { kind: 'enter'|'exit', method, thisArg, threw, returnedPromise,
  //   settled, outcome: null|'accepted'|'rejected'|'errored'|'rejected+errored', resolve, reject }
  function call(kind, method, thisArg) {
    const rec = {
      kind,
      method,
      thisArg,
      threw: false,
      returnedPromise: false,
      settled: false,
      outcome: null,
    };
    calls.push(rec);
    if (flags.throwNext) {
      flags.throwNext = false;
      rec.threw = true;
      rec.settled = true;
      rec.outcome = "threw";
      throw new TypeError("fake fullscreen call failure");
    }
    if (flags.noPromiseNext) {
      // Older webkit: no promise, but the browser can still accept or error later.
      flags.noPromiseNext = false;
      rec.resolve = () => {};
      rec.reject = () => {};
      return undefined;
    }
    rec.returnedPromise = true;
    const promise = new Promise((resolve, reject) => {
      rec.resolve = resolve;
      rec.reject = reject;
    });
    // Keeps Node from reporting an unhandled rejection when the code under test
    // does not attach a handler; the code's own handlers still run.
    promise.catch(() => {});
    return promise;
  }

  if (hasMembers) {
    const enabled = mode !== "unsupported";
    doc[names.enabled] = enabled;
    setElement(fullscreen ? target : null);
    target[names.request] = function requestFn() {
      return call("enter", names.request, this);
    };
    doc[names.exit] = function exitFn() {
      return call("exit", names.exit, this);
    };
  }

  // --- Live region ---
  let live = null;
  if (liveRegion) {
    live = makeLiveRegion(doc);
    doc.body.appendChild(live.el);
  }
  doc.getElementById = (id) => {
    if (live && id === "live-region") return live.el;
    return doc.body.find((e) => e.id === id || e.getAttribute("id") === id) || null;
  };

  // The latest unsettled call, or null.
  function pendingCall() {
    for (let i = calls.length - 1; i >= 0; i--) if (!calls[i].settled) return calls[i];
    return null;
  }

  function settle(rec, outcome) {
    rec.settled = true;
    rec.outcome = outcome;
  }

  const api = {
    doc,
    target,
    calls,
    live: live && live.el,
    names,

    // --- Inspection ---
    isFullscreen: () => getElement() != null,
    pending: pendingCall,
    outstandingCount: () => calls.filter((c) => !c.settled).length,
    callCount: (kind) => (kind ? calls.filter((c) => c.kind === kind).length : calls.length),
    // Sum of document listeners for all four fullscreen event names.
    fullscreenListenerCount: () => FULLSCREEN_EVENTS.reduce((n, t) => n + doc.listenerCount(t), 0),
    keydownListenerCount: () => doc.listenerCount("keydown"),
    // Texts written to #live-region (one entry per announce).
    announcements: () => (live ? live.writes.slice() : []),
    announcementCount: (text) => (live ? live.writes.filter((t) => t === text).length : 0),

    // --- Browser outcomes for the pending call. Each returns false if nothing was pending. ---

    // Browser accepts: sets or clears the element, fires fullscreenchange, resolves the promise.
    acceptPending() {
      const rec = pendingCall();
      if (!rec) return false;
      settle(rec, "accepted");
      setElement(rec.kind === "enter" ? target : null);
      fire("change");
      rec.resolve(undefined);
      return true;
    },

    // Browser rejects the promise only (no event). State is unchanged.
    rejectPendingPromise() {
      const rec = pendingCall();
      if (!rec) return false;
      settle(rec, "rejected");
      rec.reject(new TypeError("Permissions check failed"));
      return true;
    },

    // Browser fires fullscreenerror only (the promise stays unsettled). State is unchanged.
    errorPending() {
      const rec = pendingCall();
      if (!rec) return false;
      settle(rec, "errored");
      fire("error");
      return true;
    },

    // Browser does both. eventFirst=true fires the event before rejecting the promise.
    rejectPendingBoth({ eventFirst = true } = {}) {
      const rec = pendingCall();
      if (!rec) return false;
      settle(rec, "rejected+errored");
      if (eventFirst) fire("error");
      rec.reject(new TypeError("Permissions check failed"));
      if (!eventFirst) fire("error");
      return true;
    },

    // --- Browser actions outside the toggle ---

    // Player leaves full screen with Esc or browser controls. Does not settle a pending call.
    // Returns false (and fires nothing) when not in full screen.
    browserExit() {
      if (getElement() == null) return false;
      setElement(null);
      fire("change");
      return true;
    },

    // Puts the document in or out of full screen directly; fires fullscreenchange if fire=true.
    setFullscreen(on, { fire: doFire = false } = {}) {
      setElement(on ? target : null);
      if (doFire) fire("change");
    },

    // Fires a change or error event with no state change (duplicate or late events).
    fireChange: () => fire("change"),
    fireError: () => fire("error"),

    // --- Next-call behavior ---
    throwOnNextCall() {
      flags.throwNext = true;
    },
    noPromiseOnNextCall() {
      flags.noPromiseNext = true;
    },

    // Lets promise handlers run (the `advance` timeline step).
    flush: flushMicrotasks,
  };
  return api;
}
