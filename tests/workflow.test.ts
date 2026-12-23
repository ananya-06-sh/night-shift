import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cycle } from '../src/cycle.ts';
import { runWorkflow } from '../src/workflow.ts';

test('killed Guardian resumes with the saved Surgeon proposal and no repeated calls', async () => {
  const dir = mkdtempSync('runs/crash-');
  const child = spawnSync(process.execPath, ['tests/crash.ts', dir], { timeout: 90000 });
  assert.ifError(child.error);
  assert.notEqual(child.status, 0);
  if (process.platform !== 'win32') assert.equal(child.signal, 'SIGKILL');
  const checkpoint = JSON.parse(readFileSync(join(dir, 'checkpoint.json'), 'utf8'));
  assert.deepEqual(checkpoint.nextNodeIds, ['guardian']);
  assert.deepEqual(checkpoint.completedNodeIds, ['detect', 'detective', 'surgeon']);
  const calls: string[] = [];
  const result = await cycle(dir, 1, prompt => {
    calls.push(prompt);
    return JSON.stringify({ verdict: 'approve', regressionRisk: 'zero units', additionalTest: [9,0,3,1] });
  });
  assert.equal(calls.length, 1);
  assert.match(calls[0], /^You are GUARDIAN.*\n.*price \* units \+ fee - discount/);
  assert.equal(result?.steps.at(-1)?.toolResult?.content, 'verified');
  assert.equal(await cycle(dir, 1, () => assert.fail('replayed worker')), undefined);
});

test('Omega persists five completed stages', async () => {
  const dir = mkdtempSync('runs/smoke-');
  const result = await runWorkflow(dir, {
    detect: () => 'red', detective: () => 'cause', surgeon: () => 'proposal',
    guardian: () => 'review', verify: () => 'green',
  });
  assert.ok(result);
  assert.equal(result.steps.at(-1)?.toolResult?.content, 'green');
  assert.equal(result.supersteps, 5);
  assert.equal(JSON.parse(readFileSync(join(dir, 'checkpoint.json'), 'utf8')).phase, 'finished');
});
