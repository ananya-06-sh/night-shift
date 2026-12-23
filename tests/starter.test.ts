import assert from 'node:assert/strict';
import { test } from 'node:test';
import { projectName } from '../src/index.ts';

test('loads the TypeScript entry point', () => {
  assert.equal(projectName, 'Night Shift');
});
