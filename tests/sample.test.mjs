import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import { samplePDF, sampleBrief } from '../observatory/journey.js';
import { cycle } from '../src/cycle.ts';
import { observatory } from '../observatory/serve.mjs';
import { project, verified } from '../observatory/sample.mjs';
import { newRun, save } from '../src/workspace.ts';

test('loopback API requires exact origin, controlled choice and single-use confirmation', async t => {
  let calls = 0, finish;
  const server = observatory((fault, progress) => {
    calls++;
    progress({ stage: 1 });
    return new Promise(resolve => { finish = resolve; });
  }, true);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const headers = { 'x-rehearsal':'sample-v2', 'content-type':'application/json', origin:base };
  const post = (path, body, extra = {}) => fetch(`${base}/api/${path}`, { method:'POST', headers:{ ...headers, ...extra }, body:JSON.stringify(body) });
  const list = async () => (await (await fetch(base + '/api/runs', { headers })).json()).history;
  for (const path of ['/runs','/sample.mjs','/../.env','/src/cycle.ts']) assert.equal((await fetch(base + path)).status, 404);
  assert.equal((await fetch(base + '/api/runs')).status, 403);
  assert.equal((await post('prepare', { fault:2 }, { origin:'null' })).status, 403);
  for (const fault of [0,7,1.5,'2',null,{},'../']) assert.equal((await post('prepare',{ fault })).status,400);
  assert.equal((await post('prepare',{ fault:2, command:'extra' })).status,400);
  const { token } = await (await post('prepare', { fault:2 })).json();
  const input = { fault:2, token, confirm:true };
  for (const invalid of [{ fault:3 },{ confirm:false },{ token:null },{ file:'extra' }]) {
    assert.equal((await post('start', { ...input, ...invalid })).status,400);
  }
  assert.equal(calls,0);
  const responses = await Promise.all([post('start', input), post('start', input)]);
  assert.deepEqual(responses.map(r => r.status).sort(), [202,409]);
  assert.equal(calls,1);
  assert.equal((await list())[0].stage,1);
  finish({ status:'provider' });
  assert.equal((await list())[0].status,'provider');
  assert.equal((await post('start',input)).status,400);
});

test('real Omega cycle with scripted workers produces an independently checked sample report', async () => {
  const dir = newRun('cycle-v2-');
  const replies = [
    { rootCause:'Discount sign', failingCase:0 },
    { expression:'price * units + 2 * fee - discount' },
    { verdict:'approve', regressionRisk:'Zero units', additionalTest:[9,0,3,1] },
  ];
  const outcome = await cycle(dir,2,() => JSON.stringify(replies.shift()));
  assert.equal(outcome.status,'succeeded');
  assert.equal(replies.length,0);
  const evidence = project(dir,2);
  assert.ok(verified(evidence));
  const run = { fault:2, evidence, started:Date.now(), status:'verified' };
  assert.match(sampleBrief(run), /6 of 6 orders matched/);
  const pdf = samplePDF(run);
  assert.ok(pdf.startsWith('%PDF-1.4'));
  assert.ok(pdf.includes('6 of 6 orders matched'));
  const xref = Number(pdf.split('startxref\n')[1].split('\n')[0]);
  assert.equal(pdf.slice(xref, xref + 4), 'xref');
  pdf.slice(xref).split('\n').slice(3,9).forEach((entry,i) => {
    assert.ok(pdf.slice(Number(entry.slice(0,10))).startsWith(`${i + 1} 0 obj`));
  });
});

test('sample projection excludes private fields and requires an independently checked extra case', () => {
  const dir = newRun('cycle-v2-');
  const write = (name, value) => save(join(dir, name + '.json'), JSON.stringify(value));
  const cases = [[7,3,2,1],[0,0,0,0],[23,0,4,2],[1,99,9,5],[99,4,0,0]];
  const expected = [24,0,6,112,396];
  write('before', { cases, expected, actual:[26,0,10,122,396] });
  write('detective', { failingCase:0, rootCause:'private fixture' });
  write('surgeon', { expression:'price * units + 2 * fee - discount' });
  const extra = [3,2,1,1];
  write('guardian', { additionalTest:extra, verdict:'approve', regressionRisk:'private fixture' });
  assert.ok(!verified(project(dir,2)));
  write('after',{ cases:[...cases,extra], expected:[...expected,7], actual:[...expected,7] });
  const output = project(dir,2);
  assert.doesNotMatch(JSON.stringify(output),/private fixture/);
  assert.ok(verified(output));
  output.after[5].actual = 8;
  assert.ok(!verified(output));
});
