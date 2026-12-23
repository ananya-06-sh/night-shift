import { cycle } from '../src/cycle.ts';

await cycle(process.argv[2], 1, prompt => {
  if (prompt.startsWith('You are DETECTIVE')) return JSON.stringify({ rootCause: 'Wrong arithmetic', failingCase: 0 });
  if (prompt.startsWith('You are SURGEON')) return JSON.stringify({ expression: 'price * units + fee - discount' });
  process.kill(process.pid, 'SIGKILL');
  throw new Error('unexpected survival');
});
