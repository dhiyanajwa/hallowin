import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { PythonRunner } from "../src/game/pythonRunner.js";

// Feature: hallowin-phase1-intro, Property 17: Messages with a non-current run ID are ignored
// **Validates: Requirements 5.10, 5.16**

class FakeWorker {
  constructor() {
    this.onmessage = null;
    this.onerror = null;
    this.posted = [];
    this.terminated = false;
  }
  postMessage(msg) {
    this.posted.push(msg);
  }
  terminate() {
    this.terminated = true;
  }
}

function makeHarness() {
  const workers = [];
  const handlers = new Map(); // worker -> message handler captured at start
  const timers = []; // { fn, ms, cleared }
  const statuses = [];
  const runner = new PythonRunner({
    onStatusChange: (s) => statuses.push(s),
    createWorker: () => {
      const w = new FakeWorker();
      workers.push(w);
      return w;
    },
    setTimer: (fn, ms) => {
      timers.push({ fn, ms, cleared: false });
      return timers.length - 1;
    },
    clearTimer: (id) => {
      if (timers[id]) timers[id].cleared = true;
    },
  });
  const deliver = (worker, msg) => {
    const h = handlers.get(worker);
    if (h) h({ data: msg });
  };
  const startWorker = () => {
    runner.start().catch(() => {});
    const w = workers[workers.length - 1];
    handlers.set(w, w.onmessage);
    return w;
  };
  return { runner, workers, timers, statuses, deliver, startWorker };
}

const tick = () => new Promise((r) => setImmediate(r));

function track(promise) {
  const state = { settled: false, value: undefined, rejected: false };
  promise.then(
    (v) => ((state.settled = true), (state.value = v)),
    (e) => ((state.settled = true), (state.rejected = true), (state.value = e)),
  );
  return state;
}

const staleMessage = (currentId) =>
  fc.record({
    type: fc.constantFrom("execution-start", "result", "error", "output-overflow"),
    runId: fc.integer({ min: -5, max: 50 }).filter((n) => n !== currentId),
    stdout: fc.string({ maxLength: 20 }),
    errorType: fc.string({ minLength: 1, maxLength: 10 }),
    message: fc.string({ maxLength: 20 }),
  });

test("Property 17: messages with a non-current runId leave promise, timer, and status unchanged", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.nat(100), { minLength: 1, maxLength: 12 }),
      fc.string({ maxLength: 20 }),
      async (seeds, code) => {
        const h = makeHarness();
        const w = h.startWorker();
        h.deliver(w, { type: "ready" });
        await tick();
        const p = track(h.runner.run(code));
        const runId = w.posted.find((m) => m.cmd === "run").runId;

        const timersBefore = h.timers.length;
        const statusBefore = h.runner.status;
        const msgs = seeds.map((s) => ({
          type: ["execution-start", "result", "error", "output-overflow"][s % 4],
          runId: s % 2 === 0 ? runId + 1 + s : runId - 1 - s,
          stdout: "x".repeat(s * 200), // some oversized to tempt the cap guard
          errorType: "ValueError",
          message: "m",
        }));
        for (const m of msgs) h.deliver(w, m);
        await tick();

        assert.equal(p.settled, false);
        assert.equal(h.runner.status, statusBefore);
        assert.equal(h.runner.status, "running");
        assert.equal(h.timers.length, timersBefore);
        assert.equal(h.workers.length, 1);
        assert.equal(w.terminated, false);

        // The current runId is still honoured afterwards.
        h.deliver(w, { type: "result", runId, stdout: "open\n" });
        await tick();
        assert.equal(p.settled, true);
        assert.equal(p.rejected, false);
        assert.deepEqual(p.value, { stdout: "open\n" });
      },
    ),
    { numRuns: 100 },
  );
});

test("Property 17: arbitrary stale run-scoped messages are ignored (generated records)", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(staleMessage(1), { minLength: 1, maxLength: 15 }),
      async (msgs) => {
        const h = makeHarness();
        const w = h.startWorker();
        h.deliver(w, { type: "ready" });
        await tick();
        const p = track(h.runner.run("print('open')"));
        const runId = w.posted.find((m) => m.cmd === "run").runId;
        assert.equal(runId, 1);

        for (const m of msgs) h.deliver(w, m);
        await tick();

        assert.equal(p.settled, false);
        assert.equal(h.runner.status, "running");
        assert.equal(h.timers.length, 0);
        assert.equal(h.workers.length, 1);
      },
    ),
    { numRuns: 100 },
  );
});

test("Property 17: a killed worker's late messages cannot affect a later run", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.constantFrom("result", "error", "output-overflow", "execution-start", "ready"),
      fc.boolean(), // old worker reuses the new run's id?
      fc.string({ maxLength: 20 }),
      async (lateType, reuseNewId, stdout) => {
        const h = makeHarness();
        const w1 = h.startWorker();
        h.deliver(w1, { type: "ready" });
        await tick();

        // Run 1 times out.
        const p1 = track(h.runner.run("while True: pass"));
        h.deliver(w1, { type: "execution-start", runId: 1 });
        assert.equal(h.timers.length, 1);
        h.timers[0].fn();
        await tick();
        assert.equal(p1.rejected, true);
        assert.deepEqual(p1.value, { type: "timeout" });
        assert.equal(w1.terminated, true);
        assert.equal(h.workers.length, 2);

        const w2 = h.workers[1];
        // Replacement loads and becomes ready.
        const w2Handler = w2.onmessage;
        w2Handler({ data: { type: "ready" } });
        await tick();
        assert.equal(h.runner.status, "ready");

        const p2 = track(h.runner.run("print('open')"));
        const run2 = w2.posted.find((m) => m.cmd === "run").runId;
        const timersBefore = h.timers.length;

        // Late messages from the killed worker (handler captured before teardown).
        const lateId = reuseNewId ? run2 : 1;
        h.deliver(w1, { type: lateType, runId: lateId, stdout, errorType: "E", message: "m" });
        await tick();

        assert.equal(p2.settled, false);
        assert.equal(h.runner.status, "running");
        assert.equal(h.timers.length, timersBefore);
        assert.equal(w2.terminated, false);
        assert.equal(h.workers.length, 2);

        // Old run id from the *current* worker is also ignored.
        w2Handler({ data: { type: "result", runId: 1, stdout } });
        await tick();
        assert.equal(p2.settled, false);

        w2Handler({ data: { type: "result", runId: run2, stdout: "open" } });
        await tick();
        assert.deepEqual(p2.value, { stdout: "open" });
      },
    ),
    { numRuns: 100 },
  );
});
