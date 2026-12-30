# Build and Run · App architecture

[Usage](README.md) · [Code architecture](CODE_ARCHITECTURE.md) · [Execution and isolation](RUNTIME_ARCHITECTURE.md) · [Manifest](project.json)

## Decision

Adopt the [Hub-wide on-demand architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/ARCHITECTURE.md). The Hub and Required Build and Run are permanent, independently built Vue/Vite applications in one repository and one Pages artifact. Every consumer mini project is a temporary application launched on request from an approved source archive or upload. The runner owns the shared execution core and may be downloaded and run independently. The main Pages deployment never installs, tests or builds consumer projects.

Keep a fast browser path for simple frontends. Select more capable runtimes only when the project requires them and the environment supports them. Start with a WebContainers feasibility study. Reserve native dependencies, host networking and persistent servers for an explicitly approved local environment.

The [workspace delivered in PR #17](https://github.com/HimanshuHD/mini-project-hub/pull/17) is the baseline. All new engines, provider choices and delivery phases below are proposals. The Hub owns project registration, catalog publication and navigation. Build and Run owns the execution experience, reusable checks and temporary application lifecycle.

## Technology stack and deployment boundary

| Layer | Technology in use |
| --- | --- |
| Frontend | Vue 3.5.48, Composition API and JavaScript, independent App.vue entry and focused view/components |
| State | Pinia 3.0.4 workspace store; DOM lifecycle in Vue composables |
| Toolchain | Vite 7.3.8 and Vue plugin 6.1.2; relative base `./` |
| Styling and icons | CSS, Lucide Vue |
| Uploaded frontend compilation | esbuild-wasm 0.28.2, Vue SFC compiler 3.5.48, bundled Pinia 3.0.4 |
| Archives and local storage | fflate, mrmime, IndexedDB |
| Testing | Node test runner; Hub Playwright integration |
| Tooling runtime | Node 22.13+ on 22.x or Node 24+; npm lockfile |
| Future execution providers | Browser Node candidate and opted-in local Node; selection remains in Phase 1 |

Exact dependencies live in the runner's [package.json](package.json) and [lockfile](package-lock.json). The existing Pinia dependency now manages workspace state. No new runtime provider or router is introduced in this first infrastructure slice; the independent runner remains a single view until navigation is needed.

The Pages builder now executes the runner as an independent package from the same reviewed source archive that is delivered for download.

```mermaid
flowchart TD
  A[Hub Vite build] --> D[Pages artifact]
  B[Runner source archive] --> C[Clean temporary directory]
  C --> E[npm ci]
  E --> F[npm test]
  F --> G[npm run build]
  G --> D
  D --> H[Hub and runner URLs]
```

Runner source is extracted to OS temporary storage outside the repository so imports cannot fall back to Hub dependencies. Its own Vite config builds relative asset URLs. A failed install, test or build fails artifact assembly. The independently built output and source/build ZIPs preserve the existing public path and iframe integration. Existing consumer publication is a compatibility step until the on-demand launch migration under #49–#51.

## Current implementation

A user can open a ZIP in the standalone runner, or open the Hub's **+** form with a ZIP or folder. The Hub form keeps its own metadata and detected runtime. Both paths use the same browser build service.

```mermaid
flowchart TD
  A[Runner ZIP] --> C[Validate source]
  B[Hub form · ZIP or folder] --> C
  C --> D[Inspect entry and test declaration]
  D --> E{Module script?}
  E -->|No| F[Inline supported resources]
  E -->|Yes| G[Bundle with esbuild and Vue compiler]
  F --> H[Sandbox startup test]
  G --> H
  H -->|Failure| I[Show error and block addition]
  H -->|Pass| J{Caller}
  J -->|Runner| K[Save browser copy and show preview]
  K -->|Add to Mini Hub| B
  J -->|Hub| L{npm tests declared?}
  L -->|Yes| M[Stage for local admission]
  L -->|No| N[Offer checkout or ZIP export]
  M -->|Local tests pass| O[Copy approved source into projects]
  M -->|Fail| P[Keep outside catalog]
```

Extraction or compilation failures also stop the run. Adding from a passing preview transfers source and title on request. The Hub verifies its selected files again. A browser startup pass alone cannot satisfy a declared npm test.

## Project requirements and current fit

| Project or requirement | Shipped behavior | What we need |
| --- | --- | --- |
| Static HTML, CSS and classic JS, such as Solar Drift | Inline supported local files and probe startup | Retain a fast path with no package requirement |
| Module JavaScript, such as Orbit Lab | Bundle supported imports | Detect unsupported resolution and explain alternatives |
| Vue 3, TypeScript and Pinia | Supported components, TS transpilation and bundled libraries | Honor project versions and custom plugins where required. Run type checks separately |
| A third-party import such as Vue Router | Fails when absent from the vendor set and source | Resolve dependencies from the project's own manifest and lockfile |
| React, Angular or other CLI-driven projects | No general framework toolchain | Qualify each toolchain with representative fixtures |
| Uploaded ZIP without node_modules | Expected. The runner supplies a fixed toolchain | Install into a disposable workspace for dependency-based builds |
| Package test scripts | Flag for local admission | Capture actual exit results and block failed or pending checks |
| Node API or full-stack app | No server inside the runner | Manage server readiness, ports and client/API routing |
| Native addons or LAN discovery, such as Nearby's optional service | Require a compatible host | Opt-in local execution with explicit network permissions |
| Monorepos, private registries or multiple lockfiles | No general workspace support | Require an explicit root and supported credentials policy or decline |
| Offline or constrained devices | Depends on available assets, storage and memory | Budget resources and explain blocked downloads or missing capabilities |

## User surfaces and complexity

| Surface | What the user sees | Complexity and reason |
| --- | --- | --- |
| Dashboard tile and launch | Required tag, project metadata and dedicated route | Low. The catalog supplies identity and ordering |
| Workspace toolbar | ZIP, title, saved copies, build and retry | Medium. Changing source invalidates the previous pass |
| Console | Elapsed time, stages, errors and app output | Medium today. Live child processes add buffering and cancellation |
| Preview | Stage loader, sandbox, failure recovery and adjustable divider | High. Readiness and frame isolation must agree |
| Add Project | Separate Hub form, source detection, metadata and checkout | High. Both entry points must approve identical source |
| Proposed execution review | Runtime, install plan, commands and permissions | High. A selection could execute third-party code |
| Proposed run details | Test results, artifacts, resource usage and cleanup | Medium. Keep a run identifiable without retaining secrets |

Prefer panels inside the workspace for execution review and results. Keep the Hub form independent. No new top-level navigation is required for the proposed panels.

## Available architectural solutions

| Criterion | Current compiler | Browser Node runtime · WebContainers candidate | Local Node companion | Managed remote build worker |
| --- | --- | --- | --- | --- |
| Execution location | Browser | Browser virtual environment | User machine | Isolated server job |
| Project dependency install | Fixed bundled set | Compatible package installs, subject to registry access | Supported host package managers | Pinned worker image and registry policy |
| npm scripts and CLI | No shell | Compatible commands after approval | Host-compatible commands after approval | Approved job steps |
| Filesystem | In-memory files and IndexedDB | Virtual project tree | Restricted working directory required | Ephemeral job volume |
| Vite plugins and frameworks | Limited transforms | Validate each toolchain | Broad host compatibility | Depends on image |
| Test results | Startup probe | Process exit plus browser probe | Host tests plus readiness checks | CI results and artifacts |
| Dev server and API | Sandboxed HTML only | Compatible virtual server and preview URL | Real local ports | Requires controlled preview routing |
| Native addons | Unsupported | Generally unsupported without a web-compatible alternative | Host ABI and build tools required | Image-specific support |
| LAN and devices | Browser APIs only | No assumption of host LAN access | Possible with scoped user permission | No direct access to the user's LAN |
| Logs | Stage and preview events | Process output streams | Process output streams | Streamed job logs |
| Hosting | Static Pages | Requires isolation and browser feasibility checks | Static UI plus local installation | Backend, authentication and quotas |
| Privacy | Source stays in browser unless shared. Scripts may use network | Registry and project network requests need review | Source on device, host execution risk | Source leaves device |
| Offline use | Limited by cached assets | Depends on cached runtime and packages | Possible with prepared dependencies | Network required |
| Cost and maintenance | Existing assets and browser resources | Review terms, browser resources and hosting | Installer, updates and OS support | Compute, storage, abuse controls and operations |
| Recommendation | Keep | Evaluate first for portable npm projects | Fallback for trusted host requirements | Defer until a concrete remote use case exists |

See [runtime evidence and test criteria](RUNTIME_ARCHITECTURE.md) for the constraints behind these choices.

## Proposed architecture

```mermaid
flowchart TD
  A[Workspace] --> C[Shared project analyzer]
  B[Hub form] --> C
  C --> D[Check requirements and capabilities]
  D --> E{Execution plan}
  E -->|Supported frontend| F[Lightweight compiler]
  E -->|Compatible npm| G[Browser runtime]
  E -->|Host required| H[Local companion]
  E -->|Unavailable| I[Explain blocked requirements]
  G --> J[Review commands and consent]
  H --> J
  J -->|Approved| K[Install and run required commands]
  F --> L[Verify startup]
  K -->|Pass| L
  L --> M[Preview and verification result]
  M -->|All required checks pass| N[Hub admission review]
```

Every engine reports to the same console. The coordinator owns cancellation and cleanup. Never silently escalate a browser run to local or remote execution. The Hub's static or Vite catalog setting describes publishing, not permission to execute scripts.

## Evolution steps

| Phase | Deliverable | Exit decision |
| --- | --- | --- |
| Baseline · delivered | Workspace, shared checks, saved copies, staged local tests and downloads | Preserve the [#16](https://github.com/HimanshuHD/mini-project-hub/issues/16) workflow |
| 1 · Runtime architecture and feasibility | Analyzer, run contract, compatibility fixtures and browser runtime spike | Record support by browser and host, licensing assessment, cold-start cost and an adopt or defer decision |
| 2 · Dependency-aware execution | Approved installs, real command output, tests, server readiness and cancellation | Clean source runs without uploaded dependencies. Failure, cancellation and changed source prevent admission |
| 3 · Local execution and catalog migration | Opt-in host path, on-demand launch for all consumers and permanent-only Pages build | Demonstrate static, local-only and mixed temporary sessions, archive validation, rollback of infrastructure and cleanup |

If the browser runtime fails feasibility, retain the compiler and local admission path. Replan phase 2 around the approved local adapter before offering npm execution.

## Project publication and temporary launch

**Today** the Hub validates listed projects and retains legacy consumer builds and tests. The Required runner uses its own lockfile, npm scripts and Vite config in a clean extracted source directory; its tested output is assembled alongside the Hub.

**Target** separates admission, infrastructure deployment and consumer runtime. Admission tests are executed explicitly for the exact source before registration. The Pages workflow builds and tests the Hub and Required runner with their own package commands and packages only reviewed listed consumer source. It never executes consumer npm scripts. Include only source approved for public delivery and validated allowlisted files. Keep credentials, private entries, dependency caches and generated artifacts out.

```mermaid
flowchart TD
  A[Main branch] --> B[Build Hub]
  A --> C[Build Required runner]
  A --> D[Pack approved consumer source]
  B --> E[Assemble Pages artifact]
  C --> E
  D --> E
  E --> F[Verify infrastructure and catalog]
```

In the deployed Hub, a consumer Run action opens the runner using a catalog source revision. The shared core selects an available engine, prepares a disposable workspace and runs applicable checks. After a successful startup, a temporary preview is available until the user stops or replaces it. A failed consumer does not break the permanent Hub. Downloads are explicit exports from verified results; user saves are independent of temporary cleanup. Backend and LAN requirements may require approved local execution. No permanent consumer backend or build deployment is included.

## Proposed issue hierarchy

```mermaid
flowchart TD
  P[Build and Run parent] --> A[Phase 1 · Architecture]
  P --> B[Phase 2 · Execution]
  P --> C[Phase 3 · Host and publishing]
  A --> A1[Project detection and fixtures]
  A --> A2[Engine contract and capability checks]
  A --> A3[WebContainer study and decision]
  B --> B1[Workspace and package installation]
  B --> B2[Process output and lifecycle]
  B --> B3[Test gates and preview readiness]
  C --> C1[Pairing and local execution]
  C --> C2[Backend and mixed projects]
  C --> C3[On-demand launch and artifact validation]
```

The live roadmap is [#22](https://github.com/HimanshuHD/mini-project-hub/issues/22), with phases [#28](https://github.com/HimanshuHD/mini-project-hub/issues/28), [#35](https://github.com/HimanshuHD/mini-project-hub/issues/35) and [#44](https://github.com/HimanshuHD/mini-project-hub/issues/44). The [single issue plan](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ISSUES.md) contains all briefs. Keep the delivered workspace issue separate from the future parent. Each child should specify acceptance tests, failure cases, dependencies and evidence. Close a phase after its exit decision and all remaining work are recorded.
