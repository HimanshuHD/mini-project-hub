# Mini Project Hub · App architecture

[Setup and current behavior](README.md) · [Build and Run app](projects/build-and-run/ARCHITECTURE.md) · [Code architecture](projects/build-and-run/CODE_ARCHITECTURE.md) · [Runtime contract](projects/build-and-run/RUNTIME_ARCHITECTURE.md)

## Approved direction

Decision agreed 30 Dec 2026 under [#4](https://github.com/HimanshuHD/mini-project-hub/issues/4) and [#22](https://github.com/HimanshuHD/mini-project-hub/issues/22). This is a target architecture. The Required runner now builds independently from its downloadable source and own lockfile; listed consumer projects still use the legacy publication path during the transition. The remaining migration is tracked in #49–#51 after the execution foundation.

Keep one repository with independently runnable frontend applications. The Hub is the catalog and host. Build and Run is the Required mini project and reusable execution platform, developed and deployed independently using its own Vue/Vite scripts and lockfile. Compose the runner through the existing iframe; use a versioned host integration protocol. Each consumer retains its own source, metadata, dependencies, tests and independent export.

| Component | Deployment | Execution |
| --- | --- | --- |
| Hub | Permanent Pages application | Its own build commands |
| Build and Run | Permanent independent application within the Pages artifact | Its own build commands; independently downloadable and runnable |
| Nearby, sample apps and future consumers | Approved source and catalog entry only | On demand through Build and Run |
| Optional local companion | Explicit user installation | Trusted host-dependent temporary sessions |

A separate repository, Module Federation or a persistent backend hosting service is outside the approved scope. The browser Node provider is subject to the Phase 1 feasibility decision.

## Deployment and execution boundaries

```mermaid
flowchart TD
  A[Reviewed main] --> B[Build and test Hub]
  A --> C[Build and test Required runner]
  A --> D[Validate listed source manifests]
  D --> E[Pack approved source]
  B --> F[Assemble Pages artifact]
  C --> F
  E --> F
  F --> G[Deploy]
```

The main deployment never installs dependencies, executes tests or builds consumer projects. Hub and runner use their own lockfiles. Catalog generation reads manifests and allowlisted files without executing them. Only explicitly approved listed source is eligible for public Pages delivery. Private repository access does not protect public artifacts. Exclude private entries, credentials, hidden state, caches and dependencies. Missing required files or invalid metadata must be reported; consumer runtime failures are isolated to launch.

```mermaid
flowchart TD
  A[Run consumer] --> B[Resolve catalog source revision]
  B --> C[Build and Run coordinator]
  C --> D[Plan and approve runtime]
  D --> E[Prepare temporary workspace]
  E --> F[Run required checks]
  F -->|Pass| G[Temporary preview]
  F -->|Fail| H[Diagnostic]
  G --> I[Stop or export]
  H --> J[Dispose session]
  I --> J
```

A consumer may use a static compiler, approved browser npm runtime or explicitly paired local service. Never silently escalate to host execution. The UI is responsible for navigation and visible status; the runner coordinates preparation, process lifecycle, separate test results and preview. Each launch creates a fresh session. Cancellation or close releases processes, URLs, ports and temporary files. Explicit saves and verified downloads are retained separately. Optional caching is a future optimization keyed to source, dependency and execution versions.

## Catalog and admission

Propose an `executionMode` field with `permanent` and `on-demand`. Only the infrastructure identities may be permanent: the Hub is outside consumer manifests and Build and Run is the Required project. Existing and new consumers default to on-demand after migration. The `runtime` field continues to describe the source/build toolchain; engine selection is based on analyzed capabilities and availability. Validate modes in the migration and maintain stable IDs and launch links. The field is not implemented yet.

The Hub owns its separate + form, generation and validation of project.json, registration, and explicit checkout write or ZIP export. Both upload and catalog launch reuse the Build and Run core. Admission of a new or changed source revision requires all applicable checks to pass; pending local tests permit staging only. Source changes invalidate evidence. Publication does not implicitly approve or rerun consumer scripts. A launched project may fail gracefully while the Hub and runner remain available.

## Delivery evolution

| Gate | Tracking |
| --- | --- |
| Analyzer, common contract, capability assessment | [Phase 1 #28](https://github.com/HimanshuHD/mini-project-hub/issues/28) |
| Temporary sessions, dependency installation, output, tests and admission | [Phase 2 #35](https://github.com/HimanshuHD/mini-project-hub/issues/35) |
| Local companion, catalog launch migration and artifact checks | [Phase 3 #44](https://github.com/HimanshuHD/mini-project-hub/issues/44) |

Keep existing behavior until the replacement can launch supported consumer fixtures end to end. #49 changes the Pages pipeline only after that gate. #50 defines the manifest migration and runtime classification. #51 verifies permanent builds, source archives and user-requested temporary exports. No consumer builds are precomputed in the final Pages artifact.

The next implementation work is [#29](https://github.com/HimanshuHD/mini-project-hub/issues/29). Plan #32 alongside it and finalize provider selection in #34.
