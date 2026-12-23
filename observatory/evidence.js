export const pad = n => String(n).padStart(2, '0');
export const clock = time => new Date(time).toISOString().slice(11, 23);
export const seconds = ms => (ms / 1000).toFixed(3) + 's';
export function duration(ms) {
  const s = Math.round(ms / 1000);
  return s >= 3600 ? `${Math.floor(s / 3600)}h ${pad(Math.floor(s / 60) % 60)}m` : `${Math.floor(s / 60)}m ${pad(s % 60)}s`;
}

// Keep the five comparable checks separate from Guardian's new, post-only case.
export function inspect({ version = 1, metrics: m, cases, caseColumns, rounds }) {
  function requireMatch(ok) {
    if (!ok) throw new Error('Inconsistent archive');
  }
  requireMatch(caseColumns.join() === 'price,units,fee,discount' && cases.length === 5 &&
    cases.every(row => row.length === 4 && row.every(Number.isSafeInteger)));
  const start = Date.parse(m.startedUtc), end = Date.parse(m.scheduledEndUtc);
  requireMatch(rounds.length === 36 && end - start === 21600000 && Date.parse(m.finishedUtc) - start === m.elapsedMs);
  requireMatch(version === 1 || version === 2);
  const ids = new Set();
  const rows = rounds.map((r, i) => {
    const from = Date.parse(r.startedUtc), to = Date.parse(r.endedUtc);
    requireMatch(r.round === i + 1 && from >= start + i * 600000 && to > from && to <= start + (i + 1) * 600000);
    requireMatch(/^workflow_run_[0-9a-f-]{36}$/.test(r.omegaExecutionId) && !ids.has(r.omegaExecutionId));
    ids.add(r.omegaExecutionId);
    requireMatch(Number.isSafeInteger(r.tries) && r.tries > 0 && [r.before, r.expected, r.after].every(a => a.length === cases.length && a.every(Number.isSafeInteger)));
    cases.forEach(([p, u, f, d], j) => requireMatch(r.expected[j] === p * u + r.round * f - d));
    const count = values => values.filter((value, j) => value === r.expected[j]).length;
    const beforeCount = count(r.before), afterCount = count(r.after);
    requireMatch(r.verified === (afterCount === cases.length && r.omegaStatus === 'succeeded') && r.verified);
    if (version === 2) {
      const citation = r.detective?.failingCase;
      requireMatch(Number.isInteger(citation) && citation >= 0 && citation < 5 && r.before[citation] !== r.expected[citation]);
      const expression = r.surgeon?.expression;
      requireMatch(typeof expression === 'string' && expression.length <= 100 &&
        (expression.replaceAll(' ','') === `price*units+${r.round}*fee-discount` || (i === 0 && expression.replaceAll(' ','') === 'price*units+fee-discount')));
      const g = r.guardian;
      requireMatch(g?.verdict === 'approve' && Array.isArray(g.additionalTest) && g.additionalTest.length === 4 &&
        g.additionalTest.every(n=>Number.isInteger(n) && n>=0 && n<=1000) && !cases.some(c=>c.join() === g.additionalTest.join()));
      const [p,u,f,d] = g.additionalTest;
      requireMatch(g.actual === g.expected && g.expected === p*u+r.round*f-d);
      const names = ['detect','detective','surgeon','guardian','verify'];
      let last = from;
      requireMatch(Array.isArray(r.stages) && r.stages.length === names.length);
      r.stages.forEach((s,j) => {
        const began = Date.parse(s.startedUtc), ended = Date.parse(s.endedUtc);
        requireMatch(s.name === names[j] && last <= began && began <= ended && ended <= to);
        last = ended;
      });
    } else requireMatch(!r.guardian && !r.surgeon && !r.detective && !r.stages);
    return { ...r, from, to, ms: to - from, beforeCount, afterCount };
  });
  const sum = key => rows.reduce((total, r) => total + r[key], 0);
  const total = rows.length * cases.length;
  requireMatch(m.passed === rows.length && m.failed === 0 && m.missed === 0 && m.firstAttemptPasses === rows.filter(r => r.tries === 1).length &&
    m.passedBefore === sum('beforeCount') && m.failedBefore === total - m.passedBefore && m.passedAfter === sum('afterCount') && m.failedAfter === 0 && m.roundTimeMs === sum('ms'));
  const verifiedChecks = total + (version === 2 ? rows.length : 0);
  if (version === 2) requireMatch(m.guardianPassed === rows.length && m.verifiedChecks === verifiedChecks);
  return { m, cases, rows, start, end, total, version, verifiedChecks };
}

// Compare every recorded case, not just the selected example. A matching pattern
// explains behavior; it does not establish the original implementation.
export function explainRound(r, cases) {
  const k = r.round;
  const patterns = [
    ['Inputs added together', 'The values fit adding all four inputs instead of multiplying price by units and subtracting the discount.', (p,u,f,d) => p + u + f + d],
    ['Discount added instead of subtracted', 'The values fit adding the discount to the bill instead of taking it off.', (p,u,f,d) => p * u + k * f + d],
    ['One unit missing', 'The values fit charging for one fewer unit than the order specifies.', (p,u,f,d) => p * (u - 1) + k * f - d],
    ['Order fee charged per unit', 'The values fit charging the order fee for every unit instead of once per order.', (p,u,f,d) => u * (p + k * f) - d],
    ['Order fee omitted', 'The values fit leaving the order fee out of the total.', (p,u,f,d) => p * u - d],
    ['Discount multiplied with fee', 'The values fit multiplying the discount by the fee multiplier instead of deducting it once.', (p,u,f,d) => p * u + k * (f - d)],
  ];
  const matches = patterns.filter(([, , calculate]) => cases.every((row, i) => calculate(...row) === r.before[i]));
  if (matches.length !== 1) return { label: 'Incorrect order total', reason: 'The recorded totals break the pricing rule. The archive does not isolate one cause.' };
  const [label, reason] = matches[0];
  return { label, reason };
}

export function brief({ m, rows, total, start, end, version, verifiedChecks }) {
  return [
    '# REHEARSAL — Morning Brief', '', `Archived v${version} · Controlled shop arithmetic repairs`,
    `${m.startedUtc} to ${m.scheduledEndUtc} (UTC)`, '',
    `${m.passed}/${rows.length} verified · ${m.firstAttemptPasses} first attempt · ${m.failed} failed · ${m.missed} missed`,
    `Checks: ${m.passedBefore}/${total} before → ${m.passedAfter}/${total} after. ${m.failedBefore} mismatches resolved.`,
    `Scheduled window: ${duration(end - start)}. Summed round time: ${seconds(m.roundTimeMs)}. Idle gaps are not inference.`, '',
    'Six fault patterns; the same five cases were visible during repair and used for verification by a separate Node process. Not a blind evaluation.',
    version === 2 ? `Detect → Detective → Surgeon → Guardian → Verify. ${m.guardianPassed} extra checks passed; ${verifiedChecks}/${verifiedChecks} total after repair.` : 'Detect → Repair → Verify. The v2 specialist workers and crash recovery were not exercised here.', '',
    '| Round | Start UTC | End UTC | Duration | Attempts | Before | After | Omega execution |',
    '|---|---|---|---|---|---|---|---|',
    ...rows.map(r => `| ${pad(r.round)} | ${r.startedUtc} | ${r.endedUtc} | ${seconds(r.ms)} | ${r.tries} | ${r.beforeCount}/5 | ${r.afterCount}/5 | ${r.omegaExecutionId} |`),
    ...(version === 2 ? ['', '## Recorded handovers (case numbers start at 1)', ...rows.map(r => `- ${pad(r.round)}: Detective cited ${r.detective.failingCase + 1}; Surgeon: \`${r.surgeon.expression}\`; Guardian approved [${r.guardian.additionalTest.join(', ')}] → ${r.guardian.actual} (expected ${r.guardian.expected}).`)] : []),
    '', `Source: submission/overnight${version === 2 ? '-v2' : ''}.json · Expected = price × units + round × fee − discount.`, '',
  ].join('\n');
}
