# Build and Run — Project execution platform and runtime architecture
<!-- issue: 22 -->

## Overview

Evolve Build and Run into a standalone, browser-first project
execution and testing platform within Mini Project Hub.

Users should be able to upload projects, resolve dependencies,
execute supported build and test commands, inspect live terminal
output and interact with running applications.

## Existing implementation

- [x] Standalone Vue 3 + Vite application
- [x] ZIP import and extraction
- [x] Browser-based WebAssembly compilation
- [x] Interactive sandboxed preview
- [x] Resizable console and preview workspace
- [x] IndexedDB persistence
- [x] Source and build exports
- [x] Startup verification
- [x] Mini Project Hub integration

## Architecture

Maintain three proposed execution paths.

1. Lightweight browser compiler
2. Browser-based npm runtime
3. Local Node.js execution engine

Select the appropriate execution path based on project
requirements and environment capabilities.

## Phase 1 — Runtime architecture and feasibility

- [ ] Project type and capability detection
- [ ] Common execution engine interface
- [ ] WebContainer feasibility study
- [ ] Browser and hosting compatibility
- [ ] Licensing and resource evaluation
- [ ] Architecture decision approval

## Phase 2 — Dependency-aware execution

- [ ] Virtual project filesystem
- [ ] Independent dependency installation
- [ ] Package manager and lockfile support
- [ ] Real-time terminal output
- [ ] Build and test command execution
- [ ] Development server lifecycle
- [ ] Process cancellation and cleanup
- [ ] Automated preview and admission checks

## Phase 3 — Local Node execution and deployment

- [ ] Optional local Node.js companion service
- [ ] Backend application support
- [ ] Native dependency compatibility
- [ ] Local service pairing and permissions
- [ ] Independent project build pipelines
- [ ] Static and backend deployment classification
- [ ] Production artifact validation

## Architectural principles

- Build and Run remains independently executable.
- Mini Project Hub owns project registration.
- Execution services remain reusable.
- Projects maintain independent dependencies.
- Uploaded projects exclude node_modules.
- Required tests must pass before admission.
- Unsupported capabilities must produce actionable errors.
- Uploaded scripts require an appropriate trust boundary.

## Related issues

- #1 — Browser-based project execution
- #4 — Mini Project Hub architecture
- #16 — Dedicated Build and Run workspace

## Documentation

- projects/build-and-run/README.md
- projects/build-and-run/ARCHITECTURE.md

## Definition of done

- [ ] All three phase issues completed
- [ ] All associated implementation issues resolved
- [ ] Supported runtime matrix documented
- [ ] Standalone exports verified
- [ ] Hub integration verified
- [ ] Production deployment verified
- [ ] Architecture and release documentation updated
