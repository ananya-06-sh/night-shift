import { newRun } from './workspace.ts';
import { basename } from 'node:path';
import { cycle } from './cycle.ts';

export const projectName: string = 'Night Shift';

if (import.meta.main) {
  const dir = newRun('cycle-v2-');
  console.log(basename(dir));
  try {
    await cycle(dir);
    console.log('Cycle verified');
  } catch {
    console.error('Cycle failed. Check TIRION_EXECUTABLE and local run artifacts.');
    process.exitCode = 1;
  }
}
