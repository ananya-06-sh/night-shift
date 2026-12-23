import { test } from 'node:test';
import assert from 'node:assert/strict';
import data from '../submission/overnight.json' with { type: 'json' };
import { brief, inspect, duration, explainRound } from '../observatory/evidence.js';

test('v1 timeline and replay reconcile raw values and all 180 expectations', () => {
  const run = inspect(data);
  assert.equal(run.rows.length, 36);
  assert.equal(run.rows[0].ms, 48169);
  assert.equal(run.rows[0].beforeCount, 1);
  assert.equal(run.total, 180);
  assert.equal(duration(run.end - run.start), '6h 00m');
  assert.equal(duration(run.m.roundTimeMs), '24m 51s');
});

test('inconsistent checks, timings, IDs or totals cannot be presented as verified', () => {
  for (const change of [
    d => d.rounds[0].before[0] = 22,
    d => d.rounds[0].after[0]++,
    d => d.rounds[1].expected[2]++,
    d => d.rounds[1].startedUtc = d.rounds[0].startedUtc,
    d => d.rounds[1].omegaExecutionId = d.rounds[0].omegaExecutionId,
    d => d.metrics.passedAfter--,
    d => d.rounds[1].verified = false,
  ]) {
    const copy = structuredClone(data);
    change(copy);
    assert.throws(() => inspect(copy), /Inconsistent archive/);
  }
});

test('guide and Studio explain only patterns supported by all recorded cases', () => {
  const { rows, cases } = inspect(data);
  const example = rows[1];
  assert.deepEqual([example.before[0], example.after[0], example.before[2], example.after[2]], [26,24,10,6]);
  assert.equal(explainRound(example, cases).label, 'Discount added instead of subtracted');
  const patterns = rows.map(row => explainRound(row, cases).label);
  assert.equal(new Set(patterns).size, 6);
  assert.ok(!patterns.includes('Incorrect order total'));
  const unknown = { ...example, before: [...example.before] };
  unknown.before[4]++;
  assert.equal(explainRound(unknown, cases).label, 'Incorrect order total');
});

test('Morning Brief includes each execution, limitations and only selected fields', () => {
  const copy = structuredClone(data);
  copy.rounds[0].privateNote = 'not-for-export';
  const text = brief(inspect(copy));
  assert.match(text, /60\/180 before → 180\/180 after/);
  assert.match(text, /Not a blind evaluation/);
  assert.doesNotMatch(text, /not-for-export/);
  for (const row of data.rounds) assert.equal(text.split(row.omegaExecutionId).length, 2);
});
