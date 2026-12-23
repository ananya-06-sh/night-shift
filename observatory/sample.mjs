import { fork } from 'node:child_process';
import { join } from 'node:path';
import { hasFile, newRun, read } from '../src/workspace.ts';

// Only publish structured arithmetic evidence. Never forward agent prose, logs,
// paths, prompts, journal entries or child process errors to the web server.
export function project(dir, fault) {
  const get = name => {
    const path = join(dir, `${name}.json`);
    return hasFile(path) ? JSON.parse(read(path)) : null;
  };
  const numbers = row => Array.isArray(row) && row.length === 4 && row.every(n => Number.isInteger(n) && n >= 0 && n <= 1000);
  function report(name, length) {
    const data = get(name);
    if (!data) return [];
    if (data.cases.length !== length) throw Error();
    return data.cases.map((inputs, i) => {
      if (!numbers(inputs)) throw Error();
      const [p,u,f,d] = inputs;
      const expected = p * u + fault * f - d;
      const actual = data.actual[i];
      if (expected !== data.expected[i] || !(actual === null || Number.isFinite(actual))) throw Error();
      return { inputs, expected, actual };
    });
  }
  const before = report('before', 5), after = report('after', 6);
  const cited = get('detective')?.failingCase;
  const expression = get('surgeon')?.expression;
  const review = get('guardian');
  const result = { before, after };
  if (Number.isInteger(cited) && cited >= 0 && cited < before.length && before[cited].actual !== before[cited].expected) result.cited = cited;
  if (typeof expression === 'string' && expression.length <= 100 && /^(?:price|units|fee|discount|[0-9 +*()-])+$/.test(expression)) result.expression = expression;
  if (numbers(review?.additionalTest) && ['approve', 'reject'].includes(review.verdict)) {
    result.verdict = review.verdict;
    result.extra = review.additionalTest;
  }
  return result;
}

export function verified(result) {
  return result.verdict === 'approve' && result.expression && Number.isInteger(result.cited) &&
    result.before.length === 5 && result.after.length === 6 && result.after.every(({ inputs, actual, expected }, i) =>
      actual === expected && inputs.every((v, j) => v === (i === 5 ? result.extra : result.before[i].inputs)[j]));
}

export function launch(fault, progress) {
  return new Promise((resolve, reject) => {
    const child = fork(new URL('./sample.mjs', import.meta.url), [String(fault)], {
      stdio: ['ignore','ignore','ignore','ipc'], windowsHide: true, execArgv: [], timeout: 300000,
    });
    let result;
    child.on('message', message => {
      if (message.done) result = message;
      else progress(message);
    });
    child.once('error', () => reject(Error('Cannot launch sample')));
    child.once('close', code => code === 0 && result ? resolve(result) : reject(Error('Sample interrupted')));
  });
}

if (import.meta.main && process.send) {
  const fault = Number(process.argv[2]);
  if (!Number.isInteger(fault) || fault < 1 || fault > 6) throw Error('Unsupported sample');
  const { cycle, tirion } = await import('../src/cycle.ts');
  const dir = newRun('cycle-v2-');
  let stage = 0, provider = false, succeeded = false;
  const notify = () => process.send({ stage, evidence: project(dir, fault) });
  notify();
  try {
    const outcome = await cycle(dir, fault, (prompt, cwd) => {
      stage++;
      notify();
      let reply;
      try { reply = tirion(prompt, cwd); }
      catch { provider = true; throw Error('Worker unavailable'); }
      if (stage === 3) {
        stage = 4;
        notify(); // Guardian returned; validation and independent checks are pending.
      }
      return reply;
    });
    succeeded = outcome?.status === 'succeeded';
  } catch { /* Only the classified outcome below crosses the IPC boundary. */ }
  const evidence = project(dir, fault);
  const status = succeeded && verified(evidence) ? 'verified' : provider ? 'provider' :
    evidence.verdict === 'reject' ? 'rejected' : evidence.after.length ? 'unverified' : 'failed';
  process.send({ done: true, stage, evidence, status });
}
