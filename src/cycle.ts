import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runWorkflow, save } from './workflow.ts';

export function tirion(prompt: string, dir: string): string {
  const worker = spawnSync('tirion', ['--mode', 'ask', '--access', 'manual',
    '--prompt-permission-mode', 'fail-on-ask', '--timeout', '150', '--prompt', '-'], {
    cwd: dir, input: prompt, encoding: 'utf8', timeout: 180000, maxBuffer: 65536, windowsHide: true,
  });
  if (worker.error || worker.status !== 0) {
    throw new Error(`Tirion failed (${worker.error?.name ?? worker.status})`);
  }
  return worker.stdout.trim();
}

// Only arithmetic in the sample's return statement is editable. Never execute free-form model output.
function application(expression: string) {
  if (expression.length > 100 || !/^(?:price|units|fee|discount|[0-9 +*()-])+$/.test(expression)
      || /\*\*|--|\+\+/.test(expression)) throw new Error('Invalid repair expression');
  return `export function total(price, units, fee, discount) { return ${expression}; }\n`;
}

function check(dir: string, multiplier: number) {
  const cases = [[7, 3, 2, 1], [0, 0, 0, 0], [23, 0, 4, 2], [1, 99, 9, 5], [99, 4, 0, 0]];
  const child = spawnSync(process.execPath, ['--input-type=module', '-e',
    `import {total} from './shop.mjs'; console.log(JSON.stringify(${JSON.stringify(cases)}.map(row => total(...row))))`],
    { cwd: dir, encoding: 'utf8', timeout: 5000, env: { SystemRoot: process.env.SystemRoot } });
  if (child.status !== 0 || child.error) throw new Error('Sample failed to execute');
  const actual: number[] = JSON.parse(child.stdout);
  const expected = cases.map(([price, units, fee, discount]) => price * units + multiplier * fee - discount);
  return { cases, actual, expected, passed: expected.every((value, i) => actual[i] === value) };
}

export async function cycle(dir: string, multiplier = 1, worker = tirion) {
  const app = join(dir, 'shop.mjs');
  const patch = join(dir, 'repair.txt');
  const faults = [
    'price + units + fee + discount',
    `price * units + ${multiplier} * fee + discount`,
    `price * (units - 1) + ${multiplier} * fee - discount`,
    `units * (price + ${multiplier} * fee) - discount`,
    'price * units - discount',
    `price * units + ${multiplier} * (fee - discount)`,
  ];
  const broken = application(faults[(multiplier - 1) % faults.length]);
  let failure: unknown;
  try {
    return await runWorkflow(dir, {
      detect() {
        save(app, broken);
        const report = check(dir, multiplier);
        save(join(dir, 'before.json'), JSON.stringify(report));
        if (report.passed) throw new Error('Failure not reproduced');
        return 'reproduced';
      },
      repair() {
        try {
          if (!existsSync(patch)) {
            const expression = worker(`Repair this JavaScript shop function: ${broken}` +
              `Charge price per unit, add ${multiplier} times the fee per order, subtract the discount once. ` +
              `Failure evidence: ${readFileSync(join(dir, 'before.json'), 'utf8')}. ` +
              'Respond ONLY with the corrected return expression, no semicolon, markdown or explanation. ' +
              'Use only the four parameter names, integers, spaces, parentheses and + - *. Do not use tools.', dir);
            application(expression);
            save(patch, expression);
          }
          save(app, application(readFileSync(patch, 'utf8')));
          return 'patched';
        } catch (error) {
          failure = error;
          throw error;
        }
      },
      verify() {
        const report = check(dir, multiplier);
        save(join(dir, 'after.json'), JSON.stringify(report));
        if (!report.passed) throw new Error('Independent verification failed');
        return 'verified';
      },
    });
  } catch (error) {
    throw failure ?? error;
  }
}
