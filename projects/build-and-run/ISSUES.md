# Build and Run — Project execution platform and runtime architecture
<!-- id: BR -->
<!-- issue: 22 -->

#### Overview

Evolve Build and Run into a standalone, browser-first project
execution and testing platform within Mini Project Hub.

Users should be able to upload projects, resolve dependencies,
execute supported build and test commands, inspect live terminal
output and interact with running applications.

#### Existing implementation

- [x] Standalone Vue 3 + Vite application
- [x] ZIP import and extraction
- [x] Browser-based WebAssembly compilation
- [x] Interactive sandboxed preview
- [x] Resizable console and preview workspace
- [x] IndexedDB persistence
- [x] Source and build exports
- [x] Startup verification
- [x] Mini Project Hub integration

#### Architecture

Maintain three proposed execution paths.

1. Lightweight browser compiler
2. Browser-based npm runtime
3. Local Node.js execution engine

Select the appropriate execution path based on project
requirements and environment capabilities.

#### Phase 1 — Runtime architecture and feasibility

- [ ] Project type and capability detection
- [ ] Common execution engine interface
- [ ] WebContainer feasibility study
- [ ] Browser and hosting compatibility
- [ ] Licensing and resource evaluation
- [ ] Architecture decision approval

#### Phase 2 — Dependency-aware execution

- [ ] Virtual project filesystem
- [ ] Independent dependency installation
- [ ] Package manager and lockfile support
- [ ] Real-time terminal output
- [ ] Build and test command execution
- [ ] Development server lifecycle
- [ ] Process cancellation and cleanup
- [ ] Automated preview and admission checks

#### Phase 3 — Local Node execution and deployment

- [ ] Optional local Node.js companion service
- [ ] Backend application support
- [ ] Native dependency compatibility
- [ ] Local service pairing and permissions
- [ ] Independent project build pipelines
- [ ] Static and backend deployment classification
- [ ] Production artifact validation

#### Architectural principles

- Build and Run remains independently executable.
- Mini Project Hub owns project registration.
- Execution services remain reusable.
- Projects maintain independent dependencies.
- Uploaded projects exclude node_modules.
- Required tests must pass before admission.
- Unsupported capabilities must produce actionable errors.
- Uploaded scripts require an appropriate trust boundary.

#### Related issues

- #1 — Browser-based project execution
- #4 — Mini Project Hub architecture
- #16 — Dedicated Build and Run workspace

#### Documentation

- projects/build-and-run/README.md
- projects/build-and-run/ARCHITECTURE.md

#### Definition of done

- [ ] All three phase issues completed
- [ ] All associated implementation issues resolved
- [ ] Supported runtime matrix documented
- [ ] Standalone exports verified
- [ ] Hub integration verified
- [ ] Production deployment verified
- [ ] Architecture and release documentation updated

## Phase 1 — Runtime architecture and feasibility
<!-- id: BR-P1 -->

#### Objective

Determine which projects can run safely on each target and which require an explicit fallback.

#### Context and dependencies

Related existing experiment [#57](https://github.com/HimanshuHD/mini-project-hub/issues/57) evaluates Nodepod reduced mode. Attach it to the Phase 1 parent using the single-existing-issue workflow; it is not a generated task. See [runtime evidence](RUNTIME_ARCHITECTURE.md#nodepod-reduced-mode-experiment-57).

The shipped compiler handles a curated subset of frontend projects. A package file cannot establish whether arbitrary commands, native dependencies or a server are required. Start from the current workspace in #16. Keep its lightweight path available throughout the study.

#### Proposed flow

```mermaid
flowchart TD
  A["Inspect source"] --> B["Classify needs"] --> C["Probe capability"] --> D["Record decision"]
```

#### Work breakdown

- [ ] Project type and capability detection
- [ ] Common execution engine interface
- [ ] WebContainer feasibility study
- [ ] Browser and hosting compatibility
- [ ] Licensing and resource evaluation
- [ ] Architecture decision approval

#### Acceptance criteria

- [ ] Every fixture has a tested route or an actionable refusal. Record technical, licensing and performance evidence before approving a provider.
- [ ] Preserve standalone exports and the separate Hub add form.
- [ ] Record unresolved constraints and assign follow-up work before closing the phase.

#### Verification

Compare plain HTML, Vue with Pinia, locked npm, a missing import, native code and an API-backed project. Include a browser without isolation.

#### Out of scope

Production dependency installation, host pairing and switching the default runtime.

#### Definition of done

Review each child result, link its evidence and record the phase decision in the architecture documentation. Confirm the next phase can proceed or explicitly defer it.

Parent #22 · [App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)

### Project type and capability detection
<!-- id: BR-P1-T01 -->

#### Objective

Return a deterministic requirements report for each input before selecting an engine.

#### Current constraint

A package file alone cannot distinguish a static frontend from a server.

#### Dependencies

Existing archive filter and Hub runtime detection. See the Phase 1 plan under #22.

#### Implementation checklist

- [ ] Inventory entry points, dependency declarations, scripts and lockfiles without executing them.
- [ ] Report the chosen root, required capabilities, evidence paths and unresolved ambiguities.

#### Acceptance criteria

- [ ] HTML without npm and a Vue project with bundled imports stay on the lightweight path.
- [ ] A multi-root workspace or native requirement is flagged with a specific reason.

#### Verification

Run table-driven fixtures with reordered files and compare the resulting reports.

#### Out of scope

Installing packages or changing the Hub publishing runtime.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 1.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)

### Common execution engine interface
<!-- id: BR-P1-T02 -->

#### Objective

Introduce a provider-independent run contract while retaining both callers.

#### Current constraint

The shared build service currently returns compiled HTML and a pending-test flag.

#### Dependencies

Capability report and existing buildService.js tests. See the Phase 1 plan under #22.

#### Implementation checklist

- [ ] Describe input revision, requested operation, capability evidence and required checks.
- [ ] Wrap the existing compiler with prepare, start, stop and dispose operations and ordered events.

#### Acceptance criteria

- [ ] The existing Hub form and standalone runner still receive equivalent HTML and staging results.
- [ ] An adapter failure emits one terminal result and disposal is safe to repeat.

#### Verification

Run the same mock adapter against both callers and inject out-of-order events.

#### Out of scope

Choosing or shipping a new provider.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 1.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)

### WebContainer feasibility study
<!-- id: BR-P1-T03 -->

#### Objective

Prove or reject an isolated WebContainer adapter using disposable fixtures.

#### Current constraint

Browser npm support has not been demonstrated within the hosted runner.

#### Dependencies

Engine interface and browser capability study. See the Phase 1 plan under #22.

#### Implementation checklist

- [ ] Boot one runtime, mount a clean locked app and record install and test exit codes.
- [ ] Capture startup output, preview readiness, teardown and a second project run.

#### Acceptance criteria

- [ ] A supported fixture renders from source with no uploaded node_modules, or the exact blocker is reproducible.
- [ ] A failed install or test cannot produce an eligible result.

#### Verification

Repeat cold and warm starts and deliberately break a dependency. Attach logs without secrets.

#### Out of scope

Enabling the adapter in production.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 1.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)

### Browser and hosting compatibility
<!-- id: BR-P1-T04 -->

#### Objective

Document which browser and hosting combinations meet the selected engine requirements.

#### Current constraint

The standalone app and its Hub iframe have different embedding constraints.

#### Dependencies

Current Pages deployment and a controlled test host. See the Phase 1 plan under #22.

#### Implementation checklist

- [ ] Measure secure context, isolation flags and shared memory availability at top level and in the frame.
- [ ] Check worker loading, nested preview URLs and the message channel on the Pages prefix.

#### Acceptance criteria

- [ ] Each tested browser and host combination records its version, observed capabilities and outcome.
- [ ] An unsupported browser receives a clear fallback without losing the current compiler.

#### Verification

Compare a direct URL and an embedded launch on desktop and mobile. Include one denied capability.

#### Out of scope

Changing production hosting or adding global headers.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 1.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)

### Licensing and resource evaluation
<!-- id: BR-P1-T05 -->

#### Objective

Give maintainers evidence for cost, licensing and resource decisions.

#### Current constraint

A technically working provider may still exceed usage terms or target device capacity.

#### Dependencies

Browser runtime spike and hosting matrix. See the Phase 1 plan under #22.

#### Implementation checklist

- [ ] Record provider terms, review date, use case, redistribution conditions and unresolved questions.
- [ ] Measure cold download size, peak memory, install time and repeat-run cost on fixed inputs.

#### Acceptance criteria

- [ ] A comparison names each assumption, measurement method and proposed budget.
- [ ] Unknown terms and unmeasured device classes remain explicit blockers for those targets.

#### Verification

Repeat measurements with a constrained device and disabled network. Link primary provider sources.

#### Out of scope

Accepting a license or purchasing services.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 1.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)

### Architecture decision approval
<!-- id: BR-P1-T06 -->

#### Objective

Publish a dated decision record selecting supported execution paths and fallbacks.

#### Current constraint

Independent experiments need one decision before implementation work begins.

#### Dependencies

All Phase 1 evidence issues. See the Phase 1 plan under #22.

#### Implementation checklist

- [ ] Summarize the fixture matrix, resource budget, license review and operational risks.
- [ ] Document adopt, defer or reject outcomes, the responsible maintainer and rollback trigger.

#### Acceptance criteria

- [ ] Every supported input maps to a selected path with links to evidence.
- [ ] A deferred browser runtime leaves an actionable local alternative and revised Phase 2 scope.

#### Verification

Walk through static, locked npm, native and unavailable-provider scenarios with the decision table.

#### Out of scope

Implementing the selected engine.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 1.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)

## Phase 2 — Dependency-aware execution
<!-- id: BR-P2 -->

#### Objective

Run compatible projects from clean source and stream trustworthy progress into the existing split workspace.

#### Context and dependencies

The browser can bundle supported imports and check startup. It cannot yet install arbitrary dependencies, manage child processes or verify project scripts. Use the Phase 1 decision and its compatibility matrix. If browser npm is deferred, implement only approved adapters and preserve local admission.

#### Proposed flow

```mermaid
flowchart TD
  A["Review commands"] --> B["Prepare workspace"] --> C["Execute and verify"] --> D["Release preview"]
```

#### Work breakdown

- [ ] Virtual project filesystem
- [ ] Independent dependency installation
- [ ] Package manager and lockfile support
- [ ] Real-time terminal output
- [ ] Build and test command execution
- [ ] Development server lifecycle
- [ ] Process cancellation and cleanup
- [ ] Automated preview and admission checks

#### Acceptance criteria

- [ ] A clean supported ZIP reaches a ready preview. Failure, cancellation or changed source prevents approval and stale messages cannot revive a run.
- [ ] Preserve standalone exports and the separate Hub add form.
- [ ] Record unresolved constraints and assign follow-up work before closing the phase.

#### Verification

Exercise a locked app, dependency failure, failing tests, a slow server, cancellation during install and a changed ZIP after a pass.

#### Out of scope

A general-purpose shell, silent host execution and automatic publication.

#### Definition of done

Review each child result, link its evidence and record the phase decision in the architecture documentation. Confirm the next phase can proceed or explicitly defer it.

Parent #22 · [App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/CODE_ARCHITECTURE.md)

### Virtual project filesystem
<!-- id: BR-P2-T01 -->

#### Objective

Mount a clean project-scoped filesystem for every approved execution.

#### Current constraint

Different projects can contain the same paths and must never share stale files.

#### Dependencies

Phase 1 execution contract. See the Phase 2 plan under #22.

#### Implementation checklist

- [ ] Normalize archive and folder inputs under one root and enforce path and size limits.
- [ ] Separate source, dependency cache and generated output. Dispose only the active run workspace.

#### Acceptance criteria

- [ ] Two consecutive runs with identical filenames resolve their own content.
- [ ] Rejected paths and oversized archives leave no partial workspace.

#### Verification

Test nested assets, binary round trips, duplicate paths and cleanup after a failed mount.

#### Out of scope

Persisting project dependency directories across users.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 2.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/CODE_ARCHITECTURE.md)

### Independent dependency installation
<!-- id: BR-P2-T02 -->

#### Objective

Prepare a reviewed project-specific dependency installation for supported runtimes.

#### Current constraint

The fixed vendor set cannot resolve every dependency in an uploaded package.

#### Dependencies

Virtual filesystem and package manager policy. See the Phase 2 plan under #22.

#### Implementation checklist

- [ ] Show registry use, install commands and lifecycle hook policy before starting.
- [ ] Install only inside the run workspace and capture sanitized output and exit status.

#### Acceptance criteria

- [ ] A clean compatible app resolves its declared imports without changing Hub dependencies.
- [ ] Denial, registry errors and install failure stop the run before scripts or preview.

#### Verification

Use approved local fixtures and simulate offline, cancelled and denied installs.

#### Out of scope

Automatic private registry login or arbitrary shell access.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 2.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/CODE_ARCHITECTURE.md)

### Package manager and lockfile support
<!-- id: BR-P2-T03 -->

#### Objective

Select an explicit reproducible package manager strategy.

#### Current constraint

Ambiguous lockfiles can silently produce a different dependency tree.

#### Dependencies

Project detection and runtime capabilities. See the Phase 2 plan under #22.

#### Implementation checklist

- [ ] Inspect packageManager, supported manager versions and lockfile names at the selected root.
- [ ] Use a clean locked install for npm. Report conflicts and missing locks without rewriting source.

#### Acceptance criteria

- [ ] One valid npm lock yields a deterministic command plan. Static HTML requires no install.
- [ ] Conflicting or unsupported lockfiles explain what must change before continuing.

#### Verification

Snapshot command plans for npm, missing locks, multiple managers and workspace roots.

#### Out of scope

Implementing every package manager in the first release.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 2.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/CODE_ARCHITECTURE.md)

### Real-time terminal output
<!-- id: BR-P2-T04 -->

#### Objective

Stream real process output with enough context to diagnose failures.

#### Current constraint

Current console rows describe compiler activity and preview events, not live package processes.

#### Dependencies

Common execution contract and current console. See the Phase 2 plan under #22.

#### Implementation checklist

- [ ] Normalize stdout, stderr, phase, run ID, monotonic sequence and elapsed time.
- [ ] Bound retained lines, redact sensitive output and preserve manual scroll position.

#### Acceptance criteria

- [ ] Interleaved streams stay ordered and a terminal row includes the process exit status.
- [ ] Late messages from a replaced run cannot change the new console.

#### Verification

Replay split lines, Unicode, high-volume output, a synthetic secret and out-of-order events.

#### Out of scope

An interactive unrestricted terminal.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 2.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/CODE_ARCHITECTURE.md)

### Build and test command execution
<!-- id: BR-P2-T05 -->

#### Objective

Execute approved build and test steps and preserve separate results.

#### Current constraint

A successful browser startup does not establish that project tests passed.

#### Dependencies

Install plan, workspace and output events. See the Phase 2 plan under #22.

#### Implementation checklist

- [ ] Resolve declared scripts into an ordered plan, including prerequisites and required checks.
- [ ] Run commands without interpolating user text into shell strings. Capture timeout and exit reason.

#### Acceptance criteria

- [ ] A passing fixture records each required result against the selected source revision.
- [ ] A failed or missing required script blocks admission. A project without tests never receives a fabricated test pass.

#### Verification

Exercise build-before-test, test failure, timeout, missing script and static-only fixtures.

#### Out of scope

Uploading code to a remote worker.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 2.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/CODE_ARCHITECTURE.md)

### Development server lifecycle
<!-- id: BR-P2-T06 -->

#### Objective

Connect the preview only when the intended server and app are ready.

#### Current constraint

A spawned command may still be compiling or waiting for a free port.

#### Dependencies

Command runner and terminal events. See the Phase 2 plan under #22.

#### Implementation checklist

- [ ] Capture the server endpoint from the selected runtime and validate its ownership.
- [ ] Separate process start, port readiness, first response and application startup.

#### Acceptance criteria

- [ ] The right pane displays the current stage until a working preview loads.
- [ ] A port collision, startup timeout or early exit shows a recoverable error without stale content.

#### Verification

Test delayed readiness, occupied ports, wrong origin, process crash and a second launch.

#### Out of scope

Keeping background services alive after the workspace closes.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 2.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/CODE_ARCHITECTURE.md)

### Process cancellation and cleanup
<!-- id: BR-P2-T07 -->

#### Objective

Guarantee cancellation and cleanup at every lifecycle stage.

#### Current constraint

An abandoned run can retain processes and report success after another upload.

#### Dependencies

Lifecycle contract and server adapter. See the Phase 2 plan under #22.

#### Implementation checklist

- [ ] Propagate a run-scoped cancellation signal through setup, install, tests and preview.
- [ ] Dispose timers, message channels, URLs, child processes and temporary files. Ignore late results.

#### Acceptance criteria

- [ ] Cancelling twice is safe and a new run starts without receiving previous output.
- [ ] A cleanup failure is reported and cannot silently grant an admission result.

#### Verification

Cancel during install, test and server readiness. Assert no active handles remain in the test adapter.

#### Out of scope

Deleting intentional user saves.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 2.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/CODE_ARCHITECTURE.md)

### Automated preview and admission checks
<!-- id: BR-P2-T08 -->

#### Objective

Bind eligibility to the same source revision, execution plan and required results.

#### Current constraint

The Hub form and passing-preview handoff must agree on what was tested.

#### Dependencies

All Phase 2 execution and cleanup contracts. See the Phase 2 plan under #22.

#### Implementation checklist

- [ ] Invalidate prior approval on source, lockfile or command changes. Preserve explicit pending local tests.
- [ ] Unify result evaluation for the Hub form and runner while keeping the Hub responsible for writing.

#### Acceptance criteria

- [ ] Both paths approve the same passing fixture and show which checks were completed.
- [ ] Failed, cancelled, stale and pending checks cannot place a project in the live catalog.

#### Verification

Test both entry points with changed source, saved copies, metadata-only edits and a failed npm suite.

#### Out of scope

Automatic commits or publishing.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 2.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/CODE_ARCHITECTURE.md)

## Phase 3 — Local Node execution and deployment
<!-- id: BR-P3 -->

#### Objective

Provide an explicit path for host-dependent projects and publish only independently verified deliverables.

#### Context and dependencies

A static gallery cannot run a persistent backend. Host-level needs and browser previews need separate permissions and release targets. Use the Phase 2 execution contract and gate results. Review host privileges and delivery ownership before enabling local execution.

#### Proposed flow

```mermaid
flowchart TD
  A["Pair trusted client"] --> B["Verify locally"] --> C["Build independently"] --> D["Publish approved artifacts"]
```

#### Work breakdown

- [ ] Optional local Node.js companion service
- [ ] Backend application support
- [ ] Native dependency compatibility
- [ ] Local service pairing and permissions
- [ ] Independent project build pipelines
- [ ] Static and backend deployment classification
- [ ] Production artifact validation

#### Acceptance criteria

- [ ] Demonstrate a static app, a mixed frontend and API, and a local-only service. Confirm cleanup, access boundaries and rollback to a previous working artifact.
- [ ] Preserve standalone exports and the separate Hub add form.
- [ ] Record unresolved constraints and assign follow-up work before closing the phase.

#### Verification

Test denied pairing, revoked sessions, unavailable native binaries, absent API endpoints, bad asset paths and a failed release.

#### Out of scope

Public remote code execution, automatic infrastructure provisioning and publishing credentials.

#### Definition of done

Review each child result, link its evidence and record the phase decision in the architecture documentation. Confirm the next phase can proceed or explicitly defer it.

Parent #22 · [App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)

### Optional local Node.js companion service
<!-- id: BR-P3-T01 -->

#### Objective

Prototype a separately installed, opt-in local execution service for trusted projects.

#### Current constraint

A browser cannot supply every host-specific runtime feature.

#### Dependencies

Approved host execution design and pairing policy. See the Phase 3 plan under #22.

#### Implementation checklist

- [ ] Define version negotiation, readiness and a narrow operation protocol bound to loopback.
- [ ] Create disposable per-project workspaces with resource limits and controlled shutdown.

#### Acceptance criteria

- [ ] A paired client can start and stop one reviewed fixture and inspect its status.
- [ ] An unpaired request or unsupported version cannot start work.

#### Verification

Exercise missing service, version mismatch, restart and teardown with a mock client.

#### Out of scope

A network-wide shell or persistent daemon enabled by default.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 3.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)

### Backend application support
<!-- id: BR-P3-T02 -->

#### Objective

Support a reviewed backend and mixed frontend/API workspace locally.

#### Current constraint

Static previews cannot run a persistent application API.

#### Dependencies

Companion protocol and explicit session permissions. See the Phase 3 plan under #22.

#### Implementation checklist

- [ ] Identify service entry points, readiness requirements and client API configuration.
- [ ] Start dependencies in order and connect a validated endpoint to the browser preview.

#### Acceptance criteria

- [ ] A mixed fixture renders data returned by its own service.
- [ ] An unavailable API yields a clear status and prevents a false success.

#### Verification

Test an API-only fixture, a paired frontend, refused connections and a service restart.

#### Out of scope

Public API hosting or production secrets.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 3.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)

### Native dependency compatibility
<!-- id: BR-P3-T03 -->

#### Objective

Detect incompatible native requirements before attempting a local run.

#### Current constraint

Native extensions depend on host OS, architecture and Node ABI.

#### Dependencies

Local companion and Phase 1 capability matrix. See the Phase 3 plan under #22.

#### Implementation checklist

- [ ] Record supported OS, CPU, Node versions and build-tool prerequisites.
- [ ] Route native workloads only after explicit host approval and display remediation for incompatible targets.

#### Acceptance criteria

- [ ] A supported fixture records the exact environment and loads its intended dependency.
- [ ] An incompatible binary stops before preview and does not trigger automatic system changes.

#### Verification

Use a known compatible fixture and simulated ABI and platform mismatches.

#### Out of scope

Global compiler installation or bundling host binaries into Pages.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 3.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)

### Local service pairing and permissions
<!-- id: BR-P3-T04 -->

#### Objective

Authorize one reviewed origin and workspace for a limited session.

#### Current constraint

A website must not be able to start local processes just by reaching a port.

#### Dependencies

Host boundary design. Complete before enabling companion execution. See the Phase 3 plan under #22.

#### Implementation checklist

- [ ] Define explicit pairing, scoped capabilities, expiration, revocation and user-visible approval.
- [ ] Validate origin, session and operation on every request. Keep credentials out of logs and shared artifacts.

#### Acceptance criteria

- [ ] A paired client can perform only the approved workspace operations.
- [ ] Expired, revoked and unrelated origins are rejected without side effects.

#### Verification

Run permission tests for origin changes, session expiry, path boundaries and denial of LAN access.

#### Out of scope

Permanent shared credentials and unrestricted host filesystem access.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 3.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)

### Independent project build pipelines
<!-- id: BR-P3-T05 -->

#### Objective

Build each publishable project independently from its reviewed manifest and source.

#### Current constraint

The gallery currently relies on a shared toolchain for project builds.

#### Dependencies

Delivery classification and existing Pages workflow. See the Phase 3 plan under #22.

#### Implementation checklist

- [ ] Prepare clean jobs with pinned runtimes, declared dependencies and isolated output directories.
- [ ] Run required tests before collecting artifacts. Keep previous successful output available on failure.

#### Acceptance criteria

- [ ] Two apps with different dependency versions build without modifying the Hub lockfile.
- [ ] A failing test or missing manifest file prevents publication of an incomplete gallery.

#### Verification

Compare independent and gallery builds, including a plain HTML fixture with no npm step.

#### Out of scope

Running arbitrary unreviewed uploads in privileged CI.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 3.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)

### Static and backend deployment classification
<!-- id: BR-P3-T06 -->

#### Objective

Classify static, local-only, server-backed and mixed delivery explicitly.

#### Current constraint

A project can have a static UI and still require a separately hosted service.

#### Dependencies

Phase 1 detection and runtime decision. See the Phase 3 plan under #22.

#### Implementation checklist

- [ ] Define required metadata, supported defaults and detection evidence for each delivery type.
- [ ] Determine which entries receive a preview, local instructions or a separately approved endpoint.

#### Acceptance criteria

- [ ] Static apps retain current URLs and local-only apps clearly explain their prerequisites.
- [ ] Missing backend targets block a mixed release instead of publishing a broken preview.

#### Verification

Validate old manifests, ambiguous entries, a missing API target and a complete mixed fixture.

#### Out of scope

Provisioning infrastructure or selecting a paid provider.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 3.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)

### Production artifact validation
<!-- id: BR-P3-T07 -->

#### Objective

Verify the gallery, independent downloads and rollback path before release sign-off.

#### Current constraint

A successful compilation can still ship broken asset paths or incomplete source archives.

#### Dependencies

Independent CI build and artifact classification. See the Phase 3 plan under #22.

#### Implementation checklist

- [ ] Extract source and production ZIPs separately. Validate allowed files, exclude caches and inspect nested URLs.
- [ ] Check the published catalog, app entry, assets and download integrity against the reviewed build.

#### Acceptance criteria

- [ ] A clean source install and a nested static deployment both run with the expected version.
- [ ] A corrupted archive or broken asset blocks promotion and identifies the previous known good release.

#### Verification

Run an isolated deployment rehearsal with a missing file and document recovery steps and evidence.

#### Out of scope

Shipping credentials, local state or dependency caches.

#### Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 3.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)
