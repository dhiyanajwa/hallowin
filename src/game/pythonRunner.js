// Python_Runner: main-thread owner of the Python_Worker.
// Sends player code to the worker, enforces the 5-second execution budget
// (counted from `execution-start`, so Pyodide load time is excluded), and
// replaces the worker after a timeout or an output overflow.
import { OUTPUT_CAP } from './outputCapture.js';

export { OUTPUT_CAP };
export const EXECUTION_LIMIT_MS = 5000;
export const WORKER_URL = 'src/workers/pythonWorker.js';

// Run_Button is enabled only when Python is ready (disabled while loading,
// running, or after a load error).
export function isRunDisabled(status) {
  return status !== 'ready';
}

function defaultCreateWorker() {
  return new Worker(WORKER_URL, { type: 'module' });
}

export class PythonRunner {
  // status: 'loading' | 'ready' | 'running' | 'load-error'
  constructor({
    onStatusChange = () => {},
    createWorker = defaultCreateWorker,
    executionLimitMs = EXECUTION_LIMIT_MS,
    setTimer = (fn, ms) => setTimeout(fn, ms),
    clearTimer = (id) => clearTimeout(id),
  } = {}) {
    this.onStatusChange = onStatusChange;
    this.createWorker = createWorker;
    this.executionLimitMs = executionLimitMs;
    this.setTimer = setTimer;
    this.clearTimer = clearTimer;
    this.status = null;
    this.worker = null;
    this.runIdCounter = 0;
    this.currentRunId = null; // null when no run is pending
    this.pending = null; // { resolve, reject }
    this.timerId = null;
    this.initWaiter = null; // { resolve, reject } for the current worker's init
  }

  _setStatus(status) {
    this.status = status;
    this.onStatusChange(status);
  }

  _clearTimer() {
    if (this.timerId !== null) {
      this.clearTimer(this.timerId);
      this.timerId = null;
    }
  }

  // Creates the worker and loads Pyodide. Resolves on `ready`, rejects on
  // load failure.
  start() {
    this._teardownWorker();
    this._setStatus('loading');
    const worker = this.createWorker();
    this.worker = worker;
    const initPromise = new Promise((resolve, reject) => {
      this.initWaiter = { resolve, reject };
    });
    worker.onmessage = (event) => this._onMessage(worker, event.data || {});
    worker.onerror = () => this._onMessage(worker, { type: 'init-error', message: 'Worker failed' });
    worker.postMessage({ cmd: 'init' });
    return initPromise;
  }

  // Terminates the current worker and loads a replacement. Status is
  // 'loading' until the new worker reports ready.
  restart() {
    return this.start();
  }

  // Runs player code. Resolves { stdout }; rejects with
  // { type: 'error', errorType, message, lineNumber? },
  // { type: 'timeout' }, { type: 'output-overflow' }, or { type: 'not-ready' }.
  run(code) {
    if (this.status !== 'ready' || !this.worker) {
      return Promise.reject({ type: 'not-ready' });
    }
    const runId = ++this.runIdCounter;
    this.currentRunId = runId;
    this._setStatus('running');
    return new Promise((resolve, reject) => {
      this.pending = { resolve, reject };
      this.worker.postMessage({ cmd: 'run', runId, code });
    });
  }

  _teardownWorker() {
    this._clearTimer();
    this.currentRunId = null;
    const old = this.worker;
    this.worker = null;
    if (old) {
      old.onmessage = null;
      old.onerror = null;
      old.terminate();
    }
    if (this.initWaiter) {
      // Superseded init: settle quietly so nobody waits forever.
      this.initWaiter.reject({ type: 'superseded' });
      this.initWaiter = null;
    }
  }

  // Settles the pending run exactly once and invalidates the run id.
  _settle(kind, value) {
    const pending = this.pending;
    this._clearTimer();
    this.pending = null;
    this.currentRunId = null;
    if (!pending) return null;
    return () => (kind === 'resolve' ? pending.resolve(value) : pending.reject(value));
  }

  // Kills the worker, starts a replacement, and rejects the pending run.
  _failAndRestart(reason) {
    const settle = this._settle('reject', { type: reason });
    this.restart().catch(() => {});
    if (settle) settle();
  }

  _onMessage(worker, msg) {
    if (worker !== this.worker) return; // message from a replaced worker

    if (msg.type === 'ready') {
      if (!this.initWaiter) return;
      const waiter = this.initWaiter;
      this.initWaiter = null;
      this._setStatus('ready');
      waiter.resolve();
      return;
    }
    if (msg.type === 'init-error') {
      if (!this.initWaiter) return;
      const waiter = this.initWaiter;
      this.initWaiter = null;
      this._setStatus('load-error');
      waiter.reject({ type: 'load-error', message: msg.message });
      return;
    }

    // Everything else is run-scoped: drop anything not from the current run.
    if (this.currentRunId === null || msg.runId !== this.currentRunId) return;

    if (msg.type === 'execution-start') {
      this._clearTimer();
      const runId = this.currentRunId;
      this.timerId = this.setTimer(() => {
        this.timerId = null;
        if (this.currentRunId === runId) this._failAndRestart('timeout');
      }, this.executionLimitMs);
    } else if (msg.type === 'result') {
      const stdout = typeof msg.stdout === 'string' ? msg.stdout : String(msg.stdout ?? '');
      if (stdout.length > OUTPUT_CAP) {
        this._failAndRestart('output-overflow');
        return;
      }
      const settle = this._settle('resolve', { stdout });
      this._setStatus('ready');
      if (settle) settle();
    } else if (msg.type === 'error') {
      const err = { type: 'error', errorType: msg.errorType, message: msg.message };
      if (msg.lineNumber !== undefined) err.lineNumber = msg.lineNumber;
      const settle = this._settle('reject', err);
      this._setStatus('ready');
      if (settle) settle();
    } else if (msg.type === 'output-overflow') {
      this._failAndRestart('output-overflow');
    }
  }
}
