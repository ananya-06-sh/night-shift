import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cycle } from '../src/cycle.ts';

test('sample goes red to green only after independent checks', async () => {
  const dir = mkdtempSync('runs/sample-');
  const result = await cycle(dir, 3, () => 'price * units + 3 * fee - discount');
  assert.equal(result?.status, 'succeeded');
  assert.equal(JSON.parse(readFileSync(join(dir, 'before.json'), 'utf8')).passed, false);
  assert.equal(JSON.parse(readFileSync(join(dir, 'after.json'), 'utf8')).passed, true);
});

test('completed cycle survives a supervisor restart without calling a worker', async () => {
  const { attempt } = await import('../src/overnight.ts');
  const dir = mkdtempSync('runs/resume-');
  await cycle(dir, 6, () => 'price * units + 6 * fee - discount');
  assert.deepEqual(attempt(dir, 6), { verified: true, tries: 1 });
});

test('rejects unsafe output and incorrect repairs', async () => {
  await assert.rejects(cycle(mkdtempSync('runs/unsafe-'), 1, () => 'process.exit()'), /Invalid repair/);
  await assert.rejects(cycle(mkdtempSync('runs/wrong-'), 1, () => 'price + units'), /failed/);
});
