// Python_Worker: loads Pyodide and runs player code off the main thread.
// Started with: new Worker('src/workers/pythonWorker.js', { type: 'module' })
import { createOutputCapture } from '../game/outputCapture.js';

const PYODIDE_VERSION = '0.27.7';
const PYODIDE_BASE = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

let pyodide = null;

// Loads the Pyodide runtime (served from the browser HTTP cache when cached).
async function init() {
  try {
    const { loadPyodide } = await import(PYODIDE_BASE + 'pyodide.mjs');
    pyodide = await loadPyodide({ indexURL: PYODIDE_BASE });
    // Player code gets no network access (Requirement 5.15).
    self.fetch = undefined;
    self.XMLHttpRequest = undefined;
    self.WebSocket = undefined;
    self.postMessage({ type: 'ready' });
  } catch (err) {
    self.postMessage({ type: 'init-error', message: String((err && err.message) || err) });
  }
}

// Splits a Pyodide error into type, message, and (for SyntaxError) line number.
function describeError(err) {
  const text = String((err && err.message) || err);
  const lines = text.trim().split('\n');
  const last = lines[lines.length - 1] || '';
  const colon = last.indexOf(':');
  const errorType = colon > 0 ? last.slice(0, colon).trim() : 'Error';
  const message = colon > 0 ? last.slice(colon + 1).trim() : last.trim();
  const out = { errorType, message };
  if (errorType === 'SyntaxError' || errorType === 'IndentationError' || errorType === 'TabError') {
    // Prefer the traceback frame for player code, else "line N" in the message.
    const m = text.match(/File "<exec>", line (\d+)/) || text.match(/line (\d+)/);
    if (m) out.lineNumber = Number(m[1]);
  }
  return out;
}

// Runs one piece of player code with a fresh namespace and capped stdout.
function run(runId, code) {
  self.postMessage({ type: 'execution-start', runId });

  const capture = createOutputCapture();
  pyodide.setStdout({
    batched: (line) => {
      if (!capture.append(line)) {
        // Throwing from the handler aborts the running Python call.
        throw new Error('OUTPUT_CAP_EXCEEDED');
      }
    },
  });

  // Fresh globals per run: nothing from earlier runs is reachable (Requirement 5.19).
  const globals = pyodide.globals.get('dict')();
  try {
    pyodide.runPython(code, { globals });
    if (capture.isOverflowed()) {
      self.postMessage({ type: 'output-overflow', runId });
    } else {
      self.postMessage({ type: 'result', runId, stdout: capture.getText() });
    }
  } catch (err) {
    if (capture.isOverflowed()) {
      self.postMessage({ type: 'output-overflow', runId });
    } else {
      self.postMessage({ type: 'error', runId, ...describeError(err) });
    }
  } finally {
    globals.destroy();
  }
}

self.onmessage = (event) => {
  const msg = event.data || {};
  if (msg.cmd === 'init') {
    init();
  } else if (msg.cmd === 'run' && pyodide) {
    run(msg.runId, String(msg.code));
  }
};
