import { basename, join } from 'node:path';
import { hasFile, newRun, read, resumeDir, roundDir, runDir, save } from './workspace.ts';
import { spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { cycle } from './cycle.ts';

const interval = 10 * 60_000;
const duration = 6 * 60 * 60_000;
const script = fileURLToPath(import.meta.url);

export function attempt(dir: string, multiplier: number) {
  dir = runDir(dir);
  for (let tries = 1; tries <= 2; tries++) {
    const child = spawnSync(process.execPath, [script, 'child', dir, String(multiplier)], {
      timeout: 240_000, stdio: 'ignore', windowsHide: true,
    });
    if (child.status === 0) return { verified: true, tries };
    // A rejected candidate needs investigation, not another replay of the same patch.
    if (hasFile(join(dir, 'after.json')) || hasFile(join(dir, 'rejected.json'))) {
      return { verified: false, tries };
    }
  }
  return { verified: false, tries: 2 };
}

async function supervise(root: string) {
  const state = join(root, 'schedule.json');
  if (!hasFile(state)) save(state, JSON.stringify({ start: Date.now() }));
  const { start } = JSON.parse(read(state));
  if (!Number.isSafeInteger(start) || start < 0 || start > Date.now()) throw new Error('Invalid schedule');
  const end = start + duration;
  console.log(basename(root), new Date(start).toISOString(), new Date(end).toISOString());
  let passed = 0;
  let failed = 0;
  for (let index = 0; index < duration / interval; index++) {
    const due = start + index * interval;
    if (Date.now() < due) await delay(due - Date.now());
    const dir = roundDir(root, index + 1, Date.now() >= due + interval);
    if (!dir) continue;
    const receipt = join(dir, 'result.json');
    if (!hasFile(receipt)) {
      const started = Date.now();
      const outcome = attempt(dir, index + 1);
      save(receipt, JSON.stringify({ started, ...outcome, ended: Date.now() }));
    }
    const verified = JSON.parse(read(receipt))?.verified === true;
    if (verified) passed++;
    else failed++;
    console.log('Round', index + 1, verified ? 'verified' : 'failed');
  }
  if (Date.now() < end) await delay(end - Date.now());
  const missed = duration / interval - passed - failed;
  save(join(root, 'summary.json'), JSON.stringify({ start, end, finished: Date.now(), passed, failed, missed }));
  if (failed || missed) process.exitCode = 1;
}

async function main() {
  const [, , mode, dir, value] = process.argv;
  if (mode === 'child') {
    const workspace = runDir(dir);
    await cycle(workspace, Number(value));
    const report = JSON.parse(read(join(workspace, 'after.json')));
    if (report.passed !== true) throw new Error('Missing verification');
  } else if (mode === 'resume') {
    const root = resumeDir(dir);
    if (!hasFile(join(root, 'schedule.json'))) throw new Error('Missing schedule');
    await supervise(root);
  } else if (!mode) {
    await supervise(newRun('night-v2-'));
  } else throw new Error('Expected resume night-v2-XXXXXX');
}

if (import.meta.main) {
  await main().catch(() => {
    console.error('Overnight run failed. Check the run name, schedule and local artifacts.');
    process.exitCode = 1;
  });
}
