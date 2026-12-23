import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

// Anchor both src/ and dist/src/ to this installation, not the caller's cwd.
export const workspaceRoot = resolve(import.meta.dirname, import.meta.filename.endsWith('.ts') ? '..' : '../..');
const root = join(workspaceRoot, 'runs');

function directory(path: string) {
  const info = lstatSync(path, { throwIfNoEntry: false });
  if (!info?.isDirectory() || info.isSymbolicLink()) throw new Error('Unsafe run directory');
}

export function newRun(prefix: 'night-v2-' | 'cycle-v2-') {
  if (prefix !== 'night-v2-' && prefix !== 'cycle-v2-') throw new Error('Invalid run prefix');
  directory(root);
  return mkdtempSync(join(root, prefix));
}

export function runDir(input: string) {
  if (!input || input.split(/[\\/]/).includes('..')) throw new Error('Invalid run path');
  const local = relative(root, resolve(input));
  if (!local || isAbsolute(local)) throw new Error('Invalid run path');
  directory(root);
  let dir = root;
  for (const part of local.split(sep)) {
    if ((part !== 'journal.json.lock' && !/^[a-zA-Z0-9_-]+$/.test(part)) || /^(?:con|prn|aux|nul|com\d|lpt\d)$/i.test(part)) {
      throw new Error('Invalid run path');
    }
    dir = join(dir, part);
    directory(dir);
  }
  return dir;
}

export function resumeDir(name: string) {
  if (!/^night-v2-[a-zA-Z0-9]{6}$/.test(name)) throw new Error('Invalid run name');
  return runDir(join(root, name));
}

export function roundDir(parent: string, round: number, expired: boolean) {
  if (!Number.isInteger(round) || round < 1 || round > 36) throw new Error('Invalid round');
  const path = join(runDir(parent), `round-${round}`);
  if (!lstatSync(path, { throwIfNoEntry: false })) {
    if (expired) return undefined;
    mkdirSync(path, { mode: 0o700 });
  }
  return runDir(path);
}

export function artifact(input: string) {
  const name = basename(input);
  if (!/^(?:(?:[a-z]+|v2)\.json|shop\.mjs)$/.test(name) || input.split(/[\\/]/).includes('..')) {
    throw new Error('Invalid artifact path');
  }
  const path = join(runDir(dirname(input)), name);
  const info = lstatSync(path, { throwIfNoEntry: false });
  if (info && (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1)) {
    throw new Error('Unsafe run artifact');
  }
  return path;
}

export function journalPath(dir: string) {
  const path = artifact(join(runDir(dir), 'journal.json'));
  const lock = `${path}.lock`;
  if (lstatSync(lock, { throwIfNoEntry: false })) {
    directory(lock);
    artifact(join(lock, 'owner.json'));
  }
  return path;
}

export function hasFile(input: string) {
  return !!lstatSync(artifact(input), { throwIfNoEntry: false });
}

export function read(input: string) {
  return readFileSync(artifact(input), 'utf8');
}

export function save(input: string, data: string) {
  const path = artifact(input);
  // Never truncate a pre-existing temp file, even after a crashed writer.
  const temp = `${path}.${randomUUID()}.tmp`;
  writeFileSync(temp, data, { flag: 'wx', mode: 0o600, flush: true });
  renameSync(temp, path);
}
