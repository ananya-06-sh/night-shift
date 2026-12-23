import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { cycle } from './cycle.ts';
import { save } from './workflow.ts';

const interval = 10 * 60_000;
const duration = 6 * 60 * 60_000;
const script = fileURLToPath(import.meta.url);

export function attempt(dir: string, multiplier: number) {
  for (let tries = 1; tries <= 2; tries++) {
    const child = spawnSync(process.execPath, [script, 'child', dir, String(multiplier)], {
      timeout: 240_000, stdio: 'ignore', windowsHide: true,
    });
    if (child.status === 0) return { verified: true, tries };
    // A rejected candidate needs investigation, not another replay of the same patch.
    if (existsSync(join(dir, 'after.json'))) return { verified: false, tries };
  }
  return { verified: false, tries: 2 };
}

async function supervise(root: string) {
  const state = join(root, 'schedule.json');
  if (!existsSync(state)) save(state, JSON.stringify({ start: Date.now() }));
  const { start } = JSON.parse(readFileSync(state, 'utf8'));
  const end = start + duration;
  console.log(root, new Date(start).toISOString(), new Date(end).toISOString());
  let passed = 0;
  let failed = 0;
  for (let index = 0; index < duration / interval; index++) {
    const due = start + index * interval;
    if (Date.now() < due) await delay(due - Date.now());
    const dir = join(root, `round-${index + 1}`);
    const receipt = join(dir, 'result.json');
    if (!existsSync(receipt)) {
      const started = Date.now();
      if (started >= due + interval && !existsSync(dir)) continue;
      mkdirSync(dir, { recursive: true });
      const outcome = attempt(dir, index + 1);
      save(receipt, JSON.stringify({ started, ...outcome, ended: Date.now() }));
    }
    const result = JSON.parse(readFileSync(receipt, 'utf8'));
    if (result.verified) passed++;
    else failed++;
    console.log(index + 1, result);
  }
  if (Date.now() < end) await delay(end - Date.now());
  const missed = duration / interval - passed - failed;
  save(join(root, 'summary.json'), JSON.stringify({ start, end, finished: Date.now(), passed, failed, missed }));
  if (failed || missed) process.exitCode = 1;
}

if (import.meta.main) {
  const [, , mode, dir, value] = process.argv;
  if (mode === 'child') {
    const result = await cycle(dir, Number(value));
    const report = JSON.parse(readFileSync(join(dir, 'after.json'), 'utf8'));
    if (!report.passed) throw new Error('Missing verification');
    if (result) save(join(dir, 'omega.json'), JSON.stringify({ id: result.id, status: result.status }));
  } else if (mode === 'resume' && /^night-[a-zA-Z0-9]{6}$/.test(dir) && existsSync(join('runs', dir, 'schedule.json'))) {
    await supervise(join('runs', dir));
  } else if (!mode) {
    await supervise(mkdtempSync('runs/night-'));
  } else throw new Error('Expected resume night-XXXXXX');
}
