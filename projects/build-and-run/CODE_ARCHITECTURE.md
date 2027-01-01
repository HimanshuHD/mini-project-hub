# Build and Run · Code architecture

[App decisions](ARCHITECTURE.md) · [Execution contracts](RUNTIME_ARCHITECTURE.md) · [Setup](README.md)

## Approved integration and build boundaries

See the [Hub-wide architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/ARCHITECTURE.md). The independently buildable runner owns an engine-agnostic core usable for catalog launches, user uploads and admission checks. The Vue workspace binds to the coordinator. Hub integration uses a versioned message protocol for source handoff, launch lifecycle and explicit add requests; never expose the host integration channel to the previewed consumer. Preserve the existing shared build service facade until both callers migrate. No required Hub imports in the runner.

The permanent Hub and runner use separate package scripts, lockfiles and output directories. The future Pages builder packages only approved consumer sources and metadata without invoking their dependencies, tests or build commands. Consumer builds use temporary engine workspaces, and the optional paired local service remains separate from the browser bundle. A CLI may be useful for explicit local verification but is not a consumer build step in the main workflow.

## Current code map

The runner is a standalone Vue project. All relative links below work from an extracted source ZIP. Hub paths are repository context and are deliberately excluded from the standalone dependency graph.

| Module | Responsibility | Contract to preserve |
| --- | --- | --- |
| [main.js](src/main.js), [App.vue](src/App.vue) and [stylesheet](src/assets/styles/main.css) | Mount the independent Vue app, register Pinia and provide global styles | No Hub installation or router dependency |
| [RunnerView.vue](src/views/RunnerView.vue) | Coordinate selection, execution, logging, saved copies, preview and exports | Explicit user action gates fresh verification and transfer |
| [WorkspaceToolbar.vue](src/components/WorkspaceToolbar.vue), [ConsolePane.vue](src/components/ConsolePane.vue), [PreviewPane.vue](src/components/PreviewPane.vue), [WorkspaceFooter.vue](src/components/WorkspaceFooter.vue) | Focused UI components | Preserve current controls, frame sandbox and layout |
| [OutputTabs.vue](src/components/OutputTabs.vue), [RuntimeLogs.vue](src/components/RuntimeLogs.vue), [outputWorkspace.js](src/utils/outputWorkspace.js) | Keyboard-operable output tabs, terminal/diagnostic projection, virtual preview label | Retain frame dimensions and mounted identity; no URL navigation |
| [usePreviewFocus.js](src/composables/usePreviewFocus.js) | CSS focus, native fullscreen lifecycle, Escape and focus restoration | No iframe reparenting; fallback when denied |
| [FileExplorer.vue](src/components/FileExplorer.vue), [ReadOnlyCodeViewer.vue](src/components/ReadOnlyCodeViewer.vue) | Collapsible source tree and lazy read-only CodeMirror panel | Never mutate source; render untrusted content only as text |
| [useSourceInspection.js](src/composables/useSourceInspection.js), [sourceExplorer.js](src/services/sourceExplorer.js) | Transient normalized source snapshot, bounded UTF-8 reads, deterministic tree, stale-read invalidation | Selection/restore independent of engine and run; source-only |
| [codeLanguage.js](src/services/codeLanguage.js), [codeFormatting.js](src/services/codeFormatting.js) | Language grammars, token theme, bounded parser diagnostics and lazily loaded Prettier formatting | Advisory checks; no uploaded config/plugins; formatted view is disposable |
| [workspace.js](src/stores/workspace.js) | Pinia workspace state and computed working flag | Per-app state; Blob and source objects stay shallow |
| [useSplitPane.js](src/composables/useSplitPane.js), [useHubBridge.js](src/composables/useHubBridge.js) | Resize lifecycle and parent/preview communication | Remove listeners and observers on unmount; never give consumer frame the host port |
| [layout.js](src/utils/layout.js) | Split dimensions and narrow layout | Minimums of 300 and 360 px plus a 14 px divider |
| [files.js](src/utils/files.js) | Filter, unpack and repackage files | Accept a single entry root and reject unsafe paths |
| [projectAnalyzer.js](src/services/projectAnalyzer.js) | Inventory normalized source root, HTML entries, package declarations, lockfiles and capability evidence | Pure deterministic report; never execute source or choose publication/launch policy |
| [runtimeContract.js](src/services/runtimeContract.js) | Source revision, run identity, ordered events, check states, terminal result and teardown | Reject stale/wrong-run events and require passing checks before returning a preview |
| [browserEngine.js](src/services/browserEngine.js) | First adapter for the existing compiler and startup probe | No npm commands; defer declared tests |
| [engineSelection.js](src/services/engineSelection.js) | Standalone-only capability routing and npm input validation | No automatic admission or fallback on failed build |
| [nodepod/adapter.js](src/services/nodepod/adapter.js), [boot.js](src/services/nodepod/boot.js) | Shared reduced-mode adapter and lazily loaded browser host/worker | Explicit consent; preview only; real commands and teardown |
| [nodepod/artifact.js](src/services/nodepod/artifact.js), [dependencies.js](src/services/nodepod/dependencies.js), [console-model.js](src/services/nodepod/console-model.js), [diagnostics.js](src/services/nodepod/diagnostics.js) | Shared artifact validation, dependency repair, progress normalization and diagnostic capture | Same implementation for standalone and lab; retain visible sandbox, preserve CSP and source bytes |
| [buildService.js](src/services/buildService.js) | Shared compatibility facade over the runtime contract | Keep HTML, staged flag, analysis and optional progress callback |
| [compiler.js](src/services/compiler.js) | Prepare index.html, inline resources and initialize WebAssembly | Load compiler resources on demand |
| [bundle.js](src/services/bundle.js) | Resolve virtual paths, transform Vue components and bundle modules | Report the failing import or file |
| [checks.js](src/services/checks.js) | Inspect the test declaration and check sandbox startup | Pending npm tests remain separate from a browser pass |
| [preview.js](src/integration/preview.js) | Instrument the running copy for console output | Keep the exported build free of injected logging |
| [db.js](src/services/db.js) | Store browser copies in IndexedDB | Retain existing data and never trust an old pass for new admission |
| [project.json](project.json) | Stable ID, display fields, tags, ordering and export allowlist | Include every required source, test and document |

### Repository-only provider experiments

`experiments/nodepod/` owns an independent package and lockfile, `adapter.js` (common contract, reduced-mode command lifecycle), `artifact.js` (limited built HTML extraction and isolated marker probe), `main.js` (fixture selector and console), `build.mjs` (static lab, source fixture ZIPs and license), and adapter/browser probes. `workspace.js` provides the restricted manual command parser, reusable process lifecycle and bounded source/runtime tree, text-file reader and package-script suggestions; the manual path is separate from the automatic coordinator and has no admission outcome. The lab build requests the Nodepod-only portable-test variant from the shared fixture generator, retaining original lockfiles and the separate native runner probe. The separate Pages step publishes the lab under a relative base; adapter/artifact/dependency/diagnostic/console files now re-export the standalone shared core. The Hub form does not import Nodepod; only the standalone runner loads the provider SDK after consent. Provider readiness is not authorization to add projects.

## Current call flow

```mermaid
sequenceDiagram
    participant UI as Runner or Hub form
    participant S as Build service facade
    participant R as Runtime contract
    participant E as Browser engine
    participant T as Startup probe
    UI->>S: Validated selected files and intent
    S->>R: Snapshot, SHA-256 revision, analysis, checks
    R->>E: prepare and start
    E-->>R: Ordered progress and check events
    R-->>UI: Progress through facade
    E->>T: Probe compiled HTML
    T-->>E: Pass or failure
    alt Required checks pass or npm test deferred
        E-->>R: Disposable HTML preview
        R-->>S: One passed or staged result
        S->>R: Copy HTML, dispose run
        S-->>UI: HTML and staging flag
    else Failure or cancellation
        R->>E: Stop and dispose
        R-->>S: One failed or cancelled result
        S-->>UI: Diagnostic, no approval
    end
```

The compatible API is `buildAndTest(files, compile, probe, report, options)`. Options supply intent, optional adapter and event observer for trusted integrations/tests. The return stays `{ html, staged, analysis }`. The Hub uses the lightweight engine by default. The standalone runner selects a compatible engine and passes its adapter explicitly; onRun exposes cancellation to the view and onEvent reports ordered check/result events. The Hub sets admission intent; the runner defaults to preview. The Hub verifies the manifest allowlist, which can exclude generated metadata. The run identity covers precisely the files passed, not an entire checkout. The UI continues owning visible iframe, saved HTML and source, and local admission. See [runtime architecture](RUNTIME_ARCHITECTURE.md) for implemented boundaries.

### Hub integration

- Hub `src/App.vue` hosts the runner at `?preview=build-and-run` and owns the message channel. Preserve the active frame, port and origin checks. The previewed user app must never receive the Hub port.
- Hub `src/AddProject.vue`, `src/SourceDrop.vue` and `src/importProject.js` own upload, runtime detection, metadata review and verification. The runner must not import these modules.
- Hub `src/checkout.js` writes the reviewed file set or provides a folder ZIP. Hub `scripts/admit.js` handles trusted local admission. Hub `server/catalog.js` discovers manifests and `scripts/pages.js` generates the published gallery. For the Required runner, `scripts/required-runner.js` extracts the allowlisted ZIP outside the repository, runs the package install, tests and production build, copies only its dist into the Pages output and cleans up the temporary source in all cases. Other consumers retain the legacy build path until #49–#51.
- Keep the standalone runner's package and lockfile independent. Test both the Hub build context and the extracted package because dependency resolution can differ.

## Technology choices

| Concern | In use | Recommendation and reason |
| --- | --- | --- |
| UI | Vue 3, Composition API, JavaScript, CSS and Lucide | Keep the App.vue entry, view and focused components; no additional UI framework |
| Type contracts | JavaScript modules | Start with JSDoc unions for events and results. Consider incremental TypeScript for engine boundaries after the interface stabilizes |
| State | Pinia 3.0.4 workspace store with Vue refs and computed values | Per-app state; DOM refs remain in views/composables. Uploaded apps still receive a separately bundled Pinia implementation |
| App build | Vite and the Vue plugin | Keep relative base paths and standalone lockfile builds |
| Source transforms | esbuild-wasm and Vue compiler SFC | Keep the existing lightweight engine and isolate expensive transforms when profiling shows UI stalls |
| Archives and assets | fflate and mrmime | Retain path and size checks across ZIP and folder paths |
| Browser persistence | IndexedDB | Version schema changes, migrate old records, surface quota failures and offer deletion |
| Console | Vue log rows with elapsed time | Keep structured events. Consider a terminal emulator only if interactive terminal support is approved |
| npm runtime | Local admission for declared tests | Evaluate WebContainer API in phase 1. Keep provider imports behind a lazy adapter |
| Host runtime | Hub local preview service and admission script | Assess a separately authorized companion. Existing services do not implement a general process API |
| Testing | Node test runner, VM simulations and Hub Playwright integration | Add shared adapter tests and browser coverage for isolation, cancellation and mobile layouts |

See [package.json](package.json) and [package-lock.json](package-lock.json) for exact installed dependencies.

## Implemented dependency direction (#30)

The runtime and adapter are regular JavaScript services; neither imports Vue components, Pinia or the Hub. The same facade is used by both callers.

```mermaid
flowchart TD
    V[RunnerView.vue] --> B[buildService.js]
    H[Hub importProject.js] --> B
    H --> A[projectAnalyzer.js]
    B --> R[runtimeContract.js]
    B --> E[browserEngine.js]
    R --> A
    R --> T[checks.js: declaresTests]
    E --> R
    E --> P[checks.js: smokeTest]
    E -->|Lazy import| C[compiler.js]
    C --> U[bundle.js]
    V --> S[Workspace store]
    V --> D[IndexedDB service]
    V --> I[Preview instrumentation]
```

The coordinator owns run identity, check state and event ordering. The engine owns compilation/probing, and returns a disposable preview handle. The facade owns translation to the legacy HTML/staging result and disposes the transient run. The UI owns its visible sandbox and stored copy. Future adapters will use the same coordinator, but new provider folders below are proposed rather than present in the current source tree.

## Proposed folder structure

The standalone Vue application now contains App.vue, views, components, stores, composables, services, utils, integration and assets/styles. Existing shared services have moved with their Hub callers. The current UI-independent runtime and first adapter live in services/runtimeContract.js and services/browserEngine.js. The following further folder boundaries remain proposed for future implementation. Keep the current service contract stable during migration.

| Proposed path | Contents and ownership |
| --- | --- |
| src/views/ and src/components/ | RunnerView.vue, WorkspaceToolbar.vue, ConsolePane.vue, PreviewPane.vue and WorkspaceFooter.vue (implemented) |
| src/stores/ and src/composables/ | Pinia workspace store, useSplitPane.js and useHubBridge.js (implemented); extract session and saved-project composables as execution features grow |
| src/core/ | analyzeProject.js, planRun.js, coordinator.js, events.js, verification.js and run lifecycle with no Vue imports |
| src/engines/browser/ | Current HTML compiler, virtual file resolver and SFC bundler |
| src/engines/webcontainer/ | Optional capability probe, mount, install, process and teardown adapter |
| src/engines/local/ | Optional client for the paired companion. Keep privileged service code outside the browser bundle |
| src/utils/ and src/services/ | Archive utilities, compiler, build checks and IndexedDB (implemented); future IO migration only where needed |
| src/integration/ | Versioned Hub launch/source and add-project message channel, preview console bridge with separate schemas |
| tests/unit/ | Pure analyzer, state, resolver and policy tests |
| tests/contracts/ | Common engine expectations, failure events and disposal |
| tests/fixtures/ | Minimal HTML, Vue, invalid ZIP, npm, test failure and mixed-app inputs |
| tests/browser/ | Standalone workspace, browser storage, keyboard navigation and preview isolation |

## Proposed dependency direction

```mermaid
flowchart TD
  V[Workspace components] --> H[Vue composables]
  H --> C[Run coordinator]
  I[Hub verification facade] --> C
  C --> P[Analyzer and plan]
  C --> A[Engine interface]
  A --> B[Lightweight browser adapter]
  A --> W[Optional WebContainer adapter]
  A --> L[Optional local client]
  C --> S[Artifact and storage interfaces]
  C --> E[Run event stream]
  E --> H
```

### Migration sequence

1. Characterize existing behavior in [runner tests](tests/runner.test.js). Retain the public build service entry point for Hub imports.
2. Extract a coordinator and normalized results. Wrap the current compiler first. Implemented in #30 (PR #55); output remains compatible for both callers.
3. The workspace now uses focused components, Pinia and layout/host composables. Preserve the IndexedDB name, stable project ID and message protocol as further logic moves into the coordinator.
4. Capability detection is implemented in #29. Next evaluate a disabled-by-default experimental adapter in #31–#33. Load optional dependencies only after selection.
5. Update the source allowlist, tests, README and change log in the same change as any file move. Remove compatibility paths only after checking all callers.

## Repository-only experiments (#31)

`experiments/fixtures/generate.mjs` creates nine named source ZIPs with committed lockfiles in an explicit output directory; `benchmark.mjs` drives the existing standalone runner with those same ZIPs. `experiments/webcontainer/` is an independent experimental Vite package with its own provider dependency and lockfile, adapter contract tests, local capability gate and fixture preview harness. It imports the runtime contract, never the reverse. The production package and manifest do not include experimental files or the provider dependency.

From the repository after clean Hub and runner installs:

```sh
node projects/build-and-run/experiments/fixtures/generate.mjs --output /tmp/runner-fixtures
CHROMIUM_PATH=/path/to/chromium node projects/build-and-run/experiments/fixtures/benchmark.mjs /tmp/runner-fixtures
cd projects/build-and-run/experiments/webcontainer
npm ci
npm test
npm run dev
# In a supported local browser select the generated Vue 3 + Vite.zip, run, stop and retry.
# Optional headless inspection from the repository-only experiment:
CHROMIUM_PATH=/path/to/chromium node probe.browser.mjs "/tmp/runner-fixtures/Vue 3 + Vite.zip"
```

Only run reviewed trusted fixtures. The provider experiment needs a supported browser and trusted network access. The [runtime architecture benchmark](RUNTIME_ARCHITECTURE.md#fixture-benchmark-and-provider-spike-31) records measured results and blockers.

## Verification checklist

- Run npm ci, npm test and npm run build in the standalone source. Repeat from an extracted catalog ZIP outside the repository.
- At Hub root run npm ci, npm test, npm run build and npm run build:pages. Current npm run check:projects executes project scripts and may be run deliberately with trusted fixtures. After #49, verify the main Pages pipeline contains no consumer installation, script or build execution. Exercise consumers only through explicit test/launch or admission sessions.
- Run the Hub browser suite after the Pages build. Exercise both entry points, runtime detection, invalid input, retry, stored copies, pointer and keyboard controls and mobile stacking.
- Check the runner source and production archives, approved catalog source archives and on-demand verified exports. Serve the static build under a nested URL, verify the WebAssembly asset and confirm no required imports escape the project.
