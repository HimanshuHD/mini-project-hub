# Build and Run · Execution and isolation

[App architecture](ARCHITECTURE.md) · [Code architecture](CODE_ARCHITECTURE.md) · [User guide](README.md)

## Current execution limits

The runner accepts trusted frontend ZIPs up to 50 MiB compressed, 150 MiB expanded and 5,000 entries. Hidden files, dependencies and common generated outputs are filtered. Input filtering does not guarantee that a project is safe or free of secrets.

The startup probe waits for load and a short rendering interval. It checks initial content, errors, failed resources and unhandled rejections. The probe times out after 12 seconds. The visible preview has a separate 20-second load timeout. Background jobs and later behavior require additional testing. These limits belong to the browser path and are unsuitable defaults for package installation.

The console displays stage events and selected preview output. The sandbox allows scripts. It is neither a host shell nor a guarantee of network isolation. Project code can make requests. Only open trusted inputs.

## Proposed execution plan

The [Hub-wide decision](https://github.com/HimanshuHD/mini-project-hub/blob/main/ARCHITECTURE.md) limits permanent builds to the Hub and Required runner. A catalog launch supplies the reviewed source revision to the same execution planner as a user upload. The metadata launch mode is independent of engine capability. Prepare a new disposable workspace on explicit Run; download and install only according to the reviewed plan. Keep optional saved source and exported artifacts outside the temporary workspace. A stopped session cannot leave an active preview or approval. No consumer packages, scripts or builds execute in the main Pages deployment.


Keep the detected publishing runtime separate from the execution engine. A Vite project may preview through the browser compiler while still needing a clean npm build for publication.

| Signal | Plan | If the plan cannot run |
| --- | --- | --- |
| HTML and local browser files | Use the lightweight path with no installation | Identify missing assets or invalid entry |
| Imports fit the bundled compiler | Compile supported modules in memory | Report unsupported transforms or dependencies |
| Package scripts, external dependencies or custom plugins needed | Offer a compatible npm engine after capability checks | Keep local instructions available |
| Native addon, LAN service or host-specific binary | Require approved local execution | Explain the host requirement and stop |
| Ambiguous workspace, conflicting lockfiles or unknown package manager | Ask for a project root or corrected source | Do not guess an install command |
| Unsupported isolation, denied permission or insufficient resources | Block the affected capability | Keep source export available and avoid automatic escalation |

### Implemented common runtime foundation (#30)

`createRunInput(files, options)` snapshots a filtered byte map and computes a SHA-256 revision over sorted path/content digests, independent of ZIP order and timestamps. Input contains origin (upload or catalog), catalog ID when relevant, requested operation (preview or admission), analysis and required checks. It identifies the selected input; it does not itself authenticate a catalog archive or grant approval. The trusted adapter must treat snapshot bytes as read-only.

| Interface | Implemented behavior |
| --- | --- |
| `createExecutionRun(input, adapter, onEvent)` | Unique run ID, effective engine/intent/revision plan and required check states |
| `adapter.prepare(ctx)` / `adapter.start(ctx, prepared)` | Prepare and execute the reviewed operation; return a disposable preview of kind html or another future provider handle |
| `ctx.emit(event)` | Adapter events carry run ID and increasing sequence; wrong-run, duplicate, stale and post-terminal messages rejected |
| `start()` | Exactly one terminal result: passed, staged (npm test deferred), failed or cancelled; checks and diagnostic accompany it |
| `stop()` / `dispose()` | Abort signal, stop adapter, release preview and dispose once; late preview released before teardown |
| `buildAndTest(...)` | Compatibility facade copies the inert HTML and disposes the transient engine; UI keeps its own sandbox and admission gate |

At the #30 baseline the browser engine was the only production adapter. It uses the existing lazy compiler and abortable sandbox startup probe; a declared npm test remains deferred. Cancellation is cooperative: an in-progress WebAssembly compile cannot be forcibly interrupted and stop waits for the adapter to settle. No Stop control, provider selection, catalog launch UI, registry access, persistent approval token or process isolation is added in this slice. A future adapter must cooperate with AbortSignal and implement its own resource cleanup, timeouts, output/permissions policy and bounded shutdown. Existing HTML preview ownership remains with the UI; the thin facade does not expose a long-lived runtime session to it yet.

### Implemented run lifecycle

This diagram describes the coordinator in `runtimeContract.js`, not a future process/permission planner. A run produces one terminal result. Disposing a successful result releases the handle without publishing a second terminal event.

```mermaid
flowchart TD
    A[Create input snapshot] --> B[SHA-256 source revision and analyzer]
    B --> C[Create run ID and required checks]
    C --> D[Adapter prepare]
    D --> E[Adapter start]
    E --> F{Valid preview and required checks?}
    F -->|Yes| G{npm test deferred?}
    G -->|Yes| H[Terminal: staged]
    G -->|No| I[Terminal: passed]
    F -->|No| J[Stop, release preview, dispose]
    D -->|Error| J
    E -->|Error| J
    D -->|Stop or abort| K[Abort signal and wait for adapter]
    E -->|Stop or abort| K
    K --> J
    J --> L{Aborted?}
    L -->|Yes| M[Terminal: cancelled]
    L -->|No| N[Terminal: failed]
    H --> O[Facade copies HTML]
    I --> O
    O --> P[Stop and release handle, dispose once]
    P --> Q[Return existing HTML and staging flag]
```

### Ordered event flow and stale-event rejection

```mermaid
sequenceDiagram
    participant A as Engine adapter
    participant C as Runtime coordinator
    participant F as Build service facade
    participant U as UI
    A->>C: Progress with run ID and engine sequence
    C->>C: Validate active run, kind and sequence
    alt Accepted progress or valid check transition
        C->>C: Increment coordinator sequence
        C-->>F: Normalized event with timestamp
        F-->>U: Progress title and message
    else Wrong run, duplicate, stale or invalid event
        C-->>A: Reject event
    end
    A-->>C: Disposable handle or error
    C-->>F: One terminal result
    F->>C: Dispose after copying HTML, or after failure
    Note over A,C: Later progress/check messages are ignored
```

Required build and startup checks cannot be deferred. The only allowed deferred check is a declared npm test, which results in staging rather than admission. The coordinator accepts only increasing adapter sequence numbers, validates check transitions and emits a separate increasing public sequence per run. The current facade forwards progress, not a persistent runtime event subscription. Stop is cooperative and waits for an in-flight adapter to settle.

### Target run contract extensions

| Record | Minimum proposed fields |
| --- | --- |
| Input | Project root, normalized files, source revision and requested operation |
| Plan | Engine, capability evidence, package manager, commands, consent requirements and applicable checks |
| Event | Run ID, increasing sequence, timestamp, stage, severity, output stream and sanitized message |
| Check | Name, required flag, state, elapsed time, exit code when applicable and diagnostic |
| Result | Run ID, source revision, effective plan, check results, preview handle and artifact references |

A source revision represents the exact files selected for execution. For catalog entries it identifies the reviewed published archive, validated before mounting. Admission verification applies to the exact revision and required checks. A later launch creates a separate run; it does not confer checkout or publication authority. Changing a file, external package configuration, lockfile or execution plan invalidates the corresponding approval. UI-only metadata edits should not reinstall dependencies. The Hub must verify the actual source it accepts.

```mermaid
stateDiagram-v2
  [*] --> Inspect
  Inspect --> Blocked: unsupported
  Inspect --> Review: permissions needed
  Inspect --> Running: browser path
  Review --> Cancelled: denied
  Review --> Running: approved
  Running --> Failed: required step failed
  Running --> Cancelled: stop requested
  Running --> Preview: startup passed
  Preview --> Pending: local tests required
  Preview --> Eligible: all checks passed
  Pending --> Eligible: matching tests passed
  Pending --> Failed: test failed
  Eligible --> Inspect: source changed
  Blocked --> Inspect: corrected input
  Failed --> Inspect: retry
  Cancelled --> Inspect: restart
```

Eligibility permits a user-initiated handoff. It never grants write or publication permission. Pending local tests allow staging only. Rebuilds create a new run ID. Ignore late messages from superseded runs.

### Package and process policy

1. Determine project root, lockfile, package manager, scripts, expected output and compatibility. Start with one supported npm root. Defer workspaces and other package managers until tested.
2. Show the exact commands, working directory, requested access and whether install hooks can run. Require explicit approval before executing uploaded scripts. Never interpolate user fields into a shell.
3. Prefer a clean locked install for supported npm projects. Flag missing or inconsistent locks. Do not silently rewrite a lockfile. If an unlocked preview is allowed, distinguish it from a reproducible release.
4. Run required commands in the reviewed order. A project may need a build before tests. Treat nonzero exits, missing required scripts and timeouts as failures. Do not invent a passing npm test for an app with no test script.
5. Wait for server readiness and application startup separately. A listening port alone cannot demonstrate a working UI. Stream stdout and stderr with bounded retention. Preserve the first actionable error.
6. Stop processes, close ports and message channels, release preview URLs and remove temporary files on cancellation or replacement. Keep deliberate user saves separate from disposable workspaces.

## Implemented foundation: source analysis (#29)

`analyzeProject(files)` accepts the same filtered byte map from a reviewed source ZIP or an upload. It returns a sorted root inventory and selected outer root (or null), HTML entries and package entry declarations, dependency sections, script text, lockfiles, package-manager evidence, publishing runtime declaration/inference, observed capability signals, evidence paths and unresolved ambiguities. Input order does not alter the report. The launch policy remains `not-selected`.

| Candidate | Meaning |
| --- | --- |
| lightweight-browser | No additional runtime requirement detected; the existing compiler still has to pass |
| npm-or-host-review | Extra dependencies, transforms, Node APIs, nonstandard scripts or no HTML entry require review |
| host-review | Native or host-specific signals are present; review the actual requested operation |
| review | Multiple roots, workspace, malformed metadata or conflicting manager declarations need clarification |

The scanner inventories all selected files, including optional server code and tests. Literal import matching and a small native-dependency list are heuristic; dynamically computed imports, aliases, custom configuration, registry/transitive/native dependencies and script behavior cannot be proven by this report. A preview candidate is advisory, not an execution or admission authorization. A static publishing manifest can coexist with a Node server (Nearby). The existing Hub root chooser and runner HTML-entry requirement remain unchanged; a package-only project can be analyzed but cannot yet be launched. Existing build and startup checks still run unchanged, and declared tests remain pending local admission. #30 consumes this report in the operation-specific runtime contract; actual command review and provider selection remain future work.

## Browser runtime feasibility

WebContainers are a candidate for compatible Node workloads. Verify the following on the actual deployment before committing to a provider.

| Study | Evidence required |
| --- | --- |
| Hosting and isolation | Record response headers, secure context, crossOriginIsolated and SharedArrayBuffer availability for the top-level Hub, embedded runner and independent URL |
| Hosting alternatives | Compare current Pages deployment, a controlled isolated runner origin and local fallback. Test iframe permissions, assets and Hub handoff before changing hosts |
| Compatibility | Record browser version, operating system, device memory where available, extensions and third-party storage restrictions |
| Package access | Test a locked public dependency, offline start, network denial and registry failure. Defer private tokens until a credential design exists |
| Lifecycle | Verify one active runtime, sequential projects, interruption, cleanup and recovery after failure |
| Performance | Measure cold and warm startup, install and build time, peak memory, artifact size and log volume with fixed fixtures |
| Licensing and cost | Record the applicable terms, use case, redistribution limits, cost and review date before approval |
| Decision | Document supported cases, disqualifying failures, chosen fallback, owner and rollback route |

**Decision rule.** Proceed only when a supported hosting configuration can run a locked fixture, surface a failed test, recover after cancellation and preserve the existing Hub workflow under acceptable terms. Otherwise defer the browser npm engine. Keep the existing compiler available either way.

### Observed hosting baseline (#32, 30 Dec 2026)

Measured the current public Pages deployment after PR #53, using Linux headless Chromium 158.0.8127.0 with normal desktop viewport and Pixel 7 device emulation (not a physical Android device). All three Pages navigation responses were HTTP 200 and lacked COOP and COEP headers. The worker test was a blob Worker echo; the message-channel test was a local MessageChannel echo, not a provider or preview bridge certification.

| Host/context | Secure context | Cross-origin isolated | SharedArrayBuffer | Worker / channel |
| --- | --- | --- | --- | --- |
| Pages Hub, desktop and mobile emulation | Yes | No | Undefined | Pass / pass |
| Pages direct runner, desktop and mobile emulation | Yes | No | Undefined | Pass / pass |
| Pages embedded runner, desktop and mobile emulation | Yes | No | Undefined | Pass / pass |
| Controlled loopback top-level document, desktop, COOP same-origin + COEP require-corp | Yes | Yes | Function | Pass / pass |

The Pages Hub fetched projects.json and nearby.zip (HTTP 200, 63,511 bytes) in both viewport modes. Direct and embedded runner URLs resolved below the repository prefix. The existing lightweight compiler remains viable; the current Pages contexts do not expose shared memory, so do not assume an isolation-dependent npm runtime can boot. Controlled header configuration only demonstrates browser primitives; no actual provider boot, isolated app integration, cross-origin embedded runtime, blocked registry, physical mobile, Firefox or Safari verification was performed. #31–#33 remain open for provider, browser/hosting and licensing decisions. No hosting/header changes or consumer launch-policy changes are part of this slice.

## Fixture benchmark and provider spike (#31)

The approved multi-engine direction retains esbuild-wasm and evaluates an additional Node-compatible runtime rather than replacing the current compiler. The following benchmark uses **source-only** ZIPs with the named fixture title; npm fixtures have pinned direct dependencies and committed lockfiles. Files contain no node_modules or prebuilt artifacts. The reusable generator and benchmark are in `experiments/fixtures/` (repository-only, not in the production runner source ZIP). Run each npm fixture locally with npm ci, npm test and npm run build; all eight passed on Node 24.24.0. The static fixture has no package. Chromium 158.0.8127.0 on Linux, local Vite development runner: elapsed time from Build and test click to visible ready or failure, including startup probe and UI overhead, single cold sample per fixture (Vue 3 + Vite also warm). This is not a production performance budget; peak memory, network and device classes remain #33.

| Test project | Local locked npm build/test | Browser compiler result | Elapsed | Evidence / limitation |
| --- | --- | --- | --- | --- |
| Vanilla HTML/CSS/JS | Not applicable | Passed | 2.12 s | Classic script and CSS |
| Vue 3 + Vite | Passed | Passed | 4.01 s cold, 1.88 s warm | Vue SFC and bundled Vue |
| Vue + Pinia | Passed | Passed | 3.55 s | Bundled Pinia |
| Vue + Vue Router | Passed | Failed | 2.44 s | Missing vue-router (secondary compiler diagnostic) |
| React + JSX | Passed | Failed | 1.59 s | Missing react and react-dom/client |
| TypeScript | Passed | Passed | 2.89 s | Transpilation, not type checking |
| SCSS | Passed | Failed | 1.91 s | Only plain Vue CSS supported |
| Custom Vite plugins | Passed | Failed | 1.37 s | Virtual module unavailable without Vite plugin |
| Large project | Passed | Passed | 5.59 s | 320 imported modules |

The unsupported fixtures are deliberately valid npm projects. Failure is an engine limitation rather than justification for automatic escalation. Successful npm-declared fixture previews still stage for local admission.

### Experimental WebContainer path

An independent localhost-only experiment uses @webcontainer/api 1.6.4 with the existing cross-engine contract. It does not register a production provider or alter the Hub Pages workflow. The intended sequence uses the generated trusted Vue 3 + Vite fixture; script hooks are disabled during install, test/build/dev commands are fixed to the reviewed fixture, and the startup check requires the fixture render marker rather than a listening port.

```mermaid
flowchart TD
  A[Select trusted Vue 3 + Vite source ZIP] --> B{Secure and isolated with shared memory?}
  B -->|No| X[Blocked result, no runtime boot]
  B -->|Yes| C[Boot experimental WebContainer]
  C --> D[Mount clean locked source]
  D --> E[npm ci with install hooks disabled]
  E --> F{Install passed?}
  F -->|No| Y[Failed result and cleanup]
  F -->|Yes| G[npm run build]
  G --> H[npm test]
  H --> I{Required command checks passed?}
  I -->|No| Y
  I -->|Yes| J[npm run dev]
  J --> K[Wait for server-ready]
  K --> L[Open preview and validate render marker]
  L -->|Pass| M[Passed experimental result]
  L -->|Failure or timeout| Y
  C -->|Error or timeout| Y
  G -->|Nonzero exit| Y
  M --> N[Stop and dispose]
  Y --> N
```

**Observed blocker (31 Dec 2026):** controlled localhost Chromium exposes secure context, cross-origin isolation and SharedArrayBuffer. The provider bootstrap attempts external StackBlitz/WebContainer service-worker resources; the execution environment reports `ERR_CERT_AUTHORITY_INVALID` / service-worker SSL certificate registration error. Browser context certificate overrides do not establish trustworthy provider service-worker access. In a second controlled attempt, both the valid and intentionally broken dependency fixture stayed at Boot for 30 seconds and were stopped; the harness reported disposal. No provider commands ran in either attempt. No real provider install/build/test/server-render or warm second project completed; do not treat mocks as evidence of provider compatibility. Mock contract tests confirm denied capability never boots, successful synthetic sequence, failed install/test cannot pass, rendered readiness is required and disposal is repeat-safe. The next test must use a supported browser and trusted provider TLS/network path without weakening certificate checks. No production license accepted; [provider commercial guidance](https://webcontainers.io/enterprise) distinguishes POCs from production use. #31–#33 remain open for live provider, failure/recovery, browser/host, resource and licensing evidence.

### Nodepod reduced-mode experiment (#57)

Historical evidence below describes the lab before the #40 limited standalone integration; see the latest decision and flow at the end of this document.

The independent repository lab pins `@r1ck404/nodepod@1.11.2` and uses the same run contract, with a separate relative-base Pages artifact at `/mini-project-hub/experiments/nodepod/`. It is opt-in, absent from the catalog and standalone runner export. The workflow packages source-only fixtures but never executes their npm commands in CI. Users explicitly select a bundled reviewed fixture; no arbitrary ZIP, credentials, project registration, persistence or admission. Vanilla remains on the lightweight compiler. Registry access is required; Nodepod's package cache is configured in memory and snapshot caching is disabled. This is a feasibility lab, not a security isolation boundary.

```mermaid
flowchart TD
  A[Select reviewed fixture] --> B[Create common preview input]
  B --> C[Boot Nodepod with SAB and service worker disabled]
  C --> D[Run Node command]
  D --> E[npm ci with install hooks disabled]
  E --> F[npm run build]
  F --> G[npm test]
  G --> H[Read dist HTML and single local JS and CSS]
  H --> I[Sandboxed artifact and readiness marker]
  I -->|Ready| J[Pass preview only]
  C -->|Error| K[Fail and tear down]
  D -->|Error| K
  E -->|Error| K
  F -->|Error| K
  G -->|Error| K
  H -->|Unsupported output| K
  I -->|Error or timeout| K
  J --> L[Tear down runtime]
```

| Candidate | Pages without isolation | Preview model | Status |
| --- | --- | --- | --- |
| esbuild-wasm | Verified | Compiled HTML | Shipped, 5/9 fixture previews |
| WebContainer | Blocked | Virtual HTTP dev server | Separate isolated localhost experiment |
| Nodepod reduced | Boot, npm install, Vite build and portable npm test observed on user Pages | Single-entry static build artifact, no navigable HTTP preview | Native node --test unsupported; observed malformed relative asset path fixed and local real Vite artifact rendered; integrated live preview pending |
| Local Node | Independent of Pages headers | Real local process / HTTP server | All 8 locked npm fixtures passed locally; companion planned |

**Browser evidence (31 Dec 2026):** Chromium served the actual built lab under the Pages repository prefix with secure context true, isolation false and shared memory false. Nodepod booted, a Node process completed, then `npm ci --ignore-scripts --no-audit --no-fund` failed with exit 1 on registry metadata for @babel/helper-string-parser. Requests to cdn.jsdelivr.net and registry.npmjs.org reported ERR_CERT_AUTHORITY_INVALID. No certificate bypass was used. No Vite build or npm test ran; no preview or compatibility result passed. The mocked adapter tests are lifecycle/error checks, not provider proof. The eight npm fixtures are available in the lab, but only the Vue 3 + Vite case was attempted against the real provider. Exact lockfile semantics, hooks enforcement, Node ABI compatibility, warm reuse, memory, failure recovery and physical devices remain open. Reduced mode cannot support synchronous child processes, threaded WASI modules or native addons; static artifact embedding supports only simple single-entry build output and rejects unsupported links/chunks. It is not an HMR or backend runtime. The iframe allows scripts but not same-origin, and a restrictive CSP blocks artifact network requests. Provider code still runs in the lab's origin; before any arbitrary-source support, require a separate origin and reviewed execution/network policy.

**Console diagnostics follow-up (#57):** the lab separates streaming stdout/stderr from command history. A bounded terminal model interprets carriage returns, CRLF and common ANSI redraw sequences; a single live progress indicator shows real tool-emitted percentages or completed/total quantities, otherwise indeterminate activity. Raw output stays available per command (last 64 Ki characters per stream); the normal console and readable diagnostic panel suppress repetitive redraws. Debug details open on failure and report exact command, working directory, elapsed time, actual exit code, retained stdout/stderr, available exception and cause stacks, run/revision/check status, browser capability context and cleanup errors. Copy either a readable report or raw output. Adapter-generated exception stacks indicate where a nonzero exit was handled, not an unavailable worker-internal stack. Browser DevTools remains necessary for network/worker console diagnostics that the provider does not expose. The console is not a full terminal emulator and cannot infer an overall percentage from a spinner. Real Chromium registry failure showed one compact failure line per stream and captured exit 1 and provider stderr; a simulated provider verified 25/75% progress, unknown totals and mobile/desktop error reporting. The provider TLS blocker remains unchanged.

**Interactive workspace follow-up (#57):** the selected fixture source ZIP is inventoried before boot, including plain HTML (source tree only). The automatic pipeline still uses the common coordinator, tests and static preview. Interactive mode creates its own disposable Nodepod session, keeps installed dependencies across reviewed commands, refreshes the VFS tree after each command, and limits enumeration to 1,000 entries (does not expand node_modules). Command prompt accepts `npm ci` (fixed no-install-hooks flags), reviewed manifest-declared npm scripts including `npm run build`, `npm run dev`, `npm test` / `npm run test`, `pwd`, `ls` / `ls -la` and version checks. No shell chaining, arbitrary Node evaluation, package additions, arbitrary uploads or host filesystem access. This allowlist is a safety boundary for the trusted-fixture experiment, not proof of a secure arbitrary-code sandbox. One active command per session; stop requests process cancellation and preserves the session only if it settles; teardown/reset, fixture replacement and switching to automatic mode release the runtime. Dev command capped at ten minutes. Each manual build may be previewed as a static artifact after the startup marker check; manual command success never creates a full admission result.

```mermaid
flowchart TD
  A[Select fixture ZIP] --> B[Show source tree]
  B --> C{Execution mode}
  C -->|Automatic| D[Common build and test coordinator]
  C -->|Manual| E[Validate command against reviewed allowlist]
  E --> F[Boot or reuse disposable Nodepod session]
  F --> G[Spawn command and stream console]
  G --> H{Dev command?}
  H -->|Yes| I[Process logs and stop control; no live HTTP preview]
  H -->|No| J[Wait for command exit]
  I --> J
  J --> K[Refresh VFS tree and diagnostics]
  K --> E
  K --> L{Successful manual build?}
  L -->|Yes| M[Explicit built artifact preview and readiness probe]
  F -->|Reset or switch fixture| N[Tear down runtime]
```

Real Chromium manual probe (31 Dec 2026): `node --version` returned v22.12.0 with exit 0; then `npm run dev` invoked the reviewed Vite script and exited 127 because dependencies had not been installed. The separate automatic probe still reached the registry and failed with the existing TLS error. Simulated desktop/mobile provider runs verified shared session, install/dev/stop/build, generated folders, history, explicit marker-checked manual artifact preview and fixture replacement. Real npm install/build/dev server readiness remain unverified.

**User-provided live Pages evidence (31 Dec 2026):** Vue 3 + Vite fixture revision `sha256:aa64409d3ce31d61624726a3d6cd4798b7941393dfba225fb251b3eaecb34dcd`, Chrome 159 on Windows, secure context true, isolation false, shared memory false. npm ci exited 0 in 3,644 ms; Vite build exited 0 in 4,280 ms (12 modules, reported build 2.06 s). npm test ran `node --test` and exited 1 in 609 ms, stderr `Usage: node <file> [args...]`. Build check passed, startup remained pending; no integrated pass or preview verified. This raises the supported observed Pages capabilities, independent of the assistant's controlled network TLS failures.

**Test compatibility and file viewer follow-up (#57):** the failure is the Nodepod 1.11.2 node CLI's unsupported native runner invocation rather than an observed failing fixture assertion. The Nodepod lab alone generates an explicit portable-test variant of the same eight locked npm fixtures: `npm test` runs `node scripts/check-increment.mjs`, asserts the original `next(4) === 5` condition and throws on mismatch. The original test source and lockfiles stay unchanged; `npm run test:node` runs the original native CLI for capability testing, not as a required second test. The original fixture generator default, WebContainer fixtures and previously downloaded ZIPs remain unchanged. Variant source hashes differ; compare test capabilities explicitly rather than treating the two revisions as identical. No adapter bypass, fake pass, test skip or automatic fallback. The common coordinator still requires actual npm test exit 0 and startup readiness.

Controlled browser verification: real Chromium 158 with shared memory disabled, `npm test` portable assertion exited 0, `npm run test:node` reproduced the original usage error and exited 1. A local test-browser-only fixture mutation changed increment logic from `count + 1` to `count`; portable npm test printed `expected 5, received 4` with provider stack and exited 1. Dependencies are not needed for this assertion; the environment's TLS failures still prevent a fresh integrated npm install/build/preview verification. All eight portable fixtures also pass their direct assertion on local Node, with unchanged original native test and locks.

File explorer now opens read-only UTF-8 source or actual runtime file contents in the right pane; text-only rendering, 256 KiB maximum per file, no path traversal or dependency/hidden Git tree inspection, binary/non-UTF-8 notice, stale reads invalidated on file/fixture changes. npm suggestion buttons are computed from the selected fixture's package.json scripts with `npm ci` only when a lockfile is present. The manual parser accepts only reviewed declared script names without extra arguments or shell chaining; non-npm inspection commands can still be typed but are not suggested. Desktop/mobile simulated provider verified file view, generated runtime output and dynamic suggestions including removal on static fixture. No production runtime/admission change.

**User-provided live Pages evidence (31 Dec 2026, portable fixture):** Vue 3 + Vite revision `sha256:2d8bf003ee60e5b67bf96739977cbfe4c7d0e840e730468ca03c101b5bbcf257`, Chrome 159 on Windows, secure context true, isolation false, shared memory false. Node probe exit 0; npm ci exit 0 (10,453 ms), Vite build exit 0 (4,134 ms; 12 modules, reported build 1.80 s), portable npm test exit 0 (1,168 ms, PASS increment). Both build and npm-test required checks passed. Startup failed during artifact extraction (1 ms) on `.assets/index-CM0A9NKk.css`; no live preview pass yet. This is a separate later source revision, not a claim that the original native runner worked.

**Relative artifact path fix (#57):** a normal Vite relative-base build uses `./assets/<file>` and Nodepod output observed by the user omitted that slash (`.assets/<file>`). The preview adapter accepts only `assets/`, `./assets/` and exactly `.assets/` for single-level JS/CSS asset names, resolving all to `/home/project/dist/assets/`. It does not rewrite arbitrary URLs, traverse directories, permit dynamic chunks or relax CSP/sandbox/startup checks. A missing asset reports the original reference and canonical filesystem path with its actual error cause. This covers both automatic and manual built-artifact previews. Regression verification used actual local Vue + Vite JS/CSS (including the exact reported CSS filename) in Chromium, with standard HTML and a test-only rewrite of both resource paths to the observed malformed form: startup marker present, real Vue counter click updates from 0 to 1, computed background CSS applied, no asset network request. Missing assets and unsupported forms fail; integrated Nodepod-generated artifact and user Pages preview still require confirmation after merge.

**User-provided live Pages evidence (31 Dec 2026, Vue + Pinia):** revision `sha256:62765e584b8d7703a016098aae58280a45b8ad4f8f128cf9cf4eb02cf7d967e7`, Nodepod 1.11.2 reduced mode, Chrome 159 Windows, isolation/shared memory false. Node probe (488 ms), npm ci (16,327 ms), build (5,137 ms; 18 modules), portable npm test (1,017 ms, PASS increment) and artifact extraction (2 ms) succeeded after PR #62. Startup probe failed in 1,397 ms with `Fixture readiness marker missing`; cleanup errors empty. The former probe waited only 600 ms after window load and reported no iframe-side error information. This does not establish whether Pinia itself, generated bundle differences or startup timing caused the failure. Local generation, install, build (17 transformed modules) and portable test succeeded; real local Pinia counter output renders and responds to clicks under the unchanged opaque-origin sandbox/CSP, with normal and simulated malformed asset paths. A local build is not equivalent to the Nodepod bundle.

**Startup diagnostics follow-up (#57):** inject a temporary diagnostic bridge before the application module, after existing CSP. Capture bounded iframe runtime errors (message/stack), unhandled rejections, security policy violations and framework console errors/warnings. Require the exact readiness marker and completed document load; poll up to 8.5 s instead of failing at the first 600 ms sample, retaining a 12 s parent timeout. Uncaught runtime errors reject even when marker exists; warnings alone do not make a successful fixture fail. Failed reports include whether document loaded, marker text/presence, mount child count, and available browser diagnostics; startup check has a nonempty diagnostic. Verify message sender, opaque origin and correlation token; dispose probe on success/failure/abort. No sandbox or CSP change, no injected bridge in the user-facing artifact, no production engine/admission change. Chromium real local Pinia and Vue fixtures plus synthetic delayed marker, exceptions, opaque-origin storage denial, rejection, framework error, missing/wrong marker, post-marker error and abort cover this path. Keep #57 open for integrated Pages re-test and actual Pinia startup root cause if still failing.

**User-provided live Pages evidence (31 Dec 2026, React + JSX):** revision `sha256:955e66de8284879da0136cb3611213a2dec661656c68e6267d8ff7024d9a4e16`, Nodepod 1.11.2 reduced mode, Chrome 159 Windows, isolation/shared memory false. Node probe passed (540 ms), npm ci (49,295 ms), Vite build (5,868 ms; 23 modules, reported 3.93 s), portable npm test (968 ms, PASS increment); artifact extraction failed in 2 ms on `/assets/index-BX_Op4oQ.js`; cleanup errors empty. The deployed bundle `index-BRhaXH0p.js` corresponds to the report before the #63 startup diagnostics follow-up, so this is not evidence of failure of that new probe.

**Root-style artifact paths (#57):** unlike the Vue fixtures, the React + JSX and TypeScript fixtures do not set a custom Vite base. A fresh standard local React build of the locked fixture transformed 23 modules and emitted `/assets/index-BZeITFWy.js`, independently reproducing the path form. The confined resolver now also recognizes exactly `/assets/<single-level JS or CSS filename>` and maps it to `/home/project/dist/assets/<filename>` alongside the three earlier path forms. This is a build-local VFS path interpretation, not an HTTP request to the Pages domain; double slashes, traversal, nested paths, unrelated absolute paths, encoded paths, query/fragment suffixes and external URLs remain unsupported. No fixture base or package changes, CSP/sandbox/readiness changes, or production admission changes. Real locally built React and Vue fixture outputs in Chromium passed preview readiness and counter interaction for their original output and all four path forms, including computed Vue CSS; missing assets still fail, no asset network requests. The separate integrated local Nodepod probe encountered TLS certificate failures reaching the CDN/registry, so actual Nodepod-generated React startup remains to be verified on Pages after merging this fix.

**User-provided live Pages evidence (31 Dec 2026, Vue + Pinia after #63):** same source revision `sha256:62765e584b8d7703a016098aae58280a45b8ad4f8f128cf9cf4eb02cf7d967e7`, run `80a6c09b-1031-4580-a2ef-0068382852cb`. Node boot/probe passed; npm ci 13,086 ms, Vite build 4,809 ms (18 modules), portable npm test 1,069 ms, artifact extraction 4 ms all passed. Startup failed in 1,681 ms: loaded document, no readiness marker, zero mount children, uncaught SecurityError on reading `Window.localStorage` in the sandbox. The new diagnostics expose the underlying error (no cause lost). Standard local Vite with `NODE_ENV=development` reproduced the same 18 modules and identical minified exception function `uh` and column 37594 (next frame column 37641); normal Vite production build transforms 17 modules and mounts. The pinned Nodepod worker defaults NODE_ENV to development; this includes development-only Pinia/Vue devtools code that tries storage before mounting.

**Pinia startup fixes (same #57 / PR #64):** apply explicit `NODE_ENV=production` via provider spawn options for exact `npm run build` only, both automatic and manual. Do not set it globally or for npm ci, test, or dev. Display the override in command progress and diagnostic reports. A real local Nodepod browser probe using a test-browser-only fixture script, no npm dependencies, confirmed `BUILD ENV=production` then `TEST ENV=development` (both exit 0); SDK CDN TLS warnings remain but do not prevent this check. It is not an integrated Nodepod Pinia build. The previously failing development bundle and normal production Pinia bundle both now render under the same original sandbox, readiness marker and counter interaction verified.

**Temporary preview storage contract:** for trusted fixture built artifacts only, before the app module in every hidden readiness-probe and displayed document, install a small `localStorage` facade only when the document has an opaque origin and native storage access is denied/unavailable. No `allow-same-origin`, persistent storage, parent access, cross-document sharing, storage-event emulation, property-style keys, native Storage branding, sessionStorage/IndexedDB shim, remote network access or production admission changes. Supports `getItem`, `setItem`, `removeItem`, `clear`, `key`, `length`, string coercion, insertion order and atomic quota rejection (64 Ki UTF-16 code units total keys+values, 256 entries). Each document starts empty; changes vanish on reload/reset and are not transferred from probe to visible frame. The preview UI states this limit; readiness success is not evidence of persistence compatibility. Chromium verified actual dev-bundle failure without shim, success with shim, opaque origin, host storage unaffected/unreadable, per-document reset, quota, unchanged CSP and rejection of genuine runtime errors (including native sessionStorage denial). Full live Nodepod Pinia build and startup remain to be re-tested on Pages after merge.

**User-provided live Pages evidence (31 Dec 2026, Vue + Vue Router):** source revision `sha256:fc40405ace1091fb8828950838c767810beacd719125310363b25bdcfe395787`, run `af17e2d2-0ea3-40f2-8e74-cf2948ff0352`, Nodepod 1.11.2 reduced mode. Node probe, npm ci (6,896 ms), Vite build (4,200 ms; 25 modules), portable npm test (1,056 ms) and artifact extraction (2 ms) passed. Startup timed out after 12,002 ms without a sandbox diagnostic response. Local Chromium with the actual locked Vue Router fixture reproduced an opaque-origin `about:srcdoc` History.replaceState SecurityError: hash URL resolution inherited the Hub URL; Vue Router's fallback navigation replaced the document with the Hub URL, destroying the bridge.

**Hash routing and preview-document contract (same #57 / PR #64):** load the self-contained built HTML as an absolute UTF-8 base64 `data:text/html` document (8 MiB decoded HTML limit) for both hidden startup probes and visible previews, rather than srcdoc. The data document has an intrinsically opaque origin and a self-contained URL for fragment navigation. Retain the strict allow-scripts-only sandbox, CSP, isolated temporary storage and confined artifact extraction; no fixture code changes. Native hash history, Home/About navigation and Back/Forward work without fetching the Hub. Bridge startup/load acknowledgements distinguish a missing bridge, an incomplete readiness check and document navigation during startup; diagnostics redact the embedded document URL from error stacks. Chromium verified production and development Vue Router artifacts, real Vue/Pinia/React artifacts, prior storage/path/readiness regressions, cancellation and full-document startup navigation failure. No same-origin grant, persistent storage, path-based HTTP routing, multi-document serving, live HMR or general prevention of navigation after startup. Integrated Nodepod Pages verification remains pending.

**React runtime dependency drift (31 Dec 2026, after #64, #57):** run `ea93e5e6-db91-40c5-aab3-5ad16cf25d86`, revision `sha256:955e66de8284879da0136cb3611213a2dec661656c68e6267d8ff7024d9a4e16`. Install (5,062 ms), production build (3,162 ms; 23 modules), portable test (996 ms) and extraction (3 ms) passed; loaded sandbox failed at startup (1,778 ms) with React #527, versions 19.3.1 and 19.2.0, zero mount children. The source lock pins both to 19.2.0. Inspection of the pinned Nodepod worker's npm ci implementation confirms it loops over top-level lock entries, invoking a dependency installer for each; peer ranges can be resolved again (React DOM declares React ^19.2.0). This is a plausible mechanism for the version drift, not proof of which physical package was overwritten in the reported run.

**React-specific recovery:** before exact npm run build in automatic/manual flows, check installed React and React DOM package manifests against the original lock, including React nested under React DOM. Log requested/installed versions. If mismatched, download only the exact npm registry package from its locked URL, verify SHA-512 against lock integrity, parse bounded gzip/tar (regular files only, confined paths), replace the affected package in the temporary virtual filesystem, and recheck. No source package.json or lockfile edits, no automatic upgrade. Matching packages are left untouched. This does not implement a general lockfile-correct installer or guarantee bundled module identity; the original strict startup check remains required. Local lockfile install/build/test with deliberately substituted actual React 19.3.1 and unchanged React DOM 19.2.0 reproduced #527, including the exact minified Ws/$s columns 35470/37291 and empty mount. The same recovery implementation restored the actual integrity-verified React 19.2.0 archive on a local filesystem adapter, then Vite build and portable test passed and Chromium rendered/operated the real counter. Local unit tests and both downloaded npm archives also verified the recovery path; browser provider integrated retest blocked by registry/CDN certificate/network failure before install in the local environment. Live Pages confirmation pending.

**Trusted ZIP and experiment workspace evolution:** this supersedes the earlier fixture-only UI scope, without changing production engine selection or admission. Users may select a bundled fixture or a local source ZIP with one root (including a wrapping directory), package.json, an npm lockfile v2/v3 (optional after the follow-up below) and build script. Archive limits: 20 MiB compressed, 50 MiB declared expanded size, 1,500 entries; reject traversal, duplicate/conflicting paths, dependency trees and .git. No autoexecution; require explicit trust confirmation for user uploads, including dependencies, with no secrets. A provider worker is not a security boundary for untrusted scripts, nor is the command allowlist; users must only run their own reviewed code. No server upload, persisted ZIP, or Hub registration is added. Existing artifact limitations still apply (single Vite built module in dist, confined JS/CSS, 8 MiB HTML). Built-in fixtures keep the exact readiness marker; uploads use a weaker document-loaded/visible-content smoke check plus uncaught-error checking, not an application-specific readiness assertion or publish gate. Declared npm test runs when present; no test is invented.

```mermaid
flowchart LR
  A[Choose fixture or local ZIP] --> B[Validate source and show tree]
  B --> C[File viewer initially empty]
  B --> D{Trusted upload confirmed or reviewed fixture?}
  D -->|Yes| E[Terminal: install, build, test]
  D -->|No| C
  E --> F[Audit React lock versions and recover if needed]
  F --> G[Build artifact and startup probe]
  G -->|Pass| H[Preview tab: virtual address and reload]
  G -->|Fail| I[Logs tab: diagnostics]
```

The three-panel workspace separates project tree, read-only file viewer and Preview/Terminal/Logs tabs. Selecting a file does not replace the preview. Automatic execution switches to Terminal then Preview on success or Logs on failure; manual build preview remains explicit. The read-only `nodepod-app://<project>/` virtual address represents the loaded artifact and current hash, observed through a scoped opaque-frame message bridge. Reload recreates the isolated document at the current hash and clears temporary storage. It is not a registered protocol, arbitrary navigation input, actual Nodepod HTTP endpoint or HMR. Desktop/mobile mocked-provider tests cover upload consent, marker-free preview, virtual address, reload, read-only viewer, command history and diagnostics.

GitHub Pages reduced mode can execute a dev command when dependencies and toolchain permit, but a running virtual port does not produce a navigable preview URL; no live HMR or arbitrary server proxy. The UI does not assert server readiness merely because a process spawned. Full development preview remains part of the isolation-capable or local runtime evaluation.

**License:** pinned package ships MIT WITH Commons-Clause, not plain permissive MIT; publish the intact license notice with the experiment. Noncommercial feasibility only; review the actual use, terms and provider obligations before production or paid use. See [static hosting](https://r1ck404.github.io/Nodepod/docs/setup/static-host/), [compatibility](https://r1ck404.github.io/Nodepod/docs/concepts/compatibility/) and [source/license](https://github.com/R1ck404/Nodepod). Keep #57 open for deployed browser verification and #31–#34 for provider comparison and approval.

## Local companion boundary

Pair an approved Hub origin with a loopback-only service before sending source. Validate the origin and session on each request. Limit access to a disposable project directory and explicit operations. Never expose unrestricted shell, arbitrary host paths or inherited credentials. Require additional consent for LAN access. A temporary folder alone does not isolate hostile code. Restrict execution to trusted projects until a stronger isolation boundary is verified.

## Validation fixtures

| Fixture | Expected outcome |
| --- | --- |
| Plain HTML without package.json | Browser path, rendered output and no npm install |
| Vue SFC with Pinia | Correct module resolution, scoped styles and no dependency download for bundled packages |
| Missing import | File-specific diagnostic, no stale preview approval |
| Unsupported native addon | Explicit local requirement or blocked status |
| Blank page or startup exception | Failed probe and disabled admission |
| Passing preview with failing npm test | Staged only. The catalog remains unchanged |
| Replacement during a slow build | Old output cannot overwrite the new result |
| Mixed frontend and API | Test API readiness separately. Publish the frontend only with a documented backend target |
| Reopened browser copy | Fresh verification required before handoff |

## Primary references

- [WebContainer quickstart and cross-origin isolation](https://webcontainers.io/guides/quickstart)
- [WebContainer troubleshooting and native addon limitations](https://webcontainers.io/guides/troubleshooting)
- [GitHub Pages static hosting](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)


**Optional npm lock and compact workspace follow-up (#57):** npm source ZIPs no longer require a lockfile. For a supplied npm v2/v3 lock, use `npm ci --ignore-scripts --no-audit --no-fund`; otherwise use `npm install --ignore-scripts --no-audit --no-fund` and display a reproducibility warning. A malformed/unsupported lock is rejected rather than silently bypassed. Alternative package manager locks and workspaces remain out of scope. If Nodepod generates a valid lock in its temporary filesystem, the manual session can subsequently use `npm ci` and the automatic dependency audit can consult that lock. No generated bytes are written to the selected source ZIP or revision. If no lock is generated, availability is reported and exact lock-based React repair is not claimed; an observed version mismatch is reported. Manual commands remain reviewed, with explicit ZIP trust required.

The lab uses a viewport-height shell: title, license link, Experimental badge, compact capability strip, grouped project/actions toolbar, and a compact status/alert strip. Errors and warnings are distinct, dismissible without clearing diagnostics, and can open the Logs tab. The file explorer, file viewer, preview, terminal and logs scroll inside their respective panes instead of scrolling the whole page. Narrow screens switch between Files, Viewer and Workspace with the same Preview/Terminal/Logs tabs. These are experimental UI and install-policy changes, not a production runtime selection or admission change. Tests cover optional lock detection, npm command policy, runtime-generated lock handling, React mismatch diagnostics, and desktop/mobile workspace layout with a mocked provider.


**Vite 6 compatibility (#57):** live Pages run `369be6cf-ab9b-452b-9eeb-5f11e2bd94a3`, user-uploaded `shorts-storyboard-studio` (revision `sha256:c6307c9bc65449a6d22b1c9cbaecb71f2fa55edd9203bbe9d5db3aa542e3c8d3`), confirms lockless npm install (134 packages, 36.97 s) and generated runtime lock. Build then failed with Vite 6.4.6's CJS facade throwing for parseAst in src/App.vue. The original ZIP already declares ESM and uses ESM imports. Native Node 24.24.0 built it unchanged with Vite 6.4.6, @vitejs/plugin-vue 5.2.4, Vue 3.5.48, TypeScript 5.9.3 (1590 modules, Vite 3.14 s). Local Chromium 158 reproduced the same provider error with Nodepod 1.11.2 in reduced mode. The adapter now checks the declared ESM project and installed, exact known Vite/plugin pair, confirms Vite's existing module-sync/import export is the expected ESM API and contains parseAst, and aligns the require condition of only Vite's installed manifest to that export before the exact build command. This is a logged, idempotent, disposable VFS compatibility mapping, not a source/lock edit, package upgrade, broad resolver replacement, or bypass of the real TypeScript/build/startup checks. Other versions/entry shapes and CJS projects are unchanged. Manual exact build shares the same helper; dev is not independently qualified. The patched provider built the original app and emitted dist, then integrated lab run `bab89892-0bf5-49f9-a170-ebc24ada3e5d` on the same revision passed build and startup (134 packages, npm install 13.51 s, build 23.03 s, Vite 10.87 s/1590 modules, extraction 36 ms, startup 3.23 s, no cleanup errors). No npm test script was declared. Local browser requests to public npm/CDN endpoints were relayed via certificate-validating host fetch solely to work around the test environment's browser trust store; no such relay ships. Headless Chromium used software WebGL. This verifies the local reduced-mode smoke check, not every storyboard feature, other Vite versions, or live Pages after merge. The user ZIP is not committed. Re-run with `CHROMIUM_PATH=<chromium> node probe.browser.mjs --upload-real /path/to/trusted-source.zip` from the built lab on a network with a trusted browser certificate chain.


**Visible startup and slow upload follow-up (#57):** live Pages run `1f4d2aa4-aff5-4945-8926-ad3487ba7649` confirms the Vite compatibility fix for the same storyboard revision: cached npm install 2.92 s, no usable generated lock, real build 20.11 s (Vite 6.21 s, 1590 modules), extraction 14 ms. The startup gate timed out at 12.01 s after the bridge started. This establishes a startup-stage failure, not a proven WebGL, timer or application exception. Previously, the app was initialized in a separate offscreen iframe and mounted again on success; the storyboard has a continual WebGL render loop. The new workspace selects Preview and initializes the actual visible sandbox once. On success the application remains mounted; on failure or cancellation the probe and preview are cleaned up. Explicit reload still creates a fresh isolated document.

```mermaid
flowchart TD
  A[Build and extract artifact] --> B[Select visible Preview and mount sandbox]
  B --> C[Bridge started and document loaded checkpoints]
  C --> D[Bounded startup and ongoing heartbeat]
  D --> E{Readiness and error checks pass?}
  E -->|Yes| F[Retain same iframe and report pass]
  E -->|Error, timeout or stop| G[Report last checkpoint and clean up]
```

Uploaded projects have a 55 s child observation budget, 60 s parent deadline, and 65 s execution adapter guard; built-in reviewed fixtures retain their original 8.5 s child and 12 s parent budgets. The bridge reports started, loaded and periodic progress with elapsed time, visibility, mount child count, readiness marker and bounded diagnostics. The latest heartbeat replaces the previous heartbeat in retained logs so build/install diagnostics remain available. The preview panel stays visible during startup, and Stop cancels the probe. Keep the browser tab active while verifying. Existing opaque sandbox, message validation, fatal error, exact marker for reviewed fixtures, and upload content-smoke requirements remain enforced. No startup success is inferred merely from a build or a loaded bridge.

Local final integrated run `f5e9ba80-9561-4d13-8af1-309f2a3a2530` on the unchanged user ZIP passed build and startup (1590 modules, 20.72 s command, Vite 9.50 s, extraction 38 ms, startup 1.76 s). The retained opaque preview reported the storyboard's own readiness flag and an actual 1080 x 1920 canvas. Local Chromium used software WebGL and the same test-only certificate-validating relay described above; neither is shipped. Six real-browser regressions cover a 13.5 s delayed upload, retained iframe, strict reviewed marker, runtime error, navigation, cancellation and last-checkpoint timeout evidence (retention and delayed startup share a test). Mocked desktop/mobile tests verify manual and automatic retained preview identity. Run `CHROMIUM_PATH=<chromium> node startup.browser.mjs` from the lab for the synthetic browser checks. Live Windows Pages startup, every feature of the storyboard and other uploaded apps remain unverified. The user source is not committed and the production engine/admission policy is unchanged.


## Standalone Nodepod integration (#40) — 31 Dec 2026

User confirmed PR #68 works on live Pages with the original storyboard upload. The user approved using the proven path inside Build and Run while postponing the file viewer, Preview/Terminal/Logs tabs and interactive terminal. This is a limited personal/noncommercial preview adoption; #33–34 provider/license/resource approval, #43 admission integration, #49 on-demand Hub migration and #41 dev server lifecycle remain open. No commercial or untrusted-code use is authorized.

```mermaid
flowchart TD
  A[Choose ZIP in Build and Run] --> B[Filter and analyze normalized source]
  B --> C{Supported requirements}
  C -->|Lightweight| D[Existing esbuild compiler]
  C -->|Single npm project with build| E[Explicit trusted source consent]
  C -->|Unsupported| F[Actionable failure or local alternative]
  E -->|Decline| F
  E -->|Accept| G[Lazy Nodepod reduced-mode worker]
  G --> H[Install with lock or without lock]
  H --> I[Dependency compatibility audit]
  I --> J[Real npm run build]
  J --> K[Real npm test if declared]
  K --> L[Extract confined single-entry artifact]
  L --> M[Verify actual visible opaque sandbox]
  M --> N[Retain sandbox and save preview]
  D --> O[Existing startup and admission checks]
  N --> P[Source and build exports; no Hub admission]
```

The selector is standalone-only: existing lightweight projects without a build script continue using the compiler, supported npm projects with a build script use Nodepod following consent, ambiguous/native/host/workspace/unsupported package manager inputs fail with a local alternative. The adapter runs fixed command arguments, uses npm ci for v2/v3 source locks or npm install for unlocked sources, skips install hooks, retains exact scoped Vite/React compatibility checks, and records real exit and startup checks. No fallback after a failed Nodepod command. Source normalization keeps the existing secret/path/dependency filtering; Nodepod adds stricter single-root and size constraints (20 MiB ZIP, 1,500 selected files, 50 MiB selected expanded bytes). Generated lockfiles and installed-package edits remain disposable. The source export contains filtered original bytes, not runtime dependencies.

The actual preview iframe is retained across successful startup, with previous upload 55/60/65 second limits and opaque sandbox/CSP. The loader covers install/build; startup shows a compact status overlay while the same real frame mounts. The terminal model coalesces progress redraws and provides bounded command output and failure stacks. Stop cancels an in-progress Nodepod run; the existing lightweight path remains cooperative. Saved Nodepod copies remain preview-only, even after restore/rebuild. Both the footer and Hub bridge disallow Nodepod admission. The experimental manual workspace is intentionally not migrated yet. Browser execution of trusted scripts is still not a hostile-code sandbox.

The pinned provider is a dependency only of the runner and lab; Vite emits a relative-base worker and intact license text asset. The Pages builder and local Hub server build the reviewed Required runner independently using its own package lock/scripts; arbitrary local API imports cannot trigger this trusted build path. Local Required runner preview allows its own worker script; no change to generic uploaded-app worker policy. Source/build ZIPs include the required standalone modules and built assets. Existing consumer builds remain transitional.

Local integrated embedded runner test with the unchanged shorts-storyboard-studio ZIP: 134 dependencies, npm install 9.3 s, Vite 6.4.6 build 9.73 s (1590 modules), command exit 0, startup passed at approximately 35.03 s from click (about 1.82 s after startup check), IndexedDB save, retained opaque preview reported the app readiness flag and 1080 x 1920 canvas. No npm test declared. Test used Chromium 158 headless/software WebGL and a test-only certificate-validating relay of public registry/CDN GETs; not shipped. Live deployed standalone/embedded Windows test is pending. Unit tests and browser regression checks do not establish all features or physical device compatibility.


## Source explorer and read-only code viewer (#36) — 1 Jan 2027

The viewer is a source-only workspace increment, independent of the execution engine. Source ZIP selection and saved-copy restore immediately inspect the same normalized, filtered archive format used for builds. No provider boot or command is started by inspection. The transient tree is directory-first and collapsible, with no selected file initially. A versioned asynchronous read is discarded if the selected input changes; invalid, binary, oversized and conflicting paths do not publish partial viewer state. Source text decoding is bounded to 256 KiB; formatting to 128 KiB UTF-8; unknown text types are plain text.

```mermaid
flowchart TD
  A[Select or restore ZIP] --> B[Existing filtered archive reader]
  B --> C[Transient normalized source tree]
  C --> D[Select source file]
  D --> E{Bounded valid UTF-8?}
  E -->|No| F[Show file notice]
  E -->|Yes| G[Lazy read-only CodeMirror]
  G --> H[Syntax colors and advisory diagnostics]
  G --> I[Optional Prettier formatted display copy]
  I --> J[Original view]
  B --> K[Explicit Build and test]
  K --> L[Existing engine contract and preview]
```

Syntax colors use real language grammars for JS/TS/JSX/TSX, Vue, HTML, CSS, JSON, Markdown and YAML; SCSS/Less have approximate CSS highlighting, without a misleading syntax gate. Built-in parser error ranges and trailing-whitespace/missing-newline hints are capped and advisory. There is no type checking, project ESLint config evaluation or lint-based admission gate. Prettier loads pinned browser parsers on demand and never executes uploaded configuration or source; formatted text is discarded on selection change and never changes the byte map, checks, saved source or exports. The existing console stays mounted and Build and test selects it; source inspection never remounts the application preview. Runtime-generated files and the editable terminal/Preview/Terminal/Logs redesign remain later increments.

### Verification

- Hub clean install, 46/46 tests and production build passed; standalone clean install, 25/25 tests and build passed.
- Local Chromium under the repository URL prefix: 1280×800 and 390×844 viewport checks passed (tree, lazy editor, syntax colors, diagnostics, formatting, read-only input, source ZIP byte identity, preview continuity, replacement and saved restore).
- `npm run build:pages` and `node tests/pages-runner.mjs` validated the independently built runner, packaged source, lazy editor asset and nested URLs. Live GitHub Pages verification remains post-merge; a narrow viewport is not a physical mobile device test.


## Tabbed workspace, preview chrome and focus mode (#71) — 1 Jan 2027

The source workspace is independent of output selection. The output area layers three mounted panels; inactive panels are inert and transparent, not removed or set to display:none. The actual preview is laid out during the Nodepod visible startup probe even if the user views terminal output. Build begins on Preview, which shows the existing cover; terminal command output and progressive downloads remain in Terminal, and the same bounded event list supplies Logs with runtime messages, warnings, errors, startup checkpoints and failure stacks. No new command or admission gate is introduced.

```mermaid
flowchart TD
  A[Select project] --> B[Source explorer and read-only viewer]
  A --> C[Build and test through existing engine]
  C --> D[Preview loader and actual sandbox]
  C --> E[Terminal progress and command output]
  C --> F[Logs: diagnostics and runtime console]
  D --> G{Startup passed?}
  G -->|Yes| H[Retain preview]
  G -->|No| I[Failure cover and Logs]
  H --> J[Focus or fullscreen: same DOM frame]
  J --> H
  H --> K[Explicit reload existing artifact]
  K --> H
```

The display-only address is generated from the project title and selected engine; it does not reflect arbitrary navigation or hash routes. Reload opens the original built entry in the existing isolated iframe, clearing ephemeral document state; it does not rerun dependencies, build, tests or startup verification, grant admission or rewrite exports. The CSS focus view preserves frame ancestry, split position and source state, with inaccessible surrounding controls. Native Fullscreen API targets the preview section; the dedicated trusted Hub runner iframe alone receives fullscreen permission. Denial falls back to CSS focus. The uploaded app still has the same allow-scripts sandbox and Nodepod CSP. Visible exit and host Escape (browser Escape in native fullscreen) restore the workspace. Browser tabs or embedded containers that block fullscreen retain focus inside the runner viewport. Fullscreen is not a new security boundary.

### Verification

- Hub clean install, 46/46 tests and build; standalone clean install, 27/27 tests and build; Pages assembly and source/build archive verification passed.
- Local Chromium tests at 1280×800 and 390×844 passed for source viewer regression, keyboard tabs, separated log streams, split adjustment, preview instance continuity, CSS focus/exit, native fullscreen and forced-denial fallback, reload and source ZIP preservation. Mocked Nodepod tests passed for consent, cancellation, viewing Terminal during startup, diagnostics, retained preview/focus, reload without provider reboot and unchanged admission.
- Local real Pages artifact under /mini-project-hub/ passed the delegated native-fullscreen smoke test from the dedicated Hub route; the trusted runner alone received the permission, consumer sandbox was unchanged and the app instance survived exit. These checks are not live deployment, physical mobile or a real Nodepod provider retest.
