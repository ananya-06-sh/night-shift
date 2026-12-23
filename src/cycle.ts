import { spawnSync } from 'node:child_process';
import { hasFile, read, runDir, workspaceRoot } from './workspace.ts';
import { accessSync, constants, lstatSync, realpathSync } from 'node:fs';
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { agents } from './agents.ts';
import { recordFailure } from './workerFailure.ts';
import { runWorkflow, save } from './workflow.ts';

function executable() {
  const path = process.env.TIRION_EXECUTABLE;
  const windows = process.platform === 'win32';
  if (!path || !isAbsolute(path) || (windows && !/^[a-z]:[\\/]/i.test(path)) ||
      path.split(/[\\/]/).includes('..') ||
      (windows ? basename(path).toLowerCase() !== 'tirion.exe' : basename(path) !== 'tirion')) {
    throw new Error('Set TIRION_EXECUTABLE to the absolute path of the trusted Tirion binary');
  }
  const file = resolve(path);
  const info = lstatSync(file);
  if (!info.isFile() || relative(file, realpathSync.native(file)) !== '' ||
      (!windows && (info.mode & 0o022) !== 0)) throw new Error('Unsafe Tirion executable');
  const local = relative(workspaceRoot, file);
  if (!isAbsolute(local) && !local.startsWith(`..${sep}`)) throw new Error('Unsafe Tirion executable');
  accessSync(file, constants.X_OK);
  return file;
}

export function tirion(prompt: string, dir: string): string {
  dir = runDir(dir);
  const started = performance.now();
  let binary: string;
  try { binary = executable(); }
  catch (error) {
    recordFailure(dir, started);
    if (error instanceof Error && (error.message.startsWith('Set TIRION_EXECUTABLE') || error.message === 'Unsafe Tirion executable')) throw error;
    throw new Error('Tirion executable unavailable');
  }
  const worker = spawnSync(binary, ['--mode', 'ask', '--access', 'manual',
    '--prompt-permission-mode', 'fail-on-ask', '--timeout', '65', '--prompt', '-'], {
    cwd: dir, shell: false, input: prompt, encoding: 'utf8', timeout: 75000, maxBuffer: 65536, windowsHide: true,
  });
  if (worker.error || worker.status !== 0) {
    recordFailure(dir, started, worker);
    throw new Error('Tirion worker failed');
  }
  return worker.stdout.trim();
}

// Only arithmetic in the sample's return statement is editable. Never execute free-form model output.
function application(expression: string) {
  if (expression.length > 100 || !/^(?:price|units|fee|discount|[0-9 +*()-])+$/.test(expression)
      || /\*\*|--|\+\+/.test(expression)) throw new Error('Invalid repair expression');
  return `export function total(price, units, fee, discount) { return ${expression}; }\n`;
}

function check(dir: string, multiplier: number, extra?: number[]) {
  const cases = [[7, 3, 2, 1], [0, 0, 0, 0], [23, 0, 4, 2], [1, 99, 9, 5], [99, 4, 0, 0]];
  if (extra) cases.push(extra);
  const child = spawnSync(process.execPath, ['--input-type=module', '-e',
    `import {total} from './shop.mjs'; console.log(JSON.stringify(${JSON.stringify(cases)}.map(row => total(...row))))`],
    { cwd: dir, encoding: 'utf8', timeout: 5000, env: { SystemRoot: process.env.SystemRoot } });
  if (child.status !== 0 || child.error) throw new Error('Sample failed to execute');
  const actual: number[] = JSON.parse(child.stdout);
  const expected = cases.map(([price, units, fee, discount]) => price * units + multiplier * fee - discount);
  return { cases, actual, expected, passed: expected.every((value, i) => actual[i] === value) };
}

export async function cycle(dir: string, multiplier = 1, worker = tirion) {
  dir = runDir(dir);
  const app = join(dir, 'shop.mjs');
  const marker = join(dir, 'v2.json');
  if (!Number.isSafeInteger(multiplier) || multiplier < 1 || multiplier > 36) throw new Error('Invalid multiplier');
  if (!hasFile(marker)) {
    if (hasFile(join(dir, 'before.json')) || hasFile(join(dir, 'checkpoint.json'))) throw new Error('Legacy workspace');
    save(marker, JSON.stringify({ multiplier }));
  } else if (JSON.parse(read(marker)).multiplier !== multiplier) throw new Error('Round mismatch');
  const faults = [
    'price + units + fee + discount',
    `price * units + ${multiplier} * fee + discount`,
    `price * (units - 1) + ${multiplier} * fee - discount`,
    `units * (price + ${multiplier} * fee) - discount`,
    'price * units - discount',
    `price * units + ${multiplier} * (fee - discount)`,
  ];
  const broken = application(faults[(multiplier - 1) % faults.length]);
  const team = agents(dir, worker, broken, multiplier, application);
  return runWorkflow(dir, {
      detect() {
        save(app, broken);
        const report = check(dir, multiplier);
        save(join(dir, 'before.json'), JSON.stringify(report));
        if (report.passed) throw new Error('Failure not reproduced');
        return 'reproduced';
      },
      detective: team.detective,
      surgeon: team.surgeon,
      guardian: team.guardian,
      verify() {
        const { expression, extra } = team.reviewed();
        save(app, application(expression));
        const report = check(dir, multiplier, extra);
        save(join(dir, 'after.json'), JSON.stringify(report));
        if (!report.passed) throw new Error('Independent verification failed');
        return 'verified';
      },
  });
}
