// Pure helper that counts captured stdout characters and flags overflow.
// No DOM, Pyodide, or storage access, so it runs under node --test.

export const OUTPUT_CAP = 10000; // characters, Requirement 5.16

// Creates a capture buffer. Lines arrive without their newline (Pyodide's
// batched stdout strips it), so each line counts as length + 1.
export function createOutputCapture(cap = OUTPUT_CAP) {
  const lines = [];
  let total = 0;
  let overflowed = false;

  return {
    // Adds one line. Returns false (and stores nothing) once the cap is exceeded.
    append(line) {
      if (overflowed) return false;
      const cost = line.length + 1;
      if (total + cost > cap) {
        overflowed = true;
        return false;
      }
      lines.push(line);
      total += cost;
      return true;
    },
    // Captured text, each line terminated by a newline.
    getText() {
      return lines.length ? lines.join('\n') + '\n' : '';
    },
    isOverflowed() {
      return overflowed;
    },
    length() {
      return total;
    },
  };
}
