// Feature: hallowin-phase1-intro, Property 2: Worker result pass-through
// **Validates: Requirements 5.7**
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { PythonRunner, OUTPUT_CAP } from '../src/game/pythonRunner.js';

class FakeWorker {
  constructor() {
    this.onmessage = null;
    this.onerror = null;
    this.sent = [];
    this.terminated = false;
  }
  postMessage(msg) {
    this.sent.push(msg);
  }
  terminate() {
    this.terminated = true;
  }
  emit(data) {
    if (this.onmessage) this.onmessage({ data });
  }
}

test('Property 2: run() resolves with exactly the stdout the worker posted', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.oneof(
        fc.string({ maxLength: 500 }),
        fc.fullUnicodeString({ maxLength: 500 }),
        fc.constantFrom('', '\n', 'open', 'open\n', 'a\r\nb\n\n', '\u0000\t \u2028'),
        fc.string({ maxLength: 50 }).map((s) => s.repeat(Math.floor(OUTPUT_CAP / Math.max(s.length, 1))).slice(0, OUTPUT_CAP)),
      ),
      async (stdout) => {
        const workers = [];
        const runner = new PythonRunner({
          createWorker: () => {
            const w = new FakeWorker();
            workers.push(w);
            return w;
          },
          setTimer: () => 1,
          clearTimer: () => {},
        });
        const started = runner.start();
        workers[0].emit({ type: 'ready' });
        await started;

        const p = runner.run('print("x")');
        const runMsg = workers[0].sent.find((m) => m.cmd === 'run');
        workers[0].emit({ type: 'execution-start', runId: runMsg.runId });
        workers[0].emit({ type: 'result', runId: runMsg.runId, stdout });

        const result = await p;
        assert.equal(result.stdout, stdout);
        assert.equal(runner.status, 'ready');
      },
    ),
    { numRuns: 100 },
  );
});
