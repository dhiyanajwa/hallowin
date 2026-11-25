import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
);

// Validates: Requirements 14.8
test('package.json test script is "node --test"', () => {
  assert.equal(pkg.scripts.test, 'node --test');
});
