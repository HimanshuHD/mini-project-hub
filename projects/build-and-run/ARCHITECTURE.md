# Build and Run architecture

[Usage and setup](README.md) · [Project manifest](project.json) · [Workspace issue #16](https://github.com/HimanshuHD/mini-project-hub/issues/16) · [Merged PR #17](https://github.com/HimanshuHD/mini-project-hub/pull/17)

## Decision and rationale

Keep Build and Run independently runnable. The Hub owns registration and publication. The runner owns execution feedback and the preview. Both clients call the same browser build service. This keeps a plain HTML project usable without an npm project or backend.

The dedicated workspace is the shipped baseline. The phases below are proposals. No additional runtime, license, provider or hosting change has been approved.

## Current boundaries

| Owner | Responsibility |
| --- | --- |
| [Runner.vue](src/runner/Runner.vue) and [layout.js](src/runner/layout.js) | Project selection, progress, retry, saved copies, the split view and preview state. |
| [files.js](src/runner/files.js) | Archive limits, path validation, filtering and ZIP output. |
| [buildService.js](src/runner/buildService.js) | Shared build and startup verification with optional progress reporting for the UI. |
| [compiler.js](src/runner/compiler.js) and [bundle.js](src/runner/bundle.js) | Resolve supported files, compile Vue components and package browser modules with esbuild WebAssembly. |
| [checks.js](src/runner/checks.js) | Identify declared npm tests and probe initial rendering, errors, rejected promises and timeout. |
| [preview.js](src/runner/preview.js) and [db.js](src/runner/db.js) | Forward preview console events and store local copies. Keep instrumentation out of exported builds. |
| Hub | Discover project.json, host the runner, own the + form, collect metadata, verify the selected source and manage checkout. |

### Execution and handoff

1. Extract trusted input and validate the project root. Detect declared tests separately from browser compatibility.
2. Compile the supported source. Emit stage and file details to the console. A failed operation stops the run and disables admission.
3. Check startup in a scripts-only sandbox. Show the active stage until the preview loads. A successful preview does not prove application correctness.
4. Store the filtered source and compiled HTML in IndexedDB. A storage error should leave the current preview usable. Reopening a copy requires a fresh check for admission.
5. On explicit user action, a connected runner sends the title and source through the Hub message channel. The Hub owns the separate form and verifies the selected files. A changed source invalidates stale results.
6. Packages declaring npm tests stay outside the catalog until local admission succeeds. Publishing listed projects runs project checks and a separate Pages build. A running backend cannot be shipped as a static artifact.

### Trust and privacy

Use trusted inputs throughout. Browser sandboxing limits access to the parent, but scripts may send network requests. Keep tokens, source content and secrets out of progress messages. A preview message cannot grant permission to write files or publish. Local npm commands run with local privileges. Review dependencies, scripts and exported files before allowing execution or publication.

## Proposed phase 1 · Runtime selection and browser feasibility

**Question:** Can a compatible npm project run from source in the supported browsers and hosting environment?

- Keep the existing compiler as the baseline. Classify static, supported browser bundle, npm runtime candidate and local-only projects. A package.json alone cannot select the engine.
- Define a shared run interface for capability checks, setup, test, build, start, stop and disposal. Associate events and artifacts with one run so cancelled work cannot enable admission.
- Evaluate WebContainers against the actual Pages path, required headers, browser support, licensing, registry access, offline behavior and resource use. Record results before selecting a runtime.
- Exercise plain HTML, Vue with Pinia, a missing dependency, a locked npm app, a failing test and a native dependency.

**Exit:** Publish the compatibility results and a go or no-go decision. Every fixture has an expected route or actionable refusal. Existing previews and exports still work.

## Proposed phase 2 · Dependency-aware builds and tests

Proceed with a browser npm runtime only if phase 1 approves it. Otherwise keep local execution explicit and reuse the same status model.

- Mount each project in a fresh workspace. Resolve dependencies from its own package and lockfile. Never require uploaded node_modules. Define behavior for missing or unsupported lockfiles before installation.
- Display the planned commands and request consent before executing project scripts. Stream actual output and exit status. Support cancellation, timeouts, cleanup and retry.
- Distinguish build, declared tests, startup and preview readiness. Block admission on failed, cancelled or pending required checks. Retain the existing local test path where needed.
- Connect a ready server to the right pane. Dispose of previous processes and ports when replacing a run.

**Exit:** A supported dependency-based fixture reaches preview from a clean ZIP. Failed installs, failed tests, stale runs and cancelled builds cannot be admitted. Both Hub entry points agree on the outcome.

## Proposed phase 3 · Local Node execution and publication

- Evaluate an opt-in local companion for backend, networking and native dependency cases. Require explicit pairing, restricted origins, per-project workspaces, process limits and shutdown. Do not expose an unrestricted shell to the website.
- Separate browser assets from server requirements. Give backend-dependent projects local instructions or an approved service target. Never advertise a static-only preview as a running Node service.
- Build and test each publishable project using its own dependencies in clean CI. Validate relative asset paths, source ZIPs and production ZIPs independently. A failing build must leave the previous site available.
- Verify independent installation, deletion of temporary data and recovery from unavailable runtimes.

**Exit:** Demonstrate a static deployment, a local-only backend and a mixed app. Document the platform limits and confirm that no credentials, dependency caches or local state ship in downloads.

## Tracking and validation

Use one Build and Run parent issue, one child issue per phase and scoped implementation or research issues under each phase. Record decisions and evidence in the phase issue and update this document when a decision changes. Keep #16 scoped to the delivered workspace and its documentation.

For each phase, rerun the [standalone tests](tests/runner.test.js), Hub integration checks and production builds. Verify both entry points, keyboard and pointer resizing, mobile stacking, error recovery, admission and independent downloads. Check the deployed repository prefix after merge.
