# REHEARSAL

Node 24.2+ and the existing authenticated Tirion CLI on PATH are required. Use `npm.cmd ci` on Windows, then `npm.cmd run build` and `npm.cmd test`. The tests use disposable fixtures and do not require model calls.

- `npm.cmd start` runs one live repair under `runs/cycle-*`.
- `npm.cmd run overnight` starts 36 scheduled rounds over six hours. Keep the machine awake and the process running. The first line identifies the `night-*` directory and UTC start/end times.
- If the supervisor stops, confirm no other copy is running, then use `npm.cmd run overnight -- resume night-XXXXXX` with the original directory name. Never run two supervisors against the same directory. The original deadline remains in effect; missed rounds are not counted as successful.

Omega core 1.5.0 executes detect → repair → verify. Each round has a file journal, an atomically replaced `checkpoint.json`, and independent before/after checks. A failed child gets at most one restart unless verification already produced a report. Check `result.json` per round and `summary.json` at the end. A crash before the proposal is saved may repeat a model request. The sample patch is replayable; no arbitrary model program is accepted.

Tirion receives the broken shop calculation and failing cases over stdin in Ask mode with manual access and fail-on-ask. It proposes an arithmetic expression, not filesystem changes. The runner applies it only to a disposable sample and checks five cases in a separate Node process. The soak varies six fault patterns and fee multipliers. It measures scheduled reliability, not six hours of continuous inference. Avoid sharing raw journals or session files.
