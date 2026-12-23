import { runWorkflow } from '../src/workflow.ts';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';

const dir = process.argv[2];
await runWorkflow(dir, {
  detect() {
    writeFileSync(join(dir, 'detected'), 'once', { flag: 'wx' });
    return 'red';
  },
  repair() {
    process.kill(process.pid, 'SIGKILL');
    throw new Error('unexpected survival');
  },
  verify: () => 'unreachable',
});
