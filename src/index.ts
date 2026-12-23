import { mkdtempSync } from 'node:fs';
import { cycle } from './cycle.ts';

export const projectName: string = 'Night Shift';

if (import.meta.main) {
  const dir = mkdtempSync('runs/cycle-v2-');
  console.log(dir);
  const result = await cycle(dir);
  console.log(result?.id, result?.status);
}
