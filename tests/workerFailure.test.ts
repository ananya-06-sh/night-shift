import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import { recordFailure } from '../src/workerFailure.ts';
import { newRun, read, save } from '../src/workspace.ts';
import { agents } from '../src/agents.ts';

const diagnostic = (dir: string) => JSON.parse(read(join(dir, 'workerfailure.json')));

test('worker records contain only bounded metadata, never process output or errors', () => {
  const dir = newRun('cycle-v2-');
  for (const [status, stderr, classification] of [
    [1, 'HTTP 401', 'authentication'], [1, 'HTTP 429', 'provider_limit'],
    [1, 'Permission denied', 'access_denied'], [75, '', 'connection_lost'],
    [143, 'deadline exceeded', 'timeout'], [143, '', 'interrupted'], [1, '', 'worker_error'],
  ] as const) {
    recordFailure(dir, 50, { status, signal:null, stderr: `${stderr} private-fixture` }, 87);
    assert.deepEqual(diagnostic(dir), { exitCode:status, signal:null, elapsedMs:37, classification });
  }
  recordFailure(dir, 2, { status:null, signal:'SIGTERM', error:Object.assign(new Error('private-fixture'), { code:'ETIMEDOUT' }) }, 77);
  assert.deepEqual(diagnostic(dir), { exitCode:null, signal:'SIGTERM', elapsedMs:75, classification:'timeout' });
  recordFailure(dir, 2, { status:null, signal:'SIGKILL' }, 12);
  assert.deepEqual(diagnostic(dir), { exitCode:null, signal:'SIGKILL', elapsedMs:10, classification:'signal' });
});

test('malformed worker reply gets safe invalid-output metadata without storing the reply', () => {
  const dir = newRun('cycle-v2-');
  save(join(dir, 'before.json'), JSON.stringify({ actual:[26], expected:[24] }));
  const team = agents(dir, () => 'private-fixture', 'sample', 1, expression => expression);
  assert.throws(team.detective, /Invalid detective output/);
  const data = diagnostic(dir);
  assert.ok(data.elapsedMs >= 0);
  assert.deepEqual(data, { exitCode:0, signal:null, elapsedMs:data.elapsedMs, classification:'invalid_output' });
});
