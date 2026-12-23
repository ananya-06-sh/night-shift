import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cycle } from '../src/cycle.ts';

const diagnosis = JSON.stringify({ rootCause: 'Incorrect operations', failingCase: 0 });
const proposal = JSON.stringify({ expression: 'price * units + fee - discount' });
const review = JSON.stringify({ verdict: 'approve', regressionRisk: 'zero units', additionalTest: [2,0,1,0] });
const read = (dir: string, name: string) => JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8'));

test('structured handovers isolate Guardian and add a deterministic test', async () => {
  const dir = mkdtempSync('runs/sample-');
  const prompts: string[] = [];
  const result = await cycle(dir, 1, prompt => {
    prompts.push(prompt);
    return [diagnosis, proposal, review][prompts.length - 1];
  });
  assert.equal(result?.status, 'succeeded');
  assert.equal(prompts.length, 3);
  const input = (i: number) => JSON.parse(prompts[i].split('\n').at(-1)!);
  assert.match(prompts[0], /^You are DETECTIVE/);
  assert.deepEqual(input(0).evidence, read(dir, 'before'));
  assert.match(prompts[1], /^You are SURGEON/);
  assert.deepEqual(input(1).diagnosis, read(dir, 'detective'));
  assert.match(prompts[2], /^You are GUARDIAN/);
  assert.deepEqual(input(2).candidate, read(dir, 'surgeon'));
  assert.equal(input(2).diagnosis, undefined);
  assert.equal(read(dir, 'before').passed, false);
  assert.equal(read(dir, 'after').passed, true);
  assert.deepEqual(read(dir, 'after').cases[5], read(dir, 'guardian').additionalTest);
});

test('completed cycle survives supervisor restart', async () => {
  const { attempt } = await import('../src/overnight.ts');
  const dir = mkdtempSync('runs/resume-');
  const replies = [diagnosis, proposal, review];
  await cycle(dir, 1, () => replies.shift()!);
  assert.deepEqual(attempt(dir, 1), { verified: true, tries: 1 });
  await assert.rejects(cycle(dir, 2), /Round mismatch/);
});

for (const [name, replies] of Object.entries({
  'malformed JSON': ['not JSON'],
  'citation of passing test': [diagnosis.replace(':0', ':1')],
  'unsafe proposal': [diagnosis, '{"expression":"process.exit()"}'],
  'invalid Guardian test': [diagnosis, proposal, review.replace('[2,0,1,0]', '[null]')],
  'Guardian veto': [diagnosis, proposal, review.replace('approve', 'reject')],
})) {
  test(`blocks ${name} before applying a repair`, async () => {
    const dir = mkdtempSync('runs/invalid-');
    let calls = 0;
    await assert.rejects(cycle(dir, 1, () => replies[calls++]), /failed/);
    assert.equal(calls, replies.length);
    assert.match(readFileSync(join(dir, 'shop.mjs'), 'utf8'), /price \+ units/);
    assert.equal(existsSync(join(dir, 'after.json')), false);
    if (name === 'Guardian veto') assert.equal(read(dir, 'rejected').stage, 'guardian');
  });
}

test('AI approval cannot override failed arithmetic checks', async () => {
  const dir = mkdtempSync('runs/wrong-');
  const replies = [diagnosis, '{"expression":"price + units"}', review];
  await assert.rejects(cycle(dir, 1, () => replies.shift()!), /failed/);
  assert.equal(read(dir, 'after').passed, false);
});
