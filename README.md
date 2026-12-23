# REHEARSAL 2.0

## Local observatory

Run `node observatory/serve.mjs` from this checkout, then open `http://127.0.0.1:4173/`. The archive works offline with Node 24.2+; no CDN, worker or credentials are required to browse. Stop the server with Ctrl+C in its own terminal after any live sample finishes.

For a live sample, install the locked dependencies and set `TIRION_EXECUTABLE` as described below **before** launching the server. Start a sample rehearsal → choose a controlled checkout fault → review usage → confirm one AI run. Only a confirmed sample contacts the provider. Each submission runs once with up to three workers; check Previous results before resubmitting after a connection failure. The local viewer retains the latest 25 sanitized outcomes in memory until restart. Private files stay in `runs/` and are not exposed as routes. Use a trusted local machine; other local processes can access loopback. Arbitrary applications, uploads and custom commands are not supported.

Select a timeline mark or use the arrow keys on the timeline to change rounds. Select a case to inspect its arithmetic. Use Play, the stage controls, or the scrubber to replay recorded results. See how it works walks through archived round 02. Morning Brief opens a report you can print, save as PDF through your browser, or download as Markdown. The archive is v1; the v2 agent descriptions are architecture notes, not recorded handovers. Run `node --test tests/observatory.test.mjs tests/sample.test.mjs` for offline archive, report and sample API checks.

## Live workflow

Node 24.2+ is required. For live runs, set `TIRION_EXECUTABLE` to the absolute path of the authenticated native `tirion.exe` (Windows) or `tirion` binary in a trusted installation outside this checkout. Use the real path, not a symlink or shell wrapper. PATH is not searched. Keep `runs/` private and do not allow concurrent writers to a run. Use `npm.cmd ci` on Windows, then `npm.cmd run build` and `npm.cmd test`. Tests use disposable fixtures and scripted model replies.

- `npm.cmd start` runs one live repair under `runs/cycle-v2-*`.
- Before `npm.cmd run overnight`, check provider allowance and cost for 36 rounds (108 normal worker invocations; up to 216 with one restart per round). Keep the machine awake and the process running. Each round starts ten minutes apart over six hours, not six hours of continuous inference.
- If stopped, confirm no other supervisor is active, then use `npm.cmd run overnight -- resume night-v2-XXXXXX` with the printed directory name. The original deadline remains in effect. The `submission/` artifacts document v1, not this workflow.

Omega core 1.5.0 runs five sequential tool stages with a file journal and synchronous checkpoints. Detect reproduces one of six shop arithmetic faults. Detective diagnoses a failing case. Surgeon receives that diagnosis and proposes an arithmetic expression. Guardian independently sees the original evidence and proposal, not the diagnosis, and returns a verdict, regression risk and new boundary case. Each role starts a separate headless Tirion process in Ask mode with manual access and fail-on-ask. Only validated JSON is handed off. The runner applies approved expressions only to the disposable sample. A separate Node process must pass all five original cases and Guardian's extra case against a deterministic oracle.

Each worker has a 65-second CLI timeout and a 75-second process limit. A child has four minutes and at most one restart per scheduled round. A veto or failed check stops the round. Completed role responses are cached; interruption before persistence may repeat a model request. Keep journals and model responses private. Check `result.json` per scheduled round and `summary.json` at the end.
