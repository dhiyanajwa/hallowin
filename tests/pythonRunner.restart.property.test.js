import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import {
  PythonRunner,
  isRunDisabled,
  OUTPUT_CAP,
} from "../src/game/pythonRunner.js";

// Feature: hallowin-phase1-intro, Property 19: Restart always re-enters loading and disables Run
// **Validates: Requirements 5.12, 5.14**

class FakeWorker {
  constructor(log) {
    this.terminated = false;
    this.onmessage = null;
    this.onerror = null;
    this.posted = [];
    log.push(this);
  }
  postMessage(m) {
    this.posted.push(m);
  }
  terminate() {
    this.terminated = true;
  }
  emit(data) {
    if (this.onmessage) this.onmessage({ data });
  }
}

function setup() {
  const workers = [];
  const statuses = [];
  const timers = [];
  const runner = new PythonRunner({
    onStatusChange: (s) => statuses.push(s),
    createWorker: () => new FakeWorker(workers),
    setTimer: (fn) => {
      timers.push(fn);
      return timers.length;
    },
    clearTimer: () => {},
  });
  return { runner, workers, statuses, timers };
}

const trigger = fc.constantFrom(
  "timeout",
  "overflow-signal",
  "overflow-result",
  "direct-restart",
  "restart-after-load-error"
);

test("Property 19: every restart enters loading, keeps Run disabled until ready", async () => {
  await fc.assert(
    fc.asyncProperty(trigger, fc.integer({ min: 1, max: 3 }), async (kind, cycles) => {
      const { runner, workers, statuses, timers } = setup();
      const p0 = runner.start();
      workers[0].emit({ type: "ready" });
      await p0;
      assert.equal(isRunDisabled(runner.status), false);

      for (let i = 0; i < cycles; i++) {
        const current = workers[workers.length - 1];
        const before = workers.length;
        let rejected = null;

        if (kind === "restart-after-load-error") {
          // Force the current worker into load-error, then restart.
          const r = new PythonRunner({
            onStatusChange: (s) => statuses.push(s),
            createWorker: () => new FakeWorker(workers),
          });
          const sp = r.start().catch(() => {});
          workers[workers.length - 1].emit({ type: "init-error", message: "x" });
          await sp;
          assert.equal(r.status, "load-error");
          assert.equal(isRunDisabled(r.status), true);
          const rp = r.restart();
          assert.equal(r.status, "loading");
          assert.equal(isRunDisabled(r.status), true);
          workers[workers.length - 1].emit({ type: "ready" });
          await rp;
          assert.equal(isRunDisabled(r.status), false);
          continue;
        }

        if (kind === "direct-restart") {
          runner.restart().catch(() => {});
        } else {
          const runP = runner.run("print(1)");
          runP.catch((e) => {
            rejected = e;
          });
          assert.equal(runner.status, "running");
          assert.equal(isRunDisabled(runner.status), true);
          const runId = current.posted.find((m) => m.cmd === "run").runId;
          current.emit({ type: "execution-start", runId });
          if (kind === "timeout") {
            timers[timers.length - 1]();
          } else if (kind === "overflow-signal") {
            current.emit({ type: "output-overflow", runId });
          } else {
            current.emit({ type: "result", runId, stdout: "a".repeat(OUTPUT_CAP + 1) });
          }
          await runP.catch(() => {});
          assert.ok(rejected, "run should be rejected");
        }

        // Restart happened: old worker killed, new one created, status loading.
        assert.equal(current.terminated, true);
        assert.equal(workers.length, before + 1);
        assert.equal(runner.status, "loading");
        assert.equal(isRunDisabled(runner.status), true);

        // Stays disabled until the new worker reports ready.
        const fresh = workers[workers.length - 1];
        fresh.emit({ type: "execution-start", runId: 1 });
        assert.equal(isRunDisabled(runner.status), true);
        await assert.rejects(runner.run("print(1)"), { type: "not-ready" });
        assert.equal(runner.status, "loading");

        fresh.emit({ type: "ready" });
        assert.equal(runner.status, "ready");
        assert.equal(isRunDisabled(runner.status), false);
      }

      // Every 'loading' is eventually followed by 'ready' only (never 'running' directly).
      for (let i = 1; i < statuses.length; i++) {
        if (statuses[i - 1] === "loading") {
          assert.notEqual(statuses[i], "running");
        }
      }
    }),
    { numRuns: 100 }
  );
});

test("isRunDisabled is true for every status except ready", () => {
  fc.assert(
    fc.property(fc.constantFrom("loading", "running", "load-error"), (s) => {
      assert.equal(isRunDisabled(s), true);
    })
  );
  assert.equal(isRunDisabled("ready"), false);
});
