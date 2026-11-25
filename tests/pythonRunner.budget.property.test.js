// Feature: hallowin-phase1-intro, Property 3: Execution budget excludes load time
// **Validates: Requirements 5.8, 5.9**
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { PythonRunner, EXECUTION_LIMIT_MS } from '../src/game/pythonRunner.js';

class FakeWorker {
  constructor() {
    this.onmessage = null;
    this.onerror = null;
    this.sent = [];
  }
  postMessage(msg) {
    this.sent.push(msg);
  }
  terminate() {}
  emit(data) {
    if (this.onmessage) this.onmessage({ data });
  }
}

// Virtual clock: timers fire only when the test advances time.
function makeClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    setTimer(fn, ms) {
      const id = nextId++;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimer(id) {
      timers.delete(id);
    },
    advance(ms) {
      const target = now + ms;
      for (;;) {
        let best = null;
        for (const [id, t] of timers) {
          if (t.at <= target && (best === null || t.at < best.t.at)) best = { id, t };
        }
        if (!best) break;
        timers.delete(best.id);
        now = best.t.at;
        best.t.fn();
      }
      now = target;
    },
  };
}

async function setup() {
  const clock = makeClock();
  const workers = [];
  const runner = new PythonRunner({
    createWorker: () => {
      const w = new FakeWorker();
      workers.push(w);
      return w;
    },
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
  });
  return { clock, workers, runner };
}

test('Property 3: load delay D never counts against the budget when E < 5000', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.integer({ min: 0, max: 600000 }),
      fc.integer({ min: 0, max: EXECUTION_LIMIT_MS - 1 }),
      async (D, E) => {
        const { clock, workers, runner } = await setup();
        const started = runner.start();
        clock.advance(D); // simulated Pyodide load time
        workers[0].emit({ type: 'ready' });
        await started;

        const p = runner.run('print(1)');
        const { runId } = workers[0].sent.find((m) => m.cmd === 'run');
        workers[0].emit({ type: 'execution-start', runId });
        clock.advance(E);
        workers[0].emit({ type: 'result', runId, stdout: 'ok' });

        assert.deepEqual(await p, { stdout: 'ok' });
        assert.equal(workers.length, 1, 'worker must not be restarted');
      },
    ),
    { numRuns: 100 },
  );
});

test('Property 3 (complement): execution of 5000ms or more after execution-start times out', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.integer({ min: 0, max: 600000 }),
      fc.integer({ min: EXECUTION_LIMIT_MS, max: EXECUTION_LIMIT_MS + 60000 }),
      async (D, E) => {
        const { clock, workers, runner } = await setup();
        const started = runner.start();
        clock.advance(D);
        workers[0].emit({ type: 'ready' });
        await started;

        const p = runner.run('while True: pass');
        const { runId } = workers[0].sent.find((m) => m.cmd === 'run');
        workers[0].emit({ type: 'execution-start', runId });
        clock.advance(E);

        await assert.rejects(p, { type: 'timeout' });
      },
    ),
    { numRuns: 100 },
  );
});
