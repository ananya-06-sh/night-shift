# REHEARSAL 2.0

Node 24.2+ and the existing authenticated Tirion CLI on PATH are required. Use `npm.cmd ci` on Windows, then `npm.cmd run build` and `npm.cmd test`. Tests use disposable fixtures and scripted model replies.

- `npm.cmd start` runs one live repair under `runs/cycle-v2-*`.
- Before `npm.cmd run overnight`, check provider allowance and cost for 36 rounds (108 normal worker invocations; up to 216 with one restart per round). Keep the machine awake and the process running. Each round starts ten minutes apart over six hours, not six hours of continuous inference.
- If stopped, confirm no other supervisor is active, then use `npm.cmd run overnight -- resume night-v2-XXXXXX` with the printed directory name. The original deadline remains in effect. The `submission/` artifacts document v1, not this workflow.

Omega core 1.5.0 runs five sequential tool stages with a file journal and synchronous checkpoints. Detect reproduces one of six shop arithmetic faults. Detective diagnoses a failing case. Surgeon receives that diagnosis and proposes an arithmetic expression. Guardian independently sees the original evidence and proposal, not the diagnosis, and returns a verdict, regression risk and new boundary case. Each role starts a separate headless Tirion process in Ask mode with manual access and fail-on-ask. Only validated JSON is handed off. The runner applies approved expressions only to the disposable sample. A separate Node process must pass all five original cases and Guardian's extra case against a deterministic oracle.

Each worker has a 65-second CLI timeout and a 75-second process limit. A child has four minutes and at most one restart per scheduled round. A veto or failed check stops the round. Completed role responses are cached; interruption before persistence may repeat a model request. Keep journals and model responses private. Check `result.json` per scheduled round and `summary.json` at the end.
