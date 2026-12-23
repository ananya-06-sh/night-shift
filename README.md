# REHEARSAL 2.0

### Software has a nightlife.
*You clock out. We clock in.*

Built for the Night Shift Hackathon by WeMakeDevs, Sonar and Future AGI.

## What is REHEARSAL?

REHEARSAL is an autonomous software resilience testing system that transforms unattended hours into controlled failure, repair and verification experiments.

Instead of waiting for software to break unexpectedly, REHEARSAL introduces controlled defects into disposable applications, coordinates specialist AI agents to repair them, independently verifies the corrections and delivers a Morning Brief.

## Meet the night crew

| Agent | Responsibility |
|---|---|
| Detective | Diagnoses the failure and cites an actual failing test case. |
| Surgeon | Uses the diagnosis and execution evidence to propose a constrained arithmetic repair. |
| Guardian | Independently reviews the proposal, identifies regression risks and contributes an additional boundary test. |

Each specialist runs in a separate headless Tirion process. Only validated structured JSON is passed between stages.

## Architecture

```text
Scheduled rehearsal
        |
        v
Reproduce controlled failure
        |
        v
Detective: diagnose
        |
        v
Surgeon: propose repair
        |
        v
Guardian: review and challenge
        |
        v
Independent Node.js verification
        |
        v
Execution evidence + Morning Brief
```

Omega Core 1.5.0 coordinates five durable workflow stages using persistent journals and synchronous checkpoints.

Guardian receives the original evidence and proposed correction, but not Detective's diagnosis, enabling an independent review.

Approved repairs are applied only to disposable sample applications. A separate Node.js process checks the original five cases and Guardian's additional case against a deterministic arithmetic oracle.

## Endurance experiment results

Two six-hour scheduled autonomous experiments were completed during the hackathon.

| Metric | V1 | V2 |
|---|---:|---:|
| Scheduled duration | 6 hours | 6 hours |
| Verified repairs | 36/36 | 36/36 |
| Failed rounds | 0 | 0 |
| Missed rounds | 0 | 0 |
| Corrected assertions | 120 | 120 |
| Post-repair checks passed | 180/180 | 216/216 |
| Additional Guardian tests | — | 36 |

**Combined results:**

- 72 verified repair rehearsals.
- 12 hours of scheduled autonomous operation.
- 240 failing assertions corrected.
- 396 successful post-repair verification checks.

The V2 experiment completed all 36 rounds on the first attempt, with 36 distinct successful Omega execution IDs.

V2 ran on December 23, 2026, from 05:57:29 UTC to 11:57:29 UTC. Aggregate active round time was approximately 1 hour, 3 minutes and 39 seconds. Scheduled gaps are not model inference time.

### Execution evidence

- [V1 sanitized execution archive](submission/overnight.json)
- [V2 sanitized execution archive](submission/overnight-v2.json)

## The Observatory

REHEARSAL includes a custom interactive web interface featuring:

- Interactive overnight execution clock.
- Guided explanation of the repair workflow.
- Selectable execution timeline.
- Repair Studio with before-and-after comparisons.
- Recorded agent handovers.
- Trust Center and evidence inspection.
- Printable Morning Brief and report downloads.
- Guided sample rehearsal configuration, execution and review.

The completed V2 experiment is the default archive. V1 remains available as a separate historical experiment.

## Getting started

### Requirements

- Node.js 24.2 or newer.
- npm.
- Authenticated native Tirion installation for live AI execution.
- Sufficient provider allowance for live rehearsals.

### Installation

```bash
git clone https://github.com/ananya-06-sh/night-shift.git
cd night-shift
npm ci
npm run build
```

### Browse the completed experiments

```bash
node observatory/serve.mjs
```

Open http://127.0.0.1:4173/

Archived evidence can be browsed offline without AI credentials, external CDNs or additional inference.

### Configure live AI execution

Set `TIRION_EXECUTABLE` to the absolute path of your authenticated native Tirion executable in a trusted installation outside the checkout.

Windows PowerShell:

```powershell
$env:TIRION_EXECUTABLE = "C:\path\to\tirion.exe"
```

Linux or macOS:

```bash
export TIRION_EXECUTABLE="/absolute/path/to/tirion"
```

Use the real executable, not a symlink or shell wrapper. The runner does not search PATH.

### Run one rehearsal

```bash
npm start
```

Alternatively, launch the Observatory after configuring the executable and select **Start a sample rehearsal**.

Choose a controlled fault, review the usage information and explicitly confirm execution.

Live samples use up to three AI worker invocations without automatic provider retries through the browser interface.

### Run a six-hour endurance experiment

```bash
npm run overnight
```

The supervisor schedules 36 rounds at ten-minute intervals.

Check provider allowance and potential cost before starting. A normal completed run requires up to 108 specialist invocations, with additional invocations possible during scheduled recovery attempts.

Keep the computer awake, connected and running.

## Pull-the-plug recovery

Omega persists workflow progress and validated worker handovers. Completed role responses are cached so interrupted workflows can resume without unnecessarily repeating completed AI calls.

After an interruption, ensure no other supervisor is writing to the same run directory, then resume using its printed directory name:

```bash
npm run overnight -- resume night-v2-XXXXXX
```

The original scheduled deadline remains in effect.

Crash recovery was tested separately from the completed endurance experiments. An interruption before a worker response is persisted may require repeating that invocation.

## Security and quality

SonarQube Cloud was used throughout development to identify and remediate security, reliability, accessibility and maintainability findings.

Final recorded analysis:

- Quality gate: Passed.
- Security rating: A.
- Reliability rating: A.
- Maintainability rating: A.
- Open issues: 0.
- Security hotspots: 0.
- Code duplication: 0.0%.

Security controls include validated workspace paths, restricted executable resolution, sanitized diagnostics, safe DOM rendering, explicit AI execution confirmation and a localhost-only web server.

Raw prompts, credentials, private journals and runtime records are not exposed through the Observatory.

## Automated tests

```bash
npm run build
npm test
```

Focused frontend, sample API and diagnostic tests:

```bash
node --test tests/observatory.test.mjs tests/sample.test.mjs tests/workerFailure.test.ts
```

The final build passed and all nine focused tests passed.

Some full-suite security tests encountered Windows EPERM errors while creating junction and hard-link fixtures. These failures remain documented; the security checks were not disabled.

## Known limitations

REHEARSAL currently evaluates six controlled arithmetic fault patterns in disposable shop applications. Arbitrary applications, repository imports and production modifications are not supported.

The original five verification cases are visible during repair, so this is not a blind evaluation. Guardian contributes an additional case in V2.

One genuine browser-initiated rehearsal reproduced the intended failure but stopped when the Detective worker invocation failed. The precise upstream cause was not established. The interface correctly reported an unverified outcome. A successful browser-to-engine workflow was separately tested with scripted workers.

Code coverage was not reported by SonarQube.

The endurance results demonstrate controlled autonomous repair and verification, not universal software reliability.

## Technology stack

- Tirion — AI-assisted development and specialist worker execution.
- Omega Core 1.5.0 — durable workflow orchestration.
- SonarQube Cloud — static analysis and quality gates.
- Node.js and TypeScript — execution engine.
- HTML, CSS, JavaScript and SVG — Observatory interface.

## AI tools disclosure

Tirion was used for project implementation, autonomous specialist execution, testing and remediation.

OpenAI ChatGPT was additionally used for project planning, architecture guidance, frontend design direction, troubleshooting, security remediation, documentation and submission preparation.

## Night Shift Hackathon

REHEARSAL explores how autonomous AI engineering teams can use unattended hours productively while maintaining controlled execution boundaries, independent verification and transparent reporting.

**Software has a nightlife. You clock out. We clock in.**