import { test } from "node:test";
import assert from "node:assert/strict";
import { playNotifySound, NOTIFY_NOTES } from "../src/game/notifySound.js";

// Fake Web Audio context that records the oscillators it creates.
function fakeCtor({ state = "running" } = {}) {
  const made = [];
  class FakeCtx {
    constructor() {
      this.state = state;
      this.currentTime = 0;
      this.destination = {};
    }
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
    createOscillator() {
      const osc = { frequency: {}, connect() {}, start() {}, stop() {} };
      made.push(osc);
      return osc;
    }
    createGain() {
      const ramp = () => {};
      return { gain: { setValueAtTime: ramp, exponentialRampToValueAtTime: ramp }, connect() {} };
    }
  }
  return { FakeCtx, made };
}

test("returns false without Web Audio", async () => {
  assert.equal(await playNotifySound({ AudioContextCtor: undefined }), false);
});

test("returns false when audio stays suspended (autoplay blocked)", async () => {
  const { FakeCtx } = fakeCtor({ state: "suspended" });
  assert.equal(await playNotifySound({ AudioContextCtor: FakeCtx }), false);
});

test("plays one tone per note", async () => {
  const { FakeCtx, made } = fakeCtor();
  assert.equal(await playNotifySound({ AudioContextCtor: FakeCtx }), true);
  assert.deepEqual(made.map((o) => o.frequency.value), [...NOTIFY_NOTES]);
});

test("never rejects when the constructor throws", async () => {
  const Broken = function () { throw new Error("nope"); };
  assert.equal(await playNotifySound({ AudioContextCtor: Broken }), false);
});
