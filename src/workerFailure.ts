import { constants } from 'node:os';
import { join } from 'node:path';
import { save } from './workspace.ts';

type ProcessResult = {
  status: number | null;
  signal: NodeJS.Signals | null;
  error?: NodeJS.ErrnoException;
  stderr?: string | null;
};

// Only fixed categories leave this function. Never serialize the process object,
// stderr, prompts, or error messages (including paths and spawn arguments).
function classify({ error, status, signal, stderr }: ProcessResult) {
  switch (error?.code) {
    case 'ETIMEDOUT': return 'timeout';
    case 'ENOBUFS': return 'output_limit';
    case 'ENOENT': case 'ENOEXEC': return 'executable';
    case 'EPERM': case 'EACCES': return 'access_denied';
  }
  if (error) return 'process_error';
  if (signal) return 'signal';
  if (status === 0) return 'invalid_output';
  if (status === 2) return 'cli_usage';
  if (status === 3) return 'missing_resource';
  if (status === 75) return 'connection_lost';
  const text = stderr ?? '';
  if (/\b(?:HTTP(?:\/\d(?:\.\d)?)?\s+429|rate limit(?:ed| exceeded)?|quota exceeded|too many requests)\b/i.test(text)) return 'provider_limit';
  if (/\b(?:HTTP(?:\/\d(?:\.\d)?)?\s+401|unauthorized|authentication failed|invalid api key|not signed in|missing credentials)\b/i.test(text)) return 'authentication';
  if (/\b(?:permission denied|access (?:is )?denied|operation not permitted|permission_fail)\b/i.test(text)) return 'access_denied';
  if (/\b(?:timed out|timeout exceeded|deadline exceeded)\b/i.test(text)) return 'timeout';
  if (status === 130 || status === 143) return 'interrupted';
  return 'worker_error';
}

export function recordFailure(dir: string, started: number, result?: ProcessResult, ended = performance.now()) {
  const signal = result?.signal;
  const diagnostic = {
    exitCode: result?.status ?? null,
    signal: signal && Object.hasOwn(constants.signals, signal) ? signal : null,
    elapsedMs: Math.round(ended - started),
    classification: result ? classify(result) : 'executable',
  };
  try { save(join(dir, 'workerfailure.json'), JSON.stringify(diagnostic)); }
  catch { /* A diagnostic write must not replace the original failure. */ }
}
