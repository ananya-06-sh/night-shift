# REHEARSAL | Overnight evidence

From **2026-12-22 18:26:14.387 UTC** to **2026-12-23 00:26:14.388 UTC**, the supervisor scheduled one disposable shop repair every ten minutes. All 36 rounds passed on the first attempt. None failed or were missed. The sum of the round durations was 24 min 50.983 s; the six-hour window includes time between rounds, not continuous inference.

Omega ran three tool stages: detect, repair, verify. Headless Tirion proposed a replacement arithmetic expression. A separate Node process tested the patched sample against the same five cases provided to the worker. These were controlled faults (six patterns with varying fee multipliers), not 36 unrelated real-world defects or a blind evaluation. The number of passing checks rose from **60/180 before repair to 180/180 after repair**. Crash recovery was tested separately, not exercised by this run.

## Reading `overnight.json`

- `metrics` gives UTC timestamps, elapsed and summed round durations in milliseconds, round outcomes and test counts.
- `cases` lists the five inputs in `caseColumns` order. In each round, `expected`, `before` and `after` use the same case order. Equal values indicate a passing check. The expected total is `price * units + round * fee - discount`.
- Each round includes its original UTC start and end, attempt count, verification outcome, Omega execution ID and status.

The export contains only these selected fields. The audit checked the schedule, receipts, completed checkpoints, journal transitions, distinct execution IDs, saved patch consistency and independently recomputed test values. It did not replay the run. Raw runtime records are omitted.
