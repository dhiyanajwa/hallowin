import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OUTPUT_CAP, createOutputCapture } from '../src/game/outputCapture.js';

// Each appended line costs line.length + 1 (the newline Pyodide strips).

test('OUTPUT_CAP is 10,000', () => {
  assert.equal(OUTPUT_CAP, 10000);
});

test('exactly 10,000 characters (9,999 + newline) succeeds', () => {
  const cap = createOutputCapture();
  assert.equal(cap.append('a'.repeat(9999)), true);
  assert.equal(cap.length(), 10000);
  assert.equal(cap.isOverflowed(), false);
  assert.equal(cap.getText().length, 10000);
});

test('10,001 characters (10,000 + newline) overflows', () => {
  const cap = createOutputCapture();
  assert.equal(cap.append('a'.repeat(10000)), false);
  assert.equal(cap.isOverflowed(), true);
  assert.equal(cap.getText(), '');
});

test('many short lines: 10,000 total succeeds, one more character overflows', () => {
  const cap = createOutputCapture();
  for (let i = 0; i < 5000; i++) assert.equal(cap.append('x'), true); // 2 chars each
  assert.equal(cap.length(), 10000);
  assert.equal(cap.isOverflowed(), false);
  assert.equal(cap.append(''), false); // costs 1 more -> 10,001
  assert.equal(cap.isOverflowed(), true);
});

test('after overflow, later appends are rejected and nothing is stored', () => {
  const cap = createOutputCapture();
  cap.append('a'.repeat(10000));
  assert.equal(cap.append('b'), false);
  assert.equal(cap.getText(), '');
});

test('empty capture has empty text and zero length', () => {
  const cap = createOutputCapture();
  assert.equal(cap.getText(), '');
  assert.equal(cap.length(), 0);
});
