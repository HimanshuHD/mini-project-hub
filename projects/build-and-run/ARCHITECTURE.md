# Build and Run · App architecture

[Usage](README.md) · [Code architecture](CODE_ARCHITECTURE.md) · [Execution and isolation](RUNTIME_ARCHITECTURE.md) · [Manifest](project.json)

## Decision

Keep a fast browser path for simple frontends. Select more capable runtimes only when the project requires them and the environment supports them. Start with a WebContainers feasibility study. Reserve native dependencies, host networking and persistent servers for an explicitly approved local environment.

The [workspace delivered in PR #17](https://github.com/HimanshuHD/mini-project-hub/pull/17) is the baseline. All new engines, provider choices and delivery phases below are proposals. The Hub owns project registration and publishing. Build and Run owns the execution experience and the reusable browser checks.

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
| 3 · Local execution and publication | Opt-in host path, independent CI builds and separate static/server delivery | Demonstrate static, local-only and mixed projects, rollback and cleanup without leaking credentials |

If the browser runtime fails feasibility, retain the compiler and local admission path. Replan phase 2 around the approved local adapter before offering npm execution.

## Project publishing

**Today** the Hub validates listed projects, runs supported declared tests, builds static output using the Hub toolchain and publishes through Pages. The following target adds independent production builds and explicit routing for server-backed apps.

```mermaid
flowchart TD
  A[Verified source and metadata] --> B[Review files and commit]
  B --> C[Pull request checks]
  C --> D[Clean project workspace]
  D --> E[Install locked dependencies if needed]
  E --> F[Run required tests and production build]
  F -->|Failure| G[Keep last successful release]
  F -->|Pass| H{Delivery type}
  H -->|Static| I[Validate assets and exports]
  H -->|Mixed| J[Verify separate API target]
  J -->|Available| I
  J -->|Missing| G
  H -->|Local only| K[Publish instructions and approved downloads only]
  I --> L[Publish Pages artifact from main]
  L --> M[Check gallery, project URL and downloads]
  M -->|Regression| N[Redeploy known good artifact]
```

A browser preview is not a release artifact. Rebuild from reviewed source. Exclude secrets, caches, local state and node_modules. Check the repository URL prefix and independently extract the source and build downloads.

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
  C --> C3[Independent CI and rollback]
```

These are draft issue titles. Add real issue links after creation. Keep the delivered workspace issue separate from the future parent. Each child should specify acceptance tests, failure cases, dependencies and evidence. Close a phase after its exit decision and all remaining work are recorded.
