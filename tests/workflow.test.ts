import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runWorkflow } from '../src/workflow.ts';

test('a killed repair resumes from detect without repeating it', async () => {
  const dir = mkdtempSync('runs/crash-');
  const child = spawnSync(process.execPath, ['tests/crash.ts', dir], { timeout: 60000 });
  assert.ifError(child.error);
  assert.notEqual(child.status, 0);
  if (process.platform !== 'win32') assert.equal(child.signal, 'SIGKILL');
  const checkpoint = JSON.parse(readFileSync(join(dir, 'checkpoint.json'), 'utf8'));
  assert.deepEqual(checkpoint.nextNodeIds, ['repair']);
  const actions = {
    detect: () => assert.fail('replayed detect'), repair: () => 'fixed', verify: () => 'verified',
  };
  const result = await runWorkflow(dir, actions);
  assert.equal(result?.steps.at(-1)?.toolResult?.content, 'verified');
  assert.equal(await runWorkflow(dir, actions), undefined);
});

test('Omega runs three tools and persists completion', async () => {
  const dir = mkdtempSync('runs/smoke-');
  const result = await runWorkflow(dir, {
    detect: () => 'red', repair: () => 'patched', verify: () => 'green',
  });
  assert.ok(result);
  assert.equal(result.steps.at(-1)?.toolResult?.content, 'green');
  assert.equal(result.supersteps, 3);
  assert.equal(JSON.parse(readFileSync(join(dir, 'checkpoint.json'), 'utf8')).phase, 'finished');
});
