import { AgentWorkflowRunner, type AgentWorkflow, type AgentWorkflowCheckpoint } from '@future-agi/omega-core/workflow';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { FileOmegaDurableTaskJournalStore } from '@future-agi/omega-core';
import { basename, join } from 'node:path';

export function save(path: string, data: string) {
  writeFileSync(`${path}.tmp`, data, { flush: true });
  renameSync(`${path}.tmp`, path);
}

const stages = ['detect', 'detective', 'surgeon', 'guardian', 'verify'] as const;
type Actions = Record<typeof stages[number], () => string | Promise<string>>;
const graph: AgentWorkflow = {
  id: 'rehearsal-v2', name: 'REHEARSAL 2.0', entryNodeIds: ['detect'], outputNodeId: 'verify',
  nodes: stages.map(id => ({ id, kind: 'tool', config: { tool: id } })),
  edges: stages.slice(1).map((target, i) => ({ id: `to-${target}`, source: stages[i], target })),
};

export async function runWorkflow(dir: string, actions: Actions) {
  const file = join(dir, 'checkpoint.json');
  const previous: AgentWorkflowCheckpoint | undefined = existsSync(file)
    ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
  if (previous?.completedNodeIds.includes('repair')) throw new Error('Legacy checkpoint');
  if (previous?.phase === 'finished') return;
  const runner = new AgentWorkflowRunner({
    durability: 'sync',
    journal: { runId: basename(dir), store: new FileOmegaDurableTaskJournalStore(join(dir, 'journal.json')) },
    onCheckpoint(checkpoint) {
      if (checkpoint.phase === 'after_superstep' || checkpoint.phase === 'finished') {
        save(file, JSON.stringify(checkpoint));
      }
    },
  });
  for (const name of stages) {
    runner.runtime.tools.register({ name, description: name, inputSchema: { type: 'object' },
      annotations: { idempotent: true }, execute: actions[name] });
  }
  const input = { input: {} };
  const result = previous ? await runner.resume(graph, input, { checkpoint: previous })
    : await runner.run(graph, input);
  if (result.status !== 'succeeded') throw new Error(`Omega ${result.id}: ${result.status}`);
  save(join(dir, 'omega.json'), JSON.stringify({ id: result.id, status: result.status }));
  return result;
}
