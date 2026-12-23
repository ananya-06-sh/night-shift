import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { linkSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { test } from 'node:test';
import { cycle, tirion } from '../src/cycle.ts';
import { attempt } from '../src/overnight.ts';
import { save } from '../src/workflow.ts';
import { newRun, runDir } from '../src/workspace.ts';

const fixture = () => mkdtempSync('runs/security-');
const noWorker = () => assert.fail('Unexpected model invocation');

test('rejects escapes, traversal back into runs and writes at the runs root', async () => {
  const dir = fixture();
  for (const path of [resolve('.'), 'runs', `${dir}/../${basename(dir)}`, `${dir}\\..\\other`]) {
    assert.throws(() => runDir(path), /Invalid run path/);
    assert.throws(() => attempt(path, 1), /Invalid run path/);
    await assert.rejects(cycle(path, 1, noWorker), /Invalid run path/);
  }
  assert.throws(() => save(`${dir}/../escape.json`, 'bad'), /Invalid artifact/);
  assert.throws(() => save(`${dir}/file.json:stream`, 'bad'), /Invalid artifact/);
});

test('rejects junctions in parent directories and at artifact destinations', async () => {
  const dir = fixture();
  const target = resolve(fixture());
  mkdirSync(join(target, 'nested'));
  symlinkSync(target, join(dir, 'redirect'), 'junction');
  await assert.rejects(cycle(join(dir, 'redirect', 'nested'), 1, noWorker), /Unsafe run directory/);
  symlinkSync(target, join(dir, 'v2.json'), 'junction');
  await assert.rejects(cycle(dir, 1, noWorker), /Unsafe run artifact/);
  assert.throws(() => save(join(dir, 'v2.json'), '{}'), /Unsafe run artifact/);
});

test('rejects linked marker, checkpoint and Omega journal files before use', async () => {
  for (const name of ['v2.json', 'checkpoint.json', 'journal.json']) {
    const dir = fixture();
    const sentinel = join(dir, 'sentinel.json');
    writeFileSync(sentinel, 'unchanged');
    linkSync(sentinel, join(dir, name));
    await assert.rejects(cycle(dir, 1, noWorker), /Unsafe run artifact/);
    assert.equal(readFileSync(sentinel, 'utf8'), 'unchanged');
  }
});

test('atomic replacement never follows a pre-planted temporary file', () => {
  const dir = fixture();
  const file = join(dir, 'checkpoint.json');
  const sentinel = join(dir, 'sentinel.json');
  writeFileSync(sentinel, 'unchanged');
  linkSync(sentinel, `${file}.tmp`);
  save(file, 'first');
  save(file, 'second');
  assert.equal(readFileSync(file, 'utf8'), 'second');
  assert.equal(readFileSync(sentinel, 'utf8'), 'unchanged');
});

test('worker fails closed without a trusted absolute executable', () => {
  const original = process.env.TIRION_EXECUTABLE;
  const dir = fixture();
  try {
    delete process.env.TIRION_EXECUTABLE;
    assert.throws(() => tirion('test', dir), /TIRION_EXECUTABLE/);
    process.env.TIRION_EXECUTABLE = 'tirion';
    assert.throws(() => tirion('test', dir), /TIRION_EXECUTABLE/);
    const fake = resolve(dir, process.platform === 'win32' ? 'tirion.exe' : 'tirion');
    writeFileSync(fake, '', { mode: 0o700 });
    process.env.TIRION_EXECUTABLE = fake;
    assert.throws(() => tirion('test', dir), /Unsafe Tirion executable/);
  } finally {
    if (original === undefined) delete process.env.TIRION_EXECUTABLE;
    else process.env.TIRION_EXECUTABLE = original;
  }
});

test('expired overnight resume logs only fixed verdicts, not receipt or parser data', () => {
  const root = newRun('night-v2-');
  save(join(root, 'schedule.json'), JSON.stringify({ start: 0 }));
  const dir = join(root, 'round-1');
  mkdirSync(dir);
  const receipt = join(dir, 'result.json');
  const resume = () => spawnSync(process.execPath, ['src/overnight.ts', 'resume', basename(root)],
    { encoding: 'utf8', timeout: 90000 });
  save(receipt, JSON.stringify({ verified: 'sensitive-fixture', token: 'sensitive-fixture' }));
  const result = resume();
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Round 1 failed/);
  assert.doesNotMatch(result.stdout + result.stderr, /sensitive-fixture/);
  save(receipt, 'sensitive-fixture');
  const invalid = resume();
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /Overnight run failed/);
  assert.doesNotMatch(invalid.stdout + invalid.stderr, /sensitive-fixture/);
});
