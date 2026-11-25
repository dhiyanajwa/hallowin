import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { PythonRunner, OUTPUT_CAP } from "../src/game/pythonRunner.js";
import { createOutputCapture } from "../src/game/outputCapture.js";

// Feature: hallowin-phase1-intro, Property 18: Output over the cap stops the run
// **Validates: Requirements 5.16, 5.17**

// Fake Worker. `onRun(worker, msg)` plays the part of the Python_Worker.
function makeHarness(onRun) {
  const workers = [];
  const statuses = [];
  class FakeWorker {
    constructor() {
      this.terminated = false;
      this.onmessage = null;
      this.onerror = null;
      workers.push(this);
    }
    emit(data) {
      if (this.onmessage) this.onmessage({ data });
    }
    postMessage(msg) {
      if (this.terminated) return;
      if (msg.cmd === "run") onRun(this, msg);
    }
    terminate() {
      this.terminated = true;
    }
  }
  const runner = new PythonRunner({
    onStatusChange: (s) => statuses.push(s),
    createWorker: () => new FakeWorker(),
    setTimer: () => 1,
    clearTimer: () => {},
  });
  return { runner, workers, statuses };
}

async function startReady(runner, workers) {
  const p = runner.start();
  workers[workers.length - 1].emit({ type: "ready" });
  await p;
}

// Splits a total character count T (counting one newline per line) into lines.
const linesArb = fc
  .record({
    total: fc.oneof(
      fc.integer({ min: OUTPUT_CAP - 20, max: OUTPUT_CAP + 20 }),
      fc.integer({ min: 1, max: OUTPUT_CAP * 2 })
    ),
    cuts: fc.array(fc.nat(), { maxLength: 10 }),
  })
  .map(({ total, cuts }) => {
    const points = [...new Set([0, total, ...cuts.map((c) => c % total)])].sort((a, b) => a - b);
    const lines = [];
    for (let i = 1; i < points.length; i++) {
      lines.push("x".repeat(points[i] - points[i - 1] - 1));
    }
    return { total, lines };
  });

// Worker behavior: capture with the shared helper, as pythonWorker.js does.
function workerSideRun(worker, msg, lines) {
  worker.emit({ type: "execution-start", runId: msg.runId });
  const capture = createOutputCapture();
  for (const line of lines) {
    if (!capture.append(line)) {
      worker.emit({ type: "output-overflow", runId: msg.runId });
      return;
    }
  }
  worker.emit({ type: "result", runId: msg.runId, stdout: capture.getText() });
}

test("Property 18 (worker-side counter): totals over the cap overflow, others resolve", async () => {
  await fc.assert(
    fc.asyncProperty(linesArb, async ({ total, lines }) => {
      const { runner, workers, statuses } = makeHarness((w, m) => workerSideRun(w, m, lines));
      await startReady(runner, workers);

      let outcome;
      try {
        outcome = { ok: await runner.run("code") };
      } catch (e) {
        outcome = { err: e };
      }

      if (total <= OUTPUT_CAP) {
        assert.deepEqual(outcome.ok, { stdout: lines.map((l) => l + "\n").join("") });
        assert.equal(workers.length, 1);
        assert.equal(workers[0].terminated, false);
      } else {
        assert.deepEqual(outcome.err, { type: "output-overflow" });
        assert.equal(workers.length, 2);
        assert.equal(workers[0].terminated, true);
        assert.equal(workers[1].terminated, false);
        assert.equal(statuses[statuses.length - 1], "loading");
      }
    }),
    { numRuns: 200 }
  );
});

test("Property 18 (main-side guard): oversized result is rejected as overflow", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.oneof(
        fc.integer({ min: OUTPUT_CAP - 5, max: OUTPUT_CAP + 5 }),
        fc.integer({ min: 0, max: OUTPUT_CAP * 3 })
      ),
      async (length) => {
        const stdout = "y".repeat(length);
        let deliveries = 0;
        const { runner, workers, statuses } = makeHarness((w, m) => {
          w.emit({ type: "execution-start", runId: m.runId });
          w.emit({ type: "result", runId: m.runId, stdout });
          deliveries++;
        });
        await startReady(runner, workers);

        let outcome;
        try {
          outcome = { ok: await runner.run("code") };
        } catch (e) {
          outcome = { err: e };
        }

        assert.equal(deliveries, 1);
        if (length <= OUTPUT_CAP) {
          assert.deepEqual(outcome.ok, { stdout });
          assert.equal(workers.length, 1);
        } else {
          assert.deepEqual(outcome.err, { type: "output-overflow" });
          assert.equal(outcome.ok, undefined);
          assert.equal(workers.length, 2);
          assert.equal(workers[0].terminated, true);
          assert.equal(statuses[statuses.length - 1], "loading");
          // A late result from the killed worker must not be delivered.
          workers[0].emit({ type: "result", runId: 1, stdout: "late" });
          assert.equal(statuses[statuses.length - 1], "loading");
        }
      }
    ),
    { numRuns: 200 }
  );
});
